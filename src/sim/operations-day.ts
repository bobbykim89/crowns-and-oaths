import { outsideEconomy } from './economy-state'
import { recordAdd } from './records'
import { mul, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  charge,
  inNavalBattle,
  maxFleetMorale,
  mayDock,
  PIRATES,
  withFleets,
  type Duty,
  type Fleet,
  type NavalBattle,
  type Operation,
} from './navy'
import { beatOf, enemyShore, mayRaid, operationZones, stopOperation } from './operations'
import { findSeaPath, nearestFriendlyPort, zoneDays } from './sea-paths'
import { provinceOutput } from './province-output'
import { isActive } from './trade'
import { withLog, withNews } from './world-log'

// Operations at work: each day, before the fleets sail, every fleet on an operation chooses where to go. It
// helps a fellow fleet in battle, restocks before its supplies run out, or works: a patrol sails among its
// zones, a convoy along its route and back (to pirates on it first), a raid to its zone.

/** Why an operation can no longer go on: its fleets are gone, its route stopped going by sea, or peace. */
function finished(state: GameState, rules: GameRules, op: Operation): boolean {
  if (op.fleets.every((id) => !state.navy.fleets[id])) return true
  if (op.kind === 'convoy') {
    const route = state.trade.routes.find((r) => r.id === op.route)
    if (!route || !isActive(state, rules, route)) return true
    return operationZones(state, rules, op) === null
  }
  if (op.kind === 'raid') return !enemyShore(state, rules, op.country, op.zones[0]!)
  return false
}

/** The first battle (by ID) a fellow fleet of `op` fights in, that `fleet` doesn't. */
function fellowBattle(state: GameState, op: Operation, fleet: string): NavalBattle | null {
  const fellows = op.fleets.filter((id) => id !== fleet)
  const battles = Object.values(state.navy.battles).sort(
    (a, b) => Number(a.id.replace(/\D/g, '')) - Number(b.id.replace(/\D/g, '')),
  )
  return (
    battles.find((b) =>
      [...b.attacker.fleets, ...b.defender.fleets, ...b.joining.map((j) => j.fleet)].some((id) =>
        fellows.includes(id),
      ),
    ) ?? null
  )
}

/** The path to `to`, or null when the fleet can't sail there. */
function pathTo(state: GameState, rules: GameRules, fleet: Fleet, to: string): string[] | null {
  const found = findSeaPath(state, rules, fleet, to)
  return 'path' in found ? found.path : null
}

/** Whether the fleet stands in sea zone `zone` (not docked). */
const standsIn = (fleet: Fleet, zone: string) => !fleet.docked && fleet.place === zone

/**
 * One fleet's choice for the day on `op` as fleet `index` of its fleets: its new path (undefined to keep it)
 * and its duty.
 */
function choose(
  state: GameState,
  rules: GameRules,
  op: Operation,
  index: number,
  fleet: Fleet,
  start: Duty,
  routeZones: readonly string[],
): { path?: string[]; duty: Duty } {
  let duty = start
  const inPort =
    fleet.docked && fleet.path.length === 0 && mayDock(state, rules, fleet.country, fleet.place)
  const recovering = inPort && fleet.morale < maxFleetMorale(rules, fleet)
  // Help a fellow fleet in battle, unless restocking or waiting in port for full morale.
  const battle = duty.errand === 'restock' || recovering ? null : fellowBattle(state, op, fleet.id)
  if (battle) {
    if (standsIn(fleet, battle.zone) || fleet.path.at(-1) === battle.zone) {
      return { duty: { ...duty, errand: 'help' } }
    }
    const path = pathTo(state, rules, fleet, battle.zone)
    if (path) return { path, duty: { ...duty, errand: 'help' } }
  }
  let path: string[] | undefined
  if (duty.errand === 'help') {
    duty = { ...duty, errand: 'work' }
    path = []
  }
  // Restock, and wait in port for full morale.
  if (duty.errand === 'restock') {
    if (!inPort) {
      if (fleet.path.length > 0) return { duty }
      const port = nearestFriendlyPort(state, rules, fleet)
      return port ? { path: port.path, duty } : { duty: { ...duty, errand: 'work' } }
    }
    duty = { ...duty, errand: 'work' }
  } else if (!inPort) {
    const port = nearestFriendlyPort(state, rules, fleet)
    const back = port ? port.path.length * zoneDays(rules, fleet) : 0
    if (port && port.path.length > 0 && fleet.daysAway >= rules.navy.range.days - back) {
      return { path: port.path, duty: { ...duty, errand: 'restock' } }
    }
  }
  if (recovering) return { path, duty }
  const sailing = (path ?? fleet.path).length > 0
  // Work.
  switch (op.kind) {
    case 'patrol': {
      const beat = beatOf(op.zones, op.fleets.length, index)
      if (beat.length === 0 || sailing) return { path, duty }
      const at = duty.at % beat.length
      if (!standsIn(fleet, beat[at]!)) {
        return {
          path: pathTo(state, rules, fleet, beat[at]!) ?? path,
          duty: { ...duty, at, stay: 0 },
        }
      }
      const stay = duty.stay + 1
      if (beat.length === 1 || stay < rules.navy.operations.patrolStay) {
        return { path, duty: { ...duty, at, stay } }
      }
      const next = (at + 1) % beat.length
      return {
        path: pathTo(state, rules, fleet, beat[next]!) ?? path,
        duty: { ...duty, at: next, stay: 0 },
      }
    }
    case 'convoy': {
      if (routeZones.length === 0) return { path, duty }
      const pirates = new Set(
        Object.values(state.navy.fleets)
          .filter((f) => f.country === PIRATES && routeZones.includes(f.place))
          .map((f) => f.place),
      )
      if (pirates.size > 0) {
        if ([...pirates].some((z) => standsIn(fleet, z) || fleet.path.at(-1) === z)) {
          return { path, duty }
        }
        let best: string[] | null = null
        for (const zone of routeZones) {
          if (!pirates.has(zone)) continue
          const found = pathTo(state, rules, fleet, zone)
          if (found && (best === null || found.length < best.length)) best = found
        }
        if (best) return { path: best, duty }
      }
      if (sailing) return { path, duty }
      let { at, heading } = duty
      at = Math.min(at, routeZones.length - 1)
      if (standsIn(fleet, routeZones[at]!)) {
        if (routeZones.length === 1) return { path, duty: { ...duty, at } }
        if (at + heading < 0 || at + heading >= routeZones.length) heading = heading === 1 ? -1 : 1
        at += heading
      }
      return {
        path: pathTo(state, rules, fleet, routeZones[at]!) ?? path,
        duty: { ...duty, at, heading },
      }
    }
    case 'raid':
    case 'support': {
      const zone = op.zones[0]!
      if (sailing || standsIn(fleet, zone)) return { path, duty }
      return { path: pathTo(state, rules, fleet, zone) ?? path, duty }
    }
  }
}

/**
 * The day's operations, before sailing: an operation that can't go on ends, its fleets stopped; each fleet on
 * one, not retreating or fighting, chooses its path for the day.
 */
export function operationsDay(state: GameState, rules: GameRules): GameState {
  let s = state
  const ops = Object.values(state.navy.operations).sort(
    (a, b) => Number(a.id.replace(/\D/g, '')) - Number(b.id.replace(/\D/g, '')),
  )
  for (const start of ops) {
    const op = s.navy.operations[start.id]
    if (!op) continue
    if (finished(s, rules, op)) {
      s = stopOperation(s, op)
      continue
    }
    const routeZones = op.kind === 'convoy' ? (operationZones(s, rules, op) ?? []) : []
    const fleets: Record<string, Fleet> = {}
    const duties: Record<string, Duty> = { ...s.navy.duties }
    op.fleets.forEach((id, index) => {
      const fleet = s.navy.fleets[id]
      const duty = s.navy.duties[id]
      if (!fleet || !duty || fleet.retreating || inNavalBattle(s, id)) return
      const chosen = choose(s, rules, op, index, fleet, duty, routeZones)
      duties[id] = chosen.duty
      if (chosen.path !== undefined) fleets[id] = { ...fleet, path: chosen.path, progress: 0 }
    })
    s = withFleets({ ...s, navy: { ...s.navy, duties } }, fleets)
  }
  return s
}

/**
 * What a day's raid of `zone` by `raider` would take from each province touching it that a country the raider
 * may raid owns and keeps in its economy: the raid share of its tax after corruption (gold) and of its farming
 * (food), never more than the owner holds in all.
 */
function raidTakings(
  state: GameState,
  rules: GameRules,
  raider: string,
  zone: string,
): { owner: string; gold: Fixed; food: Fixed }[] {
  const share = rules.navy.operations.raidShare
  const takings: { owner: string; gold: Fixed; food: Fixed }[] = []
  // What each owner has left after the provinces before: a country never gives more than it holds in all.
  const left = new Map<string, { gold: Fixed; food: Fixed }>()
  for (const key of rules.seas.find((z) => z.key === zone)?.touches ?? []) {
    const here = state.provinces[key]
    const owner = here?.owner ?? null
    if (!here || owner === null || !mayRaid(state, rules, raider, owner) || outsideEconomy(here)) {
      continue
    }
    const out = provinceOutput(state, rules, key)
    const stock = state.countries[owner]!.stock
    const has = left.get(owner) ?? { gold: Math.max(0, stock.gold), food: Math.max(0, stock.food) }
    const gold = Math.min(has.gold, mul(out.tax + out.corruption, share))
    const food = Math.min(has.food, mul(out.farming, share))
    left.set(owner, { gold: has.gold - gold, food: has.food - food })
    takings.push({ owner, gold, food })
  }
  return takings
}

/** What a day's raid of `zone` by `raider` would take: its gold, and its food at the food's trade value. */
export function raidYield(state: GameState, rules: GameRules, raider: string, zone: string): Fixed {
  return raidTakings(state, rules, raider, zone).reduce(
    (sum, t) => sum + t.gold + mul(t.food, rules.trade.values.food),
    0,
  )
}

/**
 * Each raid with one of its fleets holding its zone (at sea there, not fighting or retreating), once per raider
 * and zone however many raids it gave there, takes the raid
 * share of the day's tax after corruption and farming of every province touching the zone that a country the
 * raider may raid owns and keeps in its economy; never more than that country holds. Both sides' Raids
 * lines show it, and the raid records whom it took anything from this month. The first take from each victim
 * over the raid's life goes in the world log: news when another country raids, a plain entry for the player's own.
 */
export function raidDay(state: GameState, rules: GameRules): GameState {
  let s = state
  const taken = new Set<string>()
  for (const op of Object.values(state.navy.operations)) {
    if (op.kind !== 'raid') continue
    const zone = op.zones[0]!
    if (taken.has(`${op.country}:${zone}`)) continue
    const holding = op.fleets.some((id) => {
      const fleet = s.navy.fleets[id]
      return fleet && standsIn(fleet, zone) && !fleet.retreating && !inNavalBattle(s, id)
    })
    if (!holding) continue
    taken.add(`${op.country}:${zone}`)
    for (const { owner, gold, food } of raidTakings(s, rules, op.country, zone)) {
      s = charge(charge(s, owner, 'gold', 'raids', gold), op.country, 'gold', 'raids', -gold)
      s = recordAdd(s, owner, 'plunderedByRaiders', gold)
      s = charge(charge(s, owner, 'food', 'raids', food), op.country, 'food', 'raids', -food)
      const took = s.navy.raided[op.id]?.took ?? []
      if ((gold > 0 || food > 0) && !took.includes(owner)) {
        const raided = {
          ...s.navy.raided,
          [op.id]: { country: op.country, took: [...took, owner] },
        }
        s = { ...s, navy: { ...s.navy, raided } }
      }
      const now = s.navy.operations[op.id]!
      if ((gold > 0 || food > 0) && !now.victims.includes(owner)) {
        const operations = {
          ...s.navy.operations,
          [op.id]: { ...now, victims: [...now.victims, owner] },
        }
        s = { ...s, navy: { ...s.navy, operations } }
        const entry = { kind: 'raid', raider: op.country, victim: owner, zone } as const
        s =
          op.country === s.player
            ? withLog(s, rules, entry)
            : withNews(s, rules, entry, [op.country, owner])
      }
    }
  }
  return s
}
