import { fromDayNumber } from './calendar'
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
import { shipOf } from './navy-rules'
import { seaRouteZones } from './sea-paths'
import { notify } from './succession'
import { isActive, monthlyCapacity, type Route } from './trade'
import { atWar } from './war'

// Pirates: a side of their own at sea, like the rebels on land. They have no country, fight only the
// player's fleets, never move, and leave after some months.

/** Whether fleets of `a` and `b` fight: pirates against the player's only; any others when at war. */
export function navalHostile(state: GameState, a: string, b: string): boolean {
  const pa = a === PIRATES
  const pb = b === PIRATES
  if (pa || pb) return pa !== pb && (pa ? b : a) === state.player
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

/** The zones of the player's sea routes that move something, in map order, each once. */
export function pirateWaters(state: GameState, rules: GameRules): string[] {
  const player = state.player
  if (player === null) return []
  const zones = new Set<string>()
  for (const route of state.trade.routes) {
    if (route.kind !== 'international' || routeNeed(state, rules, route) === 0) continue
    for (const zone of seaRouteZones(state, rules, route.owner, route.partner)?.zones ?? []) {
      zones.add(zone)
    }
  }
  return rules.seas.map((z) => z.key).filter((key) => zones.has(key))
}

/** A zone's chance of pirates on the 1st at the player's `dominance` there: none at or above the threshold. */
export function spawnChance(rules: GameRules, dominance: Fixed): Fixed {
  const { spawnBelow, spawnChance: chance } = rules.navy.pirates
  if (dominance >= spawnBelow) return 0
  return mul(chance, ratio(spawnBelow - dominance, spawnBelow))
}

/**
 * On the 1st, each zone of the player's sea routes rolls for pirates with `spawnChance`, unless pirates are
 * there already or its body of water holds its share of pirate fleets (one per `zonesPerFleet` zones, at
 * least one); a new fleet's size comes from a die. The player hears of each.
 */
export function spawnPiratesDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  if (player === null || fromDayNumber(rules.calendar, state.day).day !== 1) return state
  const { zonesPerFleet, sizes } = rules.navy.pirates
  const waterOf = new Map(rules.seas.map((z) => [z.key, z.water]))
  const zonesIn = new Map<string, number>()
  for (const zone of rules.seas) zonesIn.set(zone.water, (zonesIn.get(zone.water) ?? 0) + 1)
  const cap = (water: string) => Math.max(1, Math.floor((zonesIn.get(water) ?? 0) / zonesPerFleet))
  let s = state
  const pirates = () => Object.values(s.navy.fleets).filter((f) => f.country === PIRATES)
  for (const zone of pirateWaters(state, rules)) {
    const water = waterOf.get(zone)!
    const here = pirates()
    if (here.some((f) => f.place === zone)) continue
    if (here.filter((f) => waterOf.get(f.place) === water).length >= cap(water)) continue
    const chance = spawnChance(rules, s.navy.dominance[player]?.[zone] ?? 0)
    if (chance === 0) continue
    const [roll, afterRoll] = nextFloat(s.dice)
    s = { ...s, dice: afterRoll }
    if (Math.floor(roll * ONE) >= chance) continue
    const [die, afterDie] = rollDie(s.dice, 6)
    s = { ...s, dice: afterDie }
    const ships = sizes[die - 1]!
    s = addPirateFleet(s, rules, zone, ships)
    s = notify(s, { notice: 'piratesAppeared', country: player, zone, ships })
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

/** The player's running sea route crossing `zone` with the most capacity, the first opened on a tie; or null. */
function routeThrough(state: GameState, rules: GameRules, zone: string): Route | null {
  let best: Route | null = null
  for (const route of state.trade.routes) {
    if (route.kind !== 'international' || route.owner !== state.player) continue
    if (!isActive(state, rules, route) || routeNeed(state, rules, route) === 0) continue
    if (!seaRouteZones(state, rules, route.owner, route.partner)?.zones.includes(zone)) continue
    if (best === null || monthlyCapacity(state, rules, route) > monthlyCapacity(state, rules, best))
      best = route
  }
  return best
}

/**
 * On every day divisible by the pirates' interval, each pirate fleet not in battle sinks one of the player's
 * cargo ships per `shipsPerSinking` of its ships, rounded up, caravels first, on the most valuable route
 * crossing its zone; each takes its cargo (`cargoLoss`) on the Pirates line. One notice tells the week's
 * losses, named by the zone where most sank.
 */
export function sinkCargoDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  const { sinkEveryDays, shipsPerSinking } = rules.navy.pirates
  if (player === null || state.day % sinkEveryDays !== 0) return state
  let s = state
  const sunk = new Map<string, number>()
  const fleets = Object.values(state.navy.fleets)
    .filter((f) => f.country === PIRATES && !inNavalBattle(state, f.id))
    .sort((a, b) => Number(a.id.replace(/\D/g, '')) - Number(b.id.replace(/\D/g, '')))
  for (const fleet of fleets) {
    const route = routeThrough(state, rules, fleet.place)
    if (!route) continue
    for (let i = 0; i < Math.ceil(fleet.ships.length / shipsPerSinking); i++) {
      const held = s.navy.merchant[player] ?? { caravel: 0, carrack: 0 }
      const type = held.caravel > 0 ? 'caravel' : held.carrack > 0 ? 'carrack' : null
      if (type === null) break
      const loss = cargoLoss(s, rules, route, shipOf(rules, type).cargo)
      const merchant = { ...held, [type]: held[type] - 1 }
      s = { ...s, navy: { ...s.navy, merchant: { ...s.navy.merchant, [player]: merchant } } }
      s = charge(s, player, loss.stock, 'pirates', loss.amount)
      sunk.set(fleet.place, (sunk.get(fleet.place) ?? 0) + 1)
    }
  }
  if (sunk.size === 0) return s
  const total = [...sunk.values()].reduce((sum, n) => sum + n, 0)
  const most = Math.max(...sunk.values())
  const zone = rules.seas.find((z) => sunk.get(z.key) === most)!.key
  return notify(s, { notice: 'piratesSank', country: player, zone, ships: total })
}
