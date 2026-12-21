import { admiralFactor, withoutAdmiral } from './admirals'
import { recordAdd, recordFight } from './records'
import { recordWarBattle } from './war-support'
import { lossRatio, otherSide } from './battles'
import { nextFloat, rollDie } from './dice'
import { mul, mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { BattleSideId } from './military'
import {
  maxFleetMorale,
  PIRATES,
  rangeFactor,
  withFleets,
  type Fleet,
  type NavalBattle,
  type NavalBattleDay,
  type NavalBattleSide,
  type NavalPower,
  type Ship,
} from './navy'
import { shipOf } from './navy-rules'
import { researchBonus } from './research'
import { shipAttackStat } from './research-rules'
import { navalHostile } from './pirates'
import { nearestFriendlyPort } from './sea-paths'
import { notify } from './succession'
import { sideIn, warById, warsBetween, withWar, type War } from './war'

// Naval battles: the land battle's daily loop with ships. Fleets of hostile sides that meet at sea fight;
// each day both sides roll, damage goes ship by ship, and a side whose morale or ships run out is beaten,
// and retreats to port or is sunk.

const SIDES: readonly BattleSideId[] = ['attacker', 'defender']

/** "naval-battle-12" → 12, so battles go in the order they started. */
const idNumber = (id: string) => Number(id.replace(/\D/g, '')) || 0
const byId = <T extends { id: string }>(list: readonly T[]) =>
  [...list].sort((a, b) => idNumber(a.id) - idNumber(b.id))

const hullOf = (ships: readonly Ship[]) => ships.reduce((sum, x) => sum + x.hull, 0)
const shipsOf = (fleets: readonly Fleet[]) => fleets.flatMap((f) => f.ships)

function withBattle(state: GameState, battle: NavalBattle | null, id: string): GameState {
  const battles = { ...state.navy.battles }
  if (battle) battles[id] = battle
  else delete battles[id]
  return { ...state, navy: { ...state.navy, battles } }
}

/** A side's fleets that still exist. */
export function sideFleets(state: GameState, battle: NavalBattle, side: BattleSideId): Fleet[] {
  return battle[side].fleets.flatMap((id) => state.navy.fleets[id] ?? [])
}

/** One fleet's sums: each modifier weighted by the strength it applies to, and its total before the admiral. */
interface FleetSums {
  ships: Fixed
  terrain: Fixed
  research: Fixed
  morale: Fixed
  inner: Fixed
  ranged: Fixed
}

/**
 * `fleet`'s sums for `stat`: each ship's stat × hull ÷ full hull × (1 + its country's attack research for its
 * type when attacking) × (1 + `kind`'s terrain + `penalty`, never below 0); the fleet's sum × its range factor.
 * Outside a battle `kind` is null and `penalty` 0.
 */
function fleetSums(
  state: GameState,
  rules: GameRules,
  fleet: Fleet,
  stat: 'attack' | 'defense',
  kind: 'coastal' | 'deep' | null,
  penalty: Fixed,
): FleetSums {
  let ships = 0
  let terrainSum = 0
  let researchSum = 0
  let moraleSum = 0
  let inner = 0
  for (const ship of fleet.ships) {
    const type = shipOf(rules, ship.type)
    if (ship.hull <= 0) continue
    const strength = mul(type[stat], ratio(ship.hull, type.hull))
    const terrain = kind === null ? 0 : type.terrain[kind][stat]
    // A ship's own attack bonus (the Galleon's gunpowder) joins research; pirates research nothing.
    const research =
      stat !== 'attack'
        ? 0
        : type.attackBonus +
          (fleet.country === PIRATES
            ? 0
            : researchBonus(state, rules, fleet.country, shipAttackStat(ship.type)))
    ships += strength
    terrainSum += mul(strength, terrain)
    researchSum += mul(strength, research)
    moraleSum += mul(strength, penalty)
    // Research multiplies the ship's attack; terrain and morale then work on the whole.
    inner += mul(mul(strength, ONE + research), Math.max(0, ONE + terrain + penalty))
  }
  return {
    ships,
    terrain: terrainSum,
    research: researchSum,
    morale: moraleSum,
    inner,
    ranged: mulWide(inner, rangeFactor(rules, fleet)),
  }
}

const weighted = (sum: Fixed, of: Fixed) => (of === 0 ? 0 : ratio(sum, of))

/**
 * A side's power today with `roll`, and why: each fleet's sums (see `fleetSums`) in the battle's zone at the
 * side's morale; the side's sum × its best admiral's bonus × the die. The attacker uses attack, the defender
 * defense.
 */
export function navalSidePower(
  state: GameState,
  rules: GameRules,
  battle: NavalBattle,
  side: BattleSideId,
  roll: number,
): NavalPower {
  const b = rules.military.battle
  const stat = side === 'attacker' ? 'attack' : 'defense'
  const fleets = sideFleets(state, battle, side)
  const kind = rules.seas.find((z) => z.key === battle.zone)?.kind ?? 'coastal'
  let morale = 0
  let max = 0
  for (const fleet of fleets) {
    morale += fleet.morale
    max += maxFleetMorale(rules, fleet)
  }
  const penalty = max === 0 ? 0 : -mul(b.moralePenalty, ONE - Math.min(ONE, ratio(morale, max)))
  const sums = fleets.map((fleet) => fleetSums(state, rules, fleet, stat, kind, penalty))
  const sum = (key: keyof FleetSums) => sums.reduce((total, x) => total + x[key], 0)
  let admiral = ONE
  for (const fleet of fleets) admiral = Math.max(admiral, admiralFactor(state, rules, fleet, stat))
  const ships = sum('ships')
  const inner = sum('inner')
  const ranged = sum('ranged')
  const dice = b.dice[roll - 1] ?? ONE
  return {
    ships,
    terrain: weighted(sum('terrain'), ships),
    research: weighted(sum('research'), ships),
    morale: weighted(sum('morale'), ships),
    admiral,
    range: inner === 0 ? ONE : ratio(ranged, inner),
    dice,
    total: mulWide(mulWide(ranged, admiral), dice),
  }
}

/** A fleet's strength away from any battle, and why: what `navalSidePower` would give it alone, before the die. */
export interface FleetPower {
  /** Σ over ships of stat × hull ÷ full hull. */
  ships: Fixed
  /** Its ships' attack research (attacking only), weighted by their strength; none for pirates. */
  research: Fixed
  range: Fixed
  /** Its own admiral's bonus, a multiplier. */
  admiral: Fixed
  total: Fixed
}

/**
 * `fleet`'s attack or defense wherever it fights: its ships by their hull, attack research, its range factor,
 * × its own admiral. A zone's terrain, morale and the die belong to a battle and are left out.
 */
export function fleetPower(
  state: GameState,
  rules: GameRules,
  fleet: Fleet,
  stat: 'attack' | 'defense',
): FleetPower {
  const s = fleetSums(state, rules, fleet, stat, null, 0)
  const admiral = admiralFactor(state, rules, fleet, stat)
  return {
    ships: s.ships,
    research: weighted(s.research, s.ships),
    range: s.inner === 0 ? ONE : ratio(s.ranged, s.inner),
    admiral,
    total: mulWide(s.ranged, admiral),
  }
}

/**
 * The extra damage `own`'s carracks take: the carrack rule's extra × the enemy's share of ships that are
 * galleys; none when `own` has at least one caravel per carrack.
 */
export function carrackExtra(
  rules: GameRules,
  own: readonly Ship[],
  enemy: readonly Ship[],
): Fixed {
  const carracks = own.filter((x) => x.type === 'carrack').length
  const caravels = own.filter((x) => x.type === 'caravel').length
  if (carracks === 0 || caravels >= carracks || enemy.length === 0) return 0
  const galleys = enemy.filter((x) => x.type === 'galley').length
  return mul(rules.navy.carrackRule.extraDamage, ratio(galleys, enemy.length))
}

/**
 * Ships after `damage` hull, most damaged first (lowest hull ÷ full, ties by ship order), carracks ×
 * (1 + `extra`), each ship's damage spilling to the next once it sinks; sunk ships removed.
 */
export function takeHullDamage(
  rules: GameRules,
  ships: readonly Ship[],
  damage: Fixed,
  extra: Fixed,
): { ships: Ship[]; sunk: number } {
  const share = (x: Ship) => ratio(x.hull, shipOf(rules, x.type).hull)
  const order = ships.map((_, i) => i).sort((a, b) => share(ships[a]!) - share(ships[b]!) || a - b)
  const hulls = ships.map((x) => x.hull)
  let left = damage
  for (const i of order) {
    if (left <= 0) break
    const factor = ships[i]!.type === 'carrack' ? ONE + extra : ONE
    const hit = mul(left, factor)
    const loss = Math.min(hulls[i]!, hit)
    hulls[i]! -= loss
    left = loss === hit ? 0 : Math.max(0, left - ratio(loss, factor))
  }
  const after = ships.flatMap((x, i) => (hulls[i]! > 0 ? [{ ...x, hull: hulls[i]! }] : []))
  return { ships: after, sunk: ships.length - after.length }
}

/**
 * Each battle without the fleets that are gone, and with yesterday's arrivals moved into their sides (each
 * adding its hull to its side's start). A battle left with an empty side ends with no result.
 */
function joinDay(state: GameState): GameState {
  let s = state
  for (const battle of byId(Object.values(state.navy.battles))) {
    const exists = (id: string) => s.navy.fleets[id] !== undefined
    const sides: Record<BattleSideId, NavalBattleSide> = {
      attacker: { ...battle.attacker, fleets: battle.attacker.fleets.filter(exists) },
      defender: { ...battle.defender, fleets: battle.defender.fleets.filter(exists) },
    }
    for (const j of battle.joining) {
      const fleet = s.navy.fleets[j.fleet]
      if (!fleet) continue
      const side = sides[j.side]
      sides[j.side] = {
        ...side,
        fleets: [...side.fleets, fleet.id],
        startHull: side.startHull + hullOf(fleet.ships),
        brought: {
          ...side.brought,
          [fleet.country]: (side.brought[fleet.country] ?? 0) + fleet.ships.length,
        },
      }
    }
    const over = sides.attacker.fleets.length === 0 || sides.defender.fleets.length === 0
    s = withBattle(s, over ? null : { ...battle, ...sides, joining: [] }, battle.id)
  }
  return s
}

/**
 * Whether `fleet` can fight beside `side` against `enemies`: hostile to every fleet of `enemies` (at least
 * one) and to none of `side`. With several wars at once, a fleet hostile to one side may be hostile to
 * someone on the other too; it fights on neither.
 */
const fitsBeside = (
  state: GameState,
  side: readonly Fleet[],
  enemies: readonly Fleet[],
  fleet: Fleet,
): boolean =>
  enemies.length > 0 &&
  enemies.every((f) => navalHostile(state, f.country, fleet.country)) &&
  !side.some((f) => navalHostile(state, f.country, fleet.country))

/**
 * Fleets meeting a hostile fleet at sea (never docked or retreating ones): one in a battle's zone that fits
 * beside one side (hostile to every fleet of the other and to none of its own) goes on the list to join it
 * tomorrow; mutually hostile fleets in a zone without
 * a battle start one, the side whose fleets all arrived today attacking. Every fleet that joins or starts a
 * battle stops.
 */
function meetDay(state: GameState, rules: GameRules, arrived: ReadonlySet<string>): GameState {
  let s = state
  const busy = new Set<string>()
  for (const b of Object.values(s.navy.battles)) {
    for (const id of [...b.attacker.fleets, ...b.defender.fleets]) busy.add(id)
    for (const j of b.joining) busy.add(j.fleet)
  }
  const atSea = (f: Fleet) => !f.docked && rules.seas.some((z) => z.key === f.place)
  const free = byId(Object.values(s.navy.fleets)).filter(
    (f) => !busy.has(f.id) && !f.retreating && atSea(f),
  )
  const stop = (fleet: Fleet) =>
    (s = withFleets(s, { [fleet.id]: { ...s.navy.fleets[fleet.id]!, path: [], progress: 0 } }))
  const byZone = new Map<string, Fleet[]>()
  for (const fleet of free) byZone.set(fleet.place, [...(byZone.get(fleet.place) ?? []), fleet])
  for (const [zone, fleets] of byZone) {
    const battle = Object.values(s.navy.battles).find((b) => b.zone === zone)
    if (battle) {
      const attackers = sideFleets(s, battle, 'attacker')
      const defenders = sideFleets(s, battle, 'defender')
      const joining = [...battle.joining]
      for (const fleet of fleets) {
        const toAttackers = fitsBeside(s, attackers, defenders, fleet)
        const toDefenders = fitsBeside(s, defenders, attackers, fleet)
        if (toAttackers === toDefenders) continue
        joining.push({ fleet: fleet.id, side: toDefenders ? 'defender' : 'attacker' })
        stop(fleet)
      }
      s = withBattle(s, { ...battle, joining }, battle.id)
      continue
    }
    // The sides form around the first fleet with an enemy here: its enemies that are not at war with one
    // another, then those who fight all of them beside it. Anyone else stays out, and may join tomorrow.
    const first = fleets.find((f) => fleets.some((g) => navalHostile(s, g.country, f.country)))
    if (!first) continue
    const ours = [first]
    const theirs: Fleet[] = []
    for (const f of fleets) if (fitsBeside(s, theirs, ours, f)) theirs.push(f)
    for (const f of fleets) {
      if (!ours.includes(f) && fitsBeside(s, ours, theirs, f)) ours.push(f)
    }
    const allArrived = (side: readonly Fleet[]) => side.every((f) => arrived.has(f.id))
    const attackers = allArrived(theirs) && !allArrived(ours) ? theirs : ours
    const defenders = attackers === ours ? theirs : ours
    const id = `naval-battle-${s.navy.nextId}`
    s = { ...s, navy: { ...s.navy, nextId: s.navy.nextId + 1 } }
    for (const fleet of [...attackers, ...defenders]) stop(fleet)
    const side = (list: readonly Fleet[]): NavalBattleSide => {
      const brought: Record<string, number> = {}
      for (const f of list) brought[f.country] = (brought[f.country] ?? 0) + f.ships.length
      return {
        fleets: list.map((f) => f.id),
        startHull: hullOf(shipsOf(list)),
        lostHull: 0,
        sunk: 0,
        brought,
      }
    }
    s = withBattle(
      s,
      {
        id,
        zone,
        day: 0,
        attacker: side(attackers),
        defender: side(defenders),
        joining: [],
        last: null,
      },
      id,
    )
  }
  return s
}

/** The side's fleets with `total` morale shared out by each fleet's maximum, none past its own. */
function shareMorale(rules: GameRules, fleets: readonly Fleet[], total: Fixed): Fleet[] {
  const maxes = fleets.map((f) => maxFleetMorale(rules, f))
  const all = maxes.reduce((sum, m) => sum + m, 0)
  return fleets.map((fleet, i) => ({
    ...fleet,
    morale: all === 0 ? 0 : Math.min(maxes[i]!, mul(total, ratio(maxes[i]!, all))),
  }))
}

/** Each side's countries as the day starts, before any of its fleets sink. */
type SideCountries = Record<BattleSideId, readonly string[]>

/**
 * The war `fleet`'s country fights against a country of the other side, or null (pirates, or no war): its own
 * in a battle shared across wars.
 */
function fleetWar(state: GameState, countries: SideCountries, fleet: Fleet): War | null {
  const other = countries.attacker.includes(fleet.country) ? countries.defender : countries.attacker
  return warsBetween(state, [fleet.country], other)[0] ?? null
}

/**
 * `fleet` gone with all hands. Its admiral is killed, or in a war battle captured on the game's dice when
 * the fleet is the attackers' (the captives the defenders hold); the player hears of their own.
 */
function sinkFleet(state: GameState, rules: GameRules, fleet: Fleet, war: War | null): GameState {
  let s = state
  if (fleet.admiral !== null) {
    const admiral = (s.navy.admirals[fleet.country] ?? []).find((a) => a.id === fleet.admiral)
    s = withoutAdmiral(s, fleet.country, fleet.admiral)
    let how: 'killed' | 'captured' = 'killed'
    if (war && admiral && sideIn(war, fleet.country) === 'attackers') {
      const [roll, dice] = nextFloat(s.dice)
      s = { ...s, dice }
      const current = warById(s, war.id)
      if (current && Math.floor(roll * ONE) < rules.navy.battle.admiralCaptured) {
        how = 'captured'
        const captive = { ...admiral, admiral: true as const, country: fleet.country }
        s = withWar(s, { ...current, captives: [...current.captives, captive] })
      }
    }
    if (admiral && fleet.country === s.player) {
      s = notify(s, { notice: 'admiralGone', country: fleet.country, admiral, how })
    }
  }
  return withFleets(s, { [fleet.id]: null })
}

/** One day of `battle`: the dice, both powers, the hull damage and the morale; then, if a side broke, the end. */
function fightDay(state: GameState, rules: GameRules, start: NavalBattle): GameState {
  const battle: NavalBattle = { ...start, day: start.day + 1 }
  const countries: SideCountries = {
    attacker: sideFleets(state, battle, 'attacker').map((f) => f.country),
    defender: sideFleets(state, battle, 'defender').map((f) => f.country),
  }
  let dice = state.dice
  const rolls = {} as Record<BattleSideId, number>
  for (const side of SIDES) {
    const [roll, next] = rollDie(dice, 6)
    rolls[side] = roll
    dice = next
  }
  let s: GameState = { ...state, dice }
  const power = {
    attacker: navalSidePower(s, rules, battle, 'attacker', rolls.attacker),
    defender: navalSidePower(s, rules, battle, 'defender', rolls.defender),
  }
  const r = lossRatio(rules, power.attacker.total, power.defender.total)
  const fleets = {
    attacker: sideFleets(s, battle, 'attacker'),
    defender: sideFleets(s, battle, 'defender'),
  }
  const pct = rules.navy.battle.damage
  const damage = {
    attacker: ratio(mul(hullOf(shipsOf(fleets.attacker)), pct), r),
    defender: mul(mul(hullOf(shipsOf(fleets.defender)), pct), r),
  }
  const extra = {
    attacker: carrackExtra(rules, shipsOf(fleets.attacker), shipsOf(fleets.defender)),
    defender: carrackExtra(rules, shipsOf(fleets.defender), shipsOf(fleets.attacker)),
  }
  const days = {} as Record<BattleSideId, NavalBattleDay>
  const sides = { attacker: battle.attacker, defender: battle.defender }
  const emptied: Fleet[] = []
  // Ships sunk are split by the ships each country brought.
  const tally = {
    attacker: {
      strength: new Map(Object.entries(battle.attacker.brought)),
      lost: new Map<string, number>(),
    },
    defender: {
      strength: new Map(Object.entries(battle.defender.brought)),
      lost: new Map<string, number>(),
    },
  }
  for (const side of SIDES) {
    const own = power[side].total
    const enemy = power[otherSide(side)].total
    // The side's morale on one scale, the hull-weighted average of its ships' morale × 10, so splitting it
    // into more fleets gives it no more to lose; each fleet then keeps the same share of its own maximum.
    // Each fleet's maximum weighted by its hull is the same average, with pirates' ships at their own morale.
    const sideHull = hullOf(shipsOf(fleets[side]))
    const sideMax =
      sideHull === 0
        ? 0
        : fleets[side].reduce(
            (sum, f) => sum + mul(maxFleetMorale(rules, f), ratio(hullOf(f.ships), sideHull)),
            0,
          )
    const maxSum = fleets[side].reduce((sum, f) => sum + maxFleetMorale(rules, f), 0)
    const held = fleets[side].reduce((sum, f) => sum + f.morale, 0)
    const morale = maxSum === 0 ? 0 : mul(sideMax, ratio(held, maxSum))
    const moraleLost =
      own === 0 ? morale : mulWide(rules.navy.battle.moraleDrain, lossRatio(rules, enemy, own))
    const keep = sideMax === 0 ? 0 : ratio(Math.max(0, morale - moraleLost), sideMax)
    const before = hullOf(shipsOf(fleets[side]))
    const hit = takeHullDamage(rules, shipsOf(fleets[side]), damage[side], extra[side])
    const kept = new Map(hit.ships.map((x) => [x.id, x]))
    const damaged = fleets[side].map((f) => ({
      ...f,
      ships: f.ships.flatMap((x) => kept.get(x.id) ?? []),
    }))
    fleets[side].forEach((f, i) => {
      const { lost } = tally[side]
      lost.set(f.country, (lost.get(f.country) ?? 0) + f.ships.length - damaged[i]!.ships.length)
    })
    const damagedMax = damaged.reduce((sum, f) => sum + maxFleetMorale(rules, f), 0)
    const shared = shareMorale(rules, damaged, mul(damagedMax, keep))
    for (const fleet of shared) {
      s = withFleets(s, { [fleet.id]: fleet })
      if (fleet.ships.length === 0) emptied.push(fleet)
    }
    days[side] = { roll: rolls[side], power: power[side], damage: damage[side], moraleLost }
    sides[side] = {
      ...sides[side],
      lostHull: sides[side].lostHull + before - hullOf(hit.ships),
      sunk: sides[side].sunk + hit.sunk,
    }
  }
  s = recordFight(s, 'sea', [tally.attacker, tally.defender])
  for (const fleet of emptied) s = sinkFleet(s, rules, fleet, fleetWar(s, countries, fleet))
  const fought: NavalBattle = { ...battle, ...sides, last: days }
  s = withBattle(s, fought, fought.id)
  const broken = (side: BattleSideId) => {
    const left = sideFleets(s, fought, side)
    return left.reduce((sum, f) => sum + f.morale, 0) === 0 || shipsOf(left).length === 0
  }
  if (broken('attacker')) return endBattle(s, rules, fought, 'attacker', countries)
  if (broken('defender')) return endBattle(s, rules, fought, 'defender', countries)
  return s
}

/**
 * The end of `battle`, `loser` beaten: sunk entirely if beaten within the first days or under the share of
 * its starting hull; otherwise each fleet retreats at 0 morale to its nearest friendly port, or is sunk with
 * none to reach. A war battle counts its war points; the player hears the result of a battle they fought.
 */
function endBattle(
  state: GameState,
  rules: GameRules,
  battle: NavalBattle,
  loser: BattleSideId,
  countries: SideCountries,
): GameState {
  const { sunkWithinDays, sunkBelowShare } = rules.navy.battle
  const winner = otherSide(loser)
  const losers = sideFleets(state, battle, loser)
  const wholeSide =
    battle.day <= sunkWithinDays ||
    (battle[loser].startHull > 0 &&
      ratio(hullOf(shipsOf(losers)), battle[loser].startHull) < sunkBelowShare)
  let s = withBattle(state, null, battle.id)
  const lost = new Set<string>()
  let retreated = 0
  let sunkShips = 0
  for (const fleet of losers) {
    // Pirates have no port: beaten, they are sunk.
    const port =
      wholeSide || fleet.country === PIRATES ? null : nearestFriendlyPort(s, rules, fleet)
    if (port && port.path.length > 0) {
      s = withFleets(s, {
        [fleet.id]: { ...fleet, morale: 0, retreating: true, path: port.path, progress: 0 },
      })
      retreated++
      continue
    }
    sunkShips += fleet.ships.length
    lost.add(fleet.id)
    s = sinkFleet(s, rules, fleet, fleetWar(s, countries, fleet))
  }
  // Fleets sunk whole at the end: lost by their countries, sunk by the winners by the ships each brought.
  const strength = new Map(Object.entries(battle[winner].brought))
  const sunkWhole = new Map<string, number>()
  for (const f of losers) {
    if (lost.has(f.id)) sunkWhole.set(f.country, (sunkWhole.get(f.country) ?? 0) + f.ships.length)
  }
  s = recordFight(s, 'sea', [
    { strength, lost: new Map() },
    { strength: new Map(), lost: sunkWhole },
  ])
  // Beating pirates stops piracy, once a battle for each winning country.
  // The day's countries: a pirate fleet sunk to the last ship today is gone from the side already.
  if (countries[loser].includes(PIRATES)) {
    for (const c of new Set(countries[winner])) s = recordAdd(s, c, 'piracyStopped')
  }
  const sunkEntirely = retreated === 0
  const sunk = { attacker: battle.attacker.sunk, defender: battle.defender.sunk }
  sunk[loser] += sunkShips
  // Each war counts the battle once: sunk entirely if every losing fleet of its own was.
  const { battlePoints } = rules.military.war
  const wars = warsBetween(state, countries[loser], countries[winner])
  // Support counts the battle once for each country that fought it in a war.
  if (wars.length > 0) {
    const inWar = (c: string) => wars.some((w) => sideIn(w, c) !== null)
    s = recordWarBattle(s, countries[winner].filter(inWar), countries[loser].filter(inWar))
  }
  for (const war of wars) {
    const current = warById(s, war.id)
    const won = countries[winner].find((c) => sideIn(war, c) !== null)
    if (!current || won === undefined) continue
    const beaten = losers.filter((f) => sideIn(war, f.country) !== null)
    const points = beaten.every((f) => lost.has(f.id)) ? battlePoints.annihilated : battlePoints.won
    const battles = current.battles + (sideIn(war, won) === 'attackers' ? points : -points)
    s = withWar(s, { ...current, battles })
  }
  const player = s.player
  const mine = SIDES.find((side) => player !== null && countries[side].includes(player))
  if (player !== null && mine !== undefined) {
    const theirs = otherSide(mine)
    s = notify(s, {
      notice: 'navalBattle',
      country: player,
      zone: battle.zone,
      won: mine === winner,
      enemy: countries[theirs][0] ?? '',
      sunk: sunk[mine],
      enemySunk: sunk[theirs],
      loserFate: sunkEntirely ? 'sunk' : 'retreated',
    })
  }
  return s
}

/**
 * A day of naval battles: yesterday's arrivals join; fleets meeting a hostile fleet start a battle or join
 * one; each battle fights a day; beaten sides retreat or are sunk. `arrived` holds the fleets that entered
 * their zone today.
 */
export function navalBattleDay(
  state: GameState,
  rules: GameRules,
  arrived: ReadonlySet<string>,
): GameState {
  let s = meetDay(joinDay(state), rules, arrived)
  for (const battle of byId(Object.values(s.navy.battles))) {
    const current = s.navy.battles[battle.id]
    if (current) s = fightDay(s, rules, current)
  }
  return s
}
