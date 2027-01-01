import { homePort, navyShort } from './ai-navy'
import { profileOf } from './ai-rules'
import { fromDayNumber } from './calendar'
import { applyCommand, commandRefusal, type Command } from './commands'
import { relationOf } from './diplomacy'
import { navalPower } from './dominance'
import { mul } from './fixed'
import type { GameRules, GameState } from './game'
import {
  fleetsOf,
  inNavalBattle,
  maxFleetMorale,
  movingSeaRoutes,
  type Fleet,
  type Operation,
} from './navy'
import { shipOf, type SeaZoneRules } from './navy-rules'
import { mayRaid } from './operations'
import { raidYield } from './operations-day'
import { navalHostile } from './pirates'
import { nearestFriendlyPort } from './sea-paths'
import { monthlyCapacity, type Route } from './trade'
import { atWar, inAnyWar } from './war'

// The AI's fleets at work: at each think every ready fleet on no operation takes the first job it is given
// (a raid in war, a convoy of its best sea route, a patrol of its routes' zones); extra fleets join the patrol.

/**
 * Whether `fleet` is free and fit for a job: on no operation, not fighting or retreating, with at least the
 * `navy.ready` share of its full hull and of its maximum morale.
 */
export function fleetReady(state: GameState, rules: GameRules, fleet: Fleet): boolean {
  if (state.navy.duties[fleet.id] || fleet.retreating || inNavalBattle(state, fleet.id))
    return false
  const { ready } = rules.ai.navy
  let hull = 0
  let full = 0
  for (const ship of fleet.ships) {
    hull += ship.hull
    full += shipOf(rules, ship.type).hull
  }
  return hull >= mul(full, ready) && fleet.morale >= mul(maxFleetMorale(rules, fleet), ready)
}

type SeaRoute = Extract<Route, { kind: 'international' }>

/**
 * The zones `country` patrols, in map order: those of its sea routes that move something, and the scenario's
 * colonial lanes for a profile that guards them.
 */
export function patrolZones(state: GameState, rules: GameRules, country: string): string[] {
  const zones = new Set(movingSeaRoutes(state, rules, country).flatMap((r) => r.zones))
  if (profileOf(state, rules, country).guardsColonialLanes) {
    for (const lane of rules.start.colonialLanes) zones.add(lane)
  }
  return rules.seas.map((z) => z.key).filter((key) => zones.has(key))
}

/** The bodies of water `country`'s home port touches. */
function homeWaters(state: GameState, rules: GameRules, country: string): Set<string> {
  const port = homePort(state, rules, country)
  if (port === null) return new Set()
  return new Set(rules.seas.filter((z) => z.touches.includes(port)).map((z) => z.water))
}

/** Whether it is one of the months `country`'s profile raids in at peace (Mercia's raiding season). */
function inRaidSeason(state: GameState, rules: GameRules, country: string): boolean {
  const months = profileOf(state, rules, country).habits.raids?.months ?? []
  return months.includes(fromDayNumber(rules.calendar, state.day).month)
}

const ownerOf = (state: GameState, province: string) => state.provinces[province]?.owner ?? null

/**
 * Whom `country` raids at peace: of the countries it may raid whose shore touches one of `zones`, the one it
 * likes least, the first in the country list on a tie; null with none.
 */
function peaceVictim(
  state: GameState,
  rules: GameRules,
  country: string,
  zones: readonly SeaZoneRules[],
): string | null {
  let victim: string | null = null
  let lowest = 0
  for (const other of rules.countries) {
    if (!mayRaid(state, rules, country, other)) continue
    if (!zones.some((z) => z.touches.some((p) => ownerOf(state, p) === other))) continue
    const relation = relationOf(state, country, other)
    if (victim === null || relation < lowest) {
      victim = other
      lowest = relation
    }
  }
  return victim
}

/**
 * The zone `country` raids, among the zones of its home port's waters: in war, those touching the shore of a
 * country it is at war with; at peace in its raiding season, those touching the shore of `peaceVictim`. Of
 * them, the one with the highest `raidYield` that no hostile fleet stronger than its strongest ready fleet
 * holds, the first in map order on a tie; null otherwise.
 */
export function raidZone(state: GameState, rules: GameRules, country: string): string | null {
  const war = inAnyWar(state, country)
  if (!war && !inRaidSeason(state, rules, country)) return null
  const ready = fleetsOf(state, country).filter((f) => fleetReady(state, rules, f))
  if (ready.length === 0) return null
  const waters = homeWaters(state, rules, country)
  const zones = rules.seas.filter((z) => waters.has(z.water))
  let target: (owner: string) => boolean = (owner) => atWar(state, country, owner)
  if (!war) {
    const victim = peaceVictim(state, rules, country, zones)
    if (victim === null) return null
    target = (owner) => owner === victim
  }
  let best: string | null = null
  let most = 0
  for (const zone of zones) {
    const shore = zone.touches.some((p) => {
      const owner = ownerOf(state, p)
      return owner !== null && target(owner)
    })
    if (!shore) continue
    const ours = Math.max(...ready.map((f) => navalPower(rules, [f], zone.key)))
    if (hostilePower(state, rules, country, zone.key) > ours) continue
    const yieldOf = raidYield(state, rules, country, zone.key)
    if (best === null || yieldOf > most) {
      best = zone.key
      most = yieldOf
    }
  }
  return best
}

/** The power of the fleets hostile to `country` at sea in `zone`. */
function hostilePower(state: GameState, rules: GameRules, country: string, zone: string): number {
  const hostile = Object.values(state.navy.fleets).filter(
    (f) => f.place === zone && !f.docked && navalHostile(state, country, f.country),
  )
  return navalPower(rules, hostile, zone)
}

const sameZones = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((z, i) => z === b[i])

/** The command that sends `fleet` to raid `zone`, if it is ready, strong enough to hold it and allowed to; else null. */
function raidBy(
  state: GameState,
  rules: GameRules,
  country: string,
  fleet: Fleet,
  zone: string,
): Command | null {
  if (navalPower(rules, [fleet], zone) < hostilePower(state, rules, country, zone)) return null
  return { type: 'startRaid', fleet: fleet.id, zone }
}

/**
 * The command calling a fleet off its guard for a raid, and the state after it: for a profile with a raiding season
 * that wants a raid none of its free fleets can take, the first patrol, else convoy, whose end frees a fleet for it.
 */
function callOff(
  state: GameState,
  rules: GameRules,
  country: string,
): { command: Command; state: GameState } | null {
  if (!profileOf(state, rules, country).habits.raids) return null
  if (!inAnyWar(state, country) && !inRaidSeason(state, rules, country)) return null
  const ops = Object.values(state.navy.operations).filter((op) => op.country === country)
  if (ops.some((op) => op.kind === 'raid')) return null
  const canRaid = (s: GameState) => {
    const zone = raidZone(s, rules, country)
    if (zone === null) return false
    return fleetsOf(s, country).some((f) => {
      const raid = fleetReady(s, rules, f) ? raidBy(s, rules, country, f, zone) : null
      return raid !== null && commandRefusal(s, rules, country, raid) === null
    })
  }
  if (canRaid(state)) return null
  for (const kind of ['patrol', 'convoy'] as const) {
    for (const op of ops) {
      if (op.kind !== kind) continue
      const command: Command = { type: 'endOperation', operation: op.id }
      const freed = applyCommand(state, rules, country, command)
      if (freed.ok && canRaid(freed.state)) return { command, state: freed.state }
    }
  }
  return null
}

/**
 * The fleets' commands at a think (nothing while its navy is in crisis):
 * 0. for a profile with a raiding season, a raid no free fleet can take calls one off its guard (`callOff`);
 * 1. a patrol whose zones no longer match `patrolZones` ends, and so does a raid at peace out of its season;
 * 2. the jobs it wants, in order (a raid on `raidZone`; a convoy of its sea route moving the most; a patrol of
 *    `patrolZones`), each counting as done while an operation of its kind runs;
 * 3. with more jobs left than ready fleets on no operation, the largest of them with `navy.splitFrom` ships or
 *    more splits, and the next think staffs the job;
 * 4. each other ready fleet, by number, takes the first job left whose command is allowed (a raid only for a
 *    fleet at least as strong as the hostile fleets holding its zone);
 * 5. for a profile that guards the colonial lanes, a fleet left with no job that a job's deep sea keeps out
 *    (galleys aboard) sends its deep-water ships off as a fleet of their own;
 * 6. the rest join its patrol, else its raid; those left with no job, docked in one port with no other fleet of
 *    theirs there, merge.
 * Before them, a raid whose zone a stronger hostile fleet holds ends, and an unready fleet idle at sea sails for
 * the nearest port it may dock at. Otherwise a fleet splits only when it could take two of the jobs.
 */
export function fleetMoves(state: GameState, rules: GameRules, country: string): Command[] {
  if (navyShort(state, rules, country)) return []
  const off = callOff(state, rules, country)
  // Its fleet can take the raid now, so this goes one deep.
  if (off !== null) return [off.command, ...fleetMoves(off.state, rules, country)]
  const moves: Command[] = []
  const zones = patrolZones(state, rules, country)
  const ops = Object.values(state.navy.operations).filter((op) => op.country === country)
  const seasonOver = !inAnyWar(state, country) && !inRaidSeason(state, rules, country)
  // A raid whose zone a hostile fleet stronger than all its fleets holds.
  const outmatched = (op: Operation) => {
    const zone = op.zones[0]!
    const fleets = op.fleets.map((id) => state.navy.fleets[id]).filter((f) => f !== undefined)
    return hostilePower(state, rules, country, zone) > navalPower(rules, fleets, zone)
  }
  // An unready fleet idle at sea sails for the nearest port it may dock at, to repair.
  for (const fleet of fleetsOf(state, country)) {
    if (state.navy.duties[fleet.id] || fleet.docked || fleet.retreating) continue
    if (inNavalBattle(state, fleet.id) || fleetReady(state, rules, fleet)) continue
    const port = nearestFriendlyPort(state, rules, fleet)?.port
    if (port !== undefined && fleet.path.at(-1) !== port) {
      moves.push({ type: 'moveFleet', fleet: fleet.id, to: port })
    }
  }
  const running: Operation[] = []
  for (const op of ops) {
    const stale = op.kind === 'patrol' && !sameZones(op.zones, zones)
    if (stale || (op.kind === 'raid' && (seasonOver || outmatched(op)))) {
      moves.push({ type: 'endOperation', operation: op.id })
    } else {
      running.push(op)
    }
  }
  const has = (kind: Operation['kind']) => running.some((op) => op.kind === kind)

  // Each job's command for a fleet; null for a fleet it doesn't suit.
  const jobs: ((fleet: Fleet) => Command | null)[] = []
  const raid = raidZone(state, rules, country)
  if (raid !== null && !has('raid')) {
    // Only a fleet at least as strong as the hostile fleets holding the zone.
    jobs.push((fleet) => raidBy(state, rules, country, fleet, raid))
  }
  if (!has('convoy')) {
    const best = movingSeaRoutes(state, rules, country).reduce<SeaRoute | null>(
      (top, { route }) =>
        top === null || monthlyCapacity(state, rules, route) > monthlyCapacity(state, rules, top)
          ? route
          : top,
      null,
    )
    if (best !== null)
      jobs.push((fleet) => ({ type: 'startConvoy', fleet: fleet.id, route: best.id }))
  }
  if (zones.length > 0 && !has('patrol')) {
    jobs.push((fleet) => ({ type: 'startPatrol', fleet: fleet.id, zones }))
  }

  const accepted = (command: Command | null): command is Command =>
    command !== null && commandRefusal(state, rules, country, command) === null
  let ready = fleetsOf(state, country).filter((f) => fleetReady(state, rules, f))
  if (jobs.length > ready.length) {
    const big = [...ready]
      .filter((f) => f.ships.length >= rules.ai.navy.splitFrom)
      .sort((a, b) => b.ships.length - a.ships.length || a.number - b.number)[0]
    // Only a fleet that could take two of the jobs splits: its halves keep its ships' kinds.
    const takes = (f: Fleet) => jobs.filter((job) => accepted(job(f))).length
    if (big && takes(big) >= 2) {
      moves.push({ type: 'splitFleet', fleet: big.id })
      ready = ready.filter((f) => f.id !== big.id)
    }
  }

  const left: Fleet[] = []
  for (const fleet of ready) {
    const at = jobs.findIndex((job) => accepted(job(fleet)))
    if (at < 0) {
      left.push(fleet)
      continue
    }
    moves.push(jobs[at]!(fleet)!)
    jobs.splice(at, 1)
  }
  // A lane guard's job that only the deep sea keeps from a fleet with galleys: its deep-water ships split off,
  // and the next think staffs the job.
  const guards = profileOf(state, rules, country).guardsColonialLanes
  const held = left.find(
    (fleet) =>
      guards &&
      jobs.some((job) => {
        const command = job(fleet)
        return (
          command !== null &&
          commandRefusal(state, rules, country, command)?.reason === 'ui.navy.refusal.deepSea'
        )
      }) &&
      accepted({ type: 'splitFleet', fleet: fleet.id, deepWater: true }),
  )
  if (held) {
    moves.push({ type: 'splitFleet', fleet: held.id, deepWater: true })
    left.splice(left.indexOf(held), 1)
  }
  const join =
    running.find((op) => op.kind === 'patrol') ?? running.find((op) => op.kind === 'raid') ?? null
  const idle: Fleet[] = []
  for (const fleet of left) {
    const command: Command | null =
      join === null ? null : { type: 'joinOperation', fleet: fleet.id, operation: join.id }
    if (command !== null && commandRefusal(state, rules, country, command) === null) {
      moves.push(command)
    } else idle.push(fleet)
  }
  // Fleets left with no job, docked in one port with no other fleet of theirs, merge.
  const ports = new Map<string, Fleet[]>()
  for (const fleet of idle) {
    if (!fleet.docked || fleet.path.length > 0) continue
    ports.set(fleet.place, [...(ports.get(fleet.place) ?? []), fleet])
  }
  for (const [port, here] of ports) {
    const all = fleetsOf(state, country).filter((f) => f.docked && f.place === port)
    if (here.length < 2 || all.length !== here.length) continue
    const first = here.reduce((a, b) => (b.number < a.number ? b : a))
    moves.push({ type: 'mergeFleets', fleet: first.id })
  }
  return moves
}
