import { fromDayNumber } from './calendar'
import { recordAdd } from './records'
import { nextFloat, rollDie } from './dice'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import {
  charge,
  freeFleetNumber,
  inNavalBattle,
  maxFleetMorale,
  PIRATES,
  routeNeed,
  withFleets,
  type Fleet,
  type Ship,
} from './navy'
import { CARGO_SHIP_TYPES, noCargo, shipOf } from './navy-rules'
import { seaRouteZones } from './sea-paths'
import { notify } from './succession'
import { isActive, monthlyCapacity, type Route } from './trade'
import { atWar } from './war'

// Pirates: a side of their own at sea, like the rebels on land. They have no country, fight every country's
// fleets, never move, and leave after some months.

/** Whether fleets of `a` and `b` fight: pirates against every country's; any others when at war. */
export function navalHostile(state: GameState, a: string, b: string): boolean {
  const pa = a === PIRATES
  const pb = b === PIRATES
  if (pa || pb) return pa !== pb
  return atWar(state, a, b)
}

/**
 * A pirate fleet of `count` ships in `zone`: the pirates' coastal or deep ship type by the zone's kind, at full
 * hull and morale, holding the zone, leaving after the pirates' months.
 */
export function addPirateFleet(
  state: GameState,
  rules: GameRules,
  zone: string,
  count: number,
): GameState {
  const { pirates } = rules.navy
  const kind = rules.seas.find((z) => z.key === zone)?.kind ?? 'coastal'
  const type = pirates.ships[kind]
  let nextId = state.navy.nextId
  const ships = Array.from({ length: count }, (): Ship => ({
    id: `ship-${nextId++}`,
    type,
    hull: shipOf(rules, type).hull,
    home: '',
  }))
  const base: Fleet = {
    id: `fleet-${nextId++}`,
    country: PIRATES,
    number: freeFleetNumber(state, PIRATES),
    place: zone,
    docked: false,
    ships,
    admiral: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
    daysAway: 0,
    station: zone,
  }
  const fleet = { ...base, morale: maxFleetMorale(rules, base) }
  const s = withFleets(state, { [fleet.id]: fleet })
  const leaves = state.day + monthsToDays(rules, pirates.months)
  return {
    ...s,
    navy: { ...s.navy, nextId, pirates: { ...s.navy.pirates, [fleet.id]: { leaves } } },
  }
}

/** Pirate fleets on or past their day, not in a battle, leave; the record of a sunk one goes too. */
export function piratesLeaveDay(state: GameState): GameState {
  const entries = Object.entries(state.navy.pirates)
  if (entries.length === 0) return state
  const pirates: Record<string, { leaves: number }> = {}
  const gone: Record<string, null> = {}
  for (const [id, record] of entries) {
    if (!state.navy.fleets[id]) continue
    if (state.day >= record.leaves && !inNavalBattle(state, id)) gone[id] = null
    else pirates[id] = record
  }
  const s = withFleets(state, gone)
  return { ...s, navy: { ...s.navy, pirates } }
}

/** The sea zones where a pirate fleet sails now. */
export const pirateZones = (state: GameState): ReadonlySet<string> =>
  new Set(Object.values(state.navy.fleets).flatMap((f) => (f.country === PIRATES ? [f.place] : [])))

/**
 * The zones of every country's sea routes that move something, in map order, each once with the owners whose
 * routes cross it (in route order, each once).
 */
export function pirateWaters(
  state: GameState,
  rules: GameRules,
): { zone: string; owners: readonly string[] }[] {
  const owners = new Map<string, string[]>()
  for (const route of state.trade.routes) {
    if (route.kind !== 'international' || routeNeed(state, rules, route) === 0) continue
    for (const zone of seaRouteZones(state, rules, route.owner, route.partner)?.zones ?? []) {
      const list = owners.get(zone) ?? []
      if (!list.includes(route.owner)) owners.set(zone, [...list, route.owner])
    }
  }
  return rules.seas.flatMap((z) => {
    const list = owners.get(z.key)
    return list ? [{ zone: z.key, owners: list }] : []
  })
}

/** A zone's chance of pirates on the 1st at `dominance` there: none at or above the threshold. */
export function spawnChance(rules: GameRules, dominance: Fixed): Fixed {
  const { spawnBelow, spawnChance: chance } = rules.navy.pirates
  if (dominance >= spawnBelow) return 0
  return mul(chance, ratio(spawnBelow - dominance, spawnBelow))
}

/**
 * On the 1st, each zone of every country's sea routes rolls for pirates with `spawnChance` at the highest
 * dominance there among those routes' owners, unless pirates are there already or its body of water holds its
 * share of pirate fleets (one per `zonesPerFleet` zones, at least one); a new fleet's size comes from a die.
 * The player hears of each on their own routes.
 */
export function spawnPiratesDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  if (fromDayNumber(rules.calendar, state.day).day !== 1) return state
  const { zonesPerFleet, sizes } = rules.navy.pirates
  const waterOf = new Map(rules.seas.map((z) => [z.key, z.water]))
  const zonesIn = new Map<string, number>()
  for (const zone of rules.seas) zonesIn.set(zone.water, (zonesIn.get(zone.water) ?? 0) + 1)
  const cap = (water: string) => Math.max(1, Math.floor((zonesIn.get(water) ?? 0) / zonesPerFleet))
  let s = state
  const pirates = () => Object.values(s.navy.fleets).filter((f) => f.country === PIRATES)
  for (const { zone, owners } of pirateWaters(state, rules)) {
    const water = waterOf.get(zone)!
    const here = pirates()
    if (here.some((f) => f.place === zone)) continue
    if (here.filter((f) => waterOf.get(f.place) === water).length >= cap(water)) continue
    const held = Math.max(...owners.map((o) => s.navy.dominance[o]?.[zone] ?? 0))
    const chance = spawnChance(rules, held)
    if (chance === 0) continue
    const [roll, afterRoll] = nextFloat(s.dice)
    s = { ...s, dice: afterRoll }
    if (Math.floor(roll * ONE) >= chance) continue
    const [die, afterDie] = rollDie(s.dice, 6)
    s = { ...s, dice: afterDie }
    const ships = sizes[die - 1]!
    s = addPirateFleet(s, rules, zone, ships)
    if (player !== null && owners.includes(player)) {
      s = notify(s, { notice: 'piratesAppeared', country: player, zone, ships })
    }
  }
  return s
}

type LossStock = 'gold' | 'food' | 'minerals' | 'goods' | 'equipment' | 'coal'

/**
 * What one sunk cargo ship of `route`, counting as `cargo` cargo ships, loses: a week of the route's monthly
 * capacity ÷ its need, × `cargo`. A buy route loses that as gold; a sell route loses that worth of its good from
 * the stock it came from (never more than is there), or gold for luxuries, which have no stock.
 */
export function cargoLoss(
  state: GameState,
  rules: GameRules,
  route: Route,
  cargo: number,
): { stock: LossStock; amount: Fixed } {
  const need = Math.max(1, routeNeed(state, rules, route))
  const week = roundDiv(monthlyCapacity(state, rules, route) * rules.navy.pirates.sinkEveryDays, 30)
  const worth = roundDiv(week * cargo, need)
  if (route.kind !== 'international' || route.direction === 'buy' || route.good === 'luxuries') {
    return { stock: 'gold', amount: worth }
  }
  const good = route.good
  const held = Math.max(0, state.countries[route.owner]?.stock[good] ?? 0)
  return { stock: good, amount: Math.min(held, ratio(worth, rules.trade.values[good])) }
}

/**
 * The running sea route of any owner crossing `zone` with the most capacity, the first opened on a tie; or
 * null. `zonesOf` gives each route's zones, worked out once per day's sinking.
 */
function routeThrough(
  state: GameState,
  rules: GameRules,
  zone: string,
  zonesOf: (route: Extract<Route, { kind: 'international' }>) => readonly string[],
): Route | null {
  let best: Route | null = null
  for (const route of state.trade.routes) {
    if (route.kind !== 'international') continue
    if (!isActive(state, rules, route) || routeNeed(state, rules, route) === 0) continue
    if (!zonesOf(route).includes(zone)) continue
    if (best === null || monthlyCapacity(state, rules, route) > monthlyCapacity(state, rules, best))
      best = route
  }
  return best
}

/**
 * On every day divisible by the pirates' interval, each pirate fleet not in battle sinks one cargo ship per
 * `shipsPerSinking` of its ships, rounded up, caravels first, of the owner of the most valuable route crossing
 * its zone; each takes its cargo (`cargoLoss`) on that owner's Pirates line. The player gets one notice for
 * the week's losses of their own, named by the zone where most of theirs sank.
 */
export function sinkCargoDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  const { sinkEveryDays, shipsPerSinking } = rules.navy.pirates
  if (state.day % sinkEveryDays !== 0) return state
  const fleets = Object.values(state.navy.fleets)
    .filter((f) => f.country === PIRATES && !inNavalBattle(state, f.id))
    .sort((a, b) => Number(a.id.replace(/\D/g, '')) - Number(b.id.replace(/\D/g, '')))
  if (fleets.length === 0) return state
  let s = state
  const sunk = new Map<string, number>()
  const zones = new Map<string, readonly string[]>()
  const zonesOf = (route: Extract<Route, { kind: 'international' }>) => {
    let found = zones.get(route.id)
    if (found === undefined) {
      found = seaRouteZones(state, rules, route.owner, route.partner)?.zones ?? []
      zones.set(route.id, found)
    }
    return found
  }
  for (const fleet of fleets) {
    const route = routeThrough(state, rules, fleet.place, zonesOf)
    if (!route) continue
    const owner = route.owner
    for (let i = 0; i < Math.ceil(fleet.ships.length / shipsPerSinking); i++) {
      const held = s.navy.merchant[owner] ?? noCargo()
      const type = CARGO_SHIP_TYPES.find((t) => held[t] > 0)
      if (type === undefined) break
      const loss = cargoLoss(s, rules, route, shipOf(rules, type).cargo)
      const merchant = { ...held, [type]: held[type] - 1 }
      s = { ...s, navy: { ...s.navy, merchant: { ...s.navy.merchant, [owner]: merchant } } }
      s = charge(s, owner, loss.stock, 'pirates', loss.amount)
      s = recordAdd(s, owner, 'cargoLost')
      if (owner === player) sunk.set(fleet.place, (sunk.get(fleet.place) ?? 0) + 1)
    }
  }
  if (sunk.size === 0) return s
  const total = [...sunk.values()].reduce((sum, n) => sum + n, 0)
  const most = Math.max(...sunk.values())
  const zone = rules.seas.find((z) => sunk.get(z.key) === most)!.key
  return notify(s, { notice: 'piratesSank', country: player!, zone, ships: total })
}
