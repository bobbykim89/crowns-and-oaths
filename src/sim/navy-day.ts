import { admiralsAge, payAdmirals } from './admirals'
import { fromDayNumber } from './calendar'
import { outsideEconomy } from './economy-state'
import type { GameRules, GameState } from './game'
import { mul, ratio, roundDiv } from './fixed'
import {
  charge,
  dockWarship,
  hasBuilding,
  inNavalBattle,
  maxFleetMorale,
  mayDock,
  withFleets,
  type Fleet,
  type Ship,
  type ShipOrder,
} from './navy'
import { controllerOf } from './ownership'
import { findSeaPath, zoneDays } from './sea-paths'
import { shipOf, SHIP_TYPES, type ShipType } from './navy-rules'
import {
  cancelOrder,
  costProblem,
  fullProblem,
  orderCost,
  placeOrder,
  portProblem,
} from './navy-commands'
import { navalBattleDay } from './naval-battles'
import { notify } from './succession'

// The navy's day: shipyards work.

/** Whether `a` and `b` (day numbers) fall in the same month. */
function sameMonth(state: GameState, rules: GameRules, a: number, b: number): boolean {
  const x = fromDayNumber(rules.calendar, a)
  const y = fromDayNumber(rules.calendar, b)
  return x.year === y.year && x.month === y.month
}

/** A finished ship: a cargo ship joins the merchant fleet; a warship docks in the shipyard's port. */
function finish(state: GameState, rules: GameRules, order: ShipOrder): GameState {
  let s: GameState = {
    ...state,
    navy: { ...state.navy, orders: state.navy.orders.filter((o) => o.id !== order.id) },
  }
  const cargo = order.type !== 'galley' && !order.replacement
  if (cargo) {
    const fleet = s.navy.merchant[order.country] ?? { caravel: 0, carrack: 0 }
    const merchant = { ...fleet, [order.type]: fleet[order.type as 'caravel' | 'carrack'] + 1 }
    s = { ...s, navy: { ...s.navy, merchant: { ...s.navy.merchant, [order.country]: merchant } } }
  } else {
    s = dockWarship(s, rules, order.country, order.province, order.type)
  }
  const last = s.navy.noticed[order.province]
  if (order.country === s.player && (last === undefined || !sameMonth(s, rules, last, s.day))) {
    s = notify(s, {
      notice: 'shipFinished',
      country: order.country,
      province: order.province,
      ship: order.type,
    })
    s = { ...s, navy: { ...s.navy, noticed: { ...s.navy.noticed, [order.province]: s.day } } }
  }
  return s
}

/**
 * Each shipyard's first order works a day, unless its province is in revolt or occupied; one whose
 * province changed owner is cancelled with a full refund, with the rest of its queue.
 */
export function shipyardDay(state: GameState, rules: GameRules): GameState {
  let s = state
  const provinces = [...new Set(state.navy.orders.map((o) => o.province))]
  for (const province of provinces) {
    const here = s.provinces[province]
    for (const order of s.navy.orders.filter((o) => o.province === province)) {
      if (here?.owner !== order.country) s = cancelOrder(s, rules, order, true)
    }
    const first = s.navy.orders.find((o) => o.province === province)
    if (!first || !here || outsideEconomy(here)) continue
    if (first.daysLeft > 1) {
      s = {
        ...s,
        navy: {
          ...s.navy,
          orders: s.navy.orders.map((o) =>
            o.id === first.id ? { ...o, daysLeft: o.daysLeft - 1 } : o,
          ),
        },
      }
    } else {
      s = finish(s, rules, first)
    }
  }
  return s
}

/**
 * Each refit works a day, unless its port is in revolt or occupied, and docks its warship when done; one
 * whose port changed owner is cancelled: its crew, equipment and cargo ship come back.
 */
export function refitDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const refit of state.navy.refits) {
    const here = s.provinces[refit.province]
    const others = s.navy.refits.filter((r) => r.id !== refit.id)
    if (here?.owner !== refit.country) {
      s = charge(s, refit.country, 'manpower', 'crews', -refit.paid.manpower)
      s = charge(s, refit.country, 'equipment', 'refits', -refit.paid.equipment)
      const fleet = s.navy.merchant[refit.country] ?? { caravel: 0, carrack: 0 }
      const type = refit.type as 'caravel' | 'carrack'
      const merchant = {
        ...s.navy.merchant,
        [refit.country]: { ...fleet, [type]: fleet[type] + 1 },
      }
      s = { ...s, navy: { ...s.navy, refits: others, merchant } }
    } else if (outsideEconomy(here)) {
      continue
    } else if (refit.daysLeft > 1) {
      const refits = s.navy.refits.map((r) =>
        r.id === refit.id ? { ...r, daysLeft: r.daysLeft - 1 } : r,
      )
      s = { ...s, navy: { ...s.navy, refits } }
    } else {
      s = dockWarship(
        { ...s, navy: { ...s.navy, refits: others } },
        rules,
        refit.country,
        refit.province,
        refit.type,
      )
    }
  }
  return s
}

/** Each country pays its cargo ships' upkeep, a 30th of a month's a day, as the line Merchant fleet. */
export function merchantUpkeepDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const [country, fleet] of Object.entries(state.navy.merchant)) {
    const monthly =
      fleet.caravel * (shipOf(rules, 'caravel').cargoUpkeep ?? 0) +
      fleet.carrack * (shipOf(rules, 'carrack').cargoUpkeep ?? 0)
    s = charge(s, country, 'gold', 'merchantFleet', roundDiv(monthly, 30))
  }
  return s
}

/** A fleet that isn't fighting: the ones the day's sailing, repair and morale steps touch. */
function free(state: GameState, fleet: Fleet): boolean {
  return !inNavalBattle(state, fleet.id)
}

/** Whether `zone` touches a port `country`'s fleets may dock in. */
function touchesFriendlyPort(
  state: GameState,
  rules: GameRules,
  country: string,
  zone: string,
): boolean {
  const sea = rules.seas.find((z) => z.key === zone)
  return sea !== undefined && sea.touches.some((p) => mayDock(state, rules, country, p))
}

/**
 * Each fleet with a path and not fighting sails a day; on its zone's last day it enters the next place,
 * docking when that is a port (a retreating fleet stops retreating there). Returns the fleets that entered
 * a place today, for the battles.
 */
export function sailDay(
  state: GameState,
  rules: GameRules,
): { state: GameState; arrived: Set<string> } {
  const arrived = new Set<string>()
  const fleets: Record<string, Fleet> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.path.length === 0 || !free(state, fleet)) continue
    const progress = fleet.progress + 1
    if (progress < zoneDays(rules, fleet)) {
      fleets[fleet.id] = { ...fleet, progress }
      continue
    }
    const [next, ...rest] = fleet.path
    const docked = !rules.seas.some((z) => z.key === next)
    arrived.add(fleet.id)
    fleets[fleet.id] = {
      ...fleet,
      place: next!,
      docked,
      path: rest,
      progress: 0,
      retreating: fleet.retreating && !docked,
    }
  }
  return { state: withFleets(state, fleets), arrived }
}

/**
 * Days away: back to 0 docked in a friendly port, unchanged in a zone touching one, and one more anywhere
 * else.
 */
export function rangeDay(state: GameState, rules: GameRules): GameState {
  const fleets: Record<string, Fleet> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    let daysAway = fleet.daysAway
    if (fleet.docked && mayDock(state, rules, fleet.country, fleet.place)) daysAway = 0
    else if (!touchesFriendlyPort(state, rules, fleet.country, fleet.place)) daysAway++
    if (daysAway !== fleet.daysAway) fleets[fleet.id] = { ...fleet, daysAway }
  }
  return withFleets(state, fleets)
}

/**
 * Each ship docked in a port its country holds, not fighting, regains a 30th of its monthly repair share of
 * full hull, paying that share of its gold cost and of its crew, when the country can pay both.
 */
export function repairDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const fleet of Object.values(state.navy.fleets)) {
    if (!fleet.docked || !free(s, fleet)) continue
    if (controllerOf(s, fleet.place) !== fleet.country) continue
    let changed = false
    const ships = fleet.ships.map((ship): Ship => {
      const type = shipOf(rules, ship.type)
      if (ship.hull >= type.hull) return ship
      const repaired = Math.min(
        type.hull - ship.hull,
        roundDiv(mul(type.hull, rules.navy.repair.perMonth), 30),
      )
      const share = ratio(repaired, type.hull)
      const gold = mul(type.cost.gold, share)
      const crew = mul(type.crew, share)
      const here = s.countries[fleet.country]
      if (!here || here.stock.gold < gold || here.manpowerPool < crew) return ship
      s = charge(
        charge(s, fleet.country, 'gold', 'repairs', gold),
        fleet.country,
        'manpower',
        'crews',
        crew,
      )
      changed = true
      return { ...ship, hull: ship.hull + repaired }
    })
    if (changed) s = withFleets(s, { [fleet.id]: { ...s.navy.fleets[fleet.id]!, ships } })
  }
  return s
}

/** Morale recovers a share of its maximum a day: more docked in a friendly port than at sea. */
export function fleetMoraleDay(state: GameState, rules: GameRules): GameState {
  const fleets: Record<string, Fleet> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    if (!free(state, fleet)) continue
    const max = maxFleetMorale(rules, fleet)
    if (fleet.morale >= max) continue
    const inPort = fleet.docked && mayDock(state, rules, fleet.country, fleet.place)
    const rate = inPort ? rules.navy.moraleRecovery.port : rules.navy.moraleRecovery.sea
    fleets[fleet.id] = { ...fleet, morale: Math.min(max, fleet.morale + mul(max, rate)) }
  }
  return withFleets(state, fleets)
}

/** Each country pays its warships' upkeep, a 30th of a month's a day, as the gold and food lines Navy. */
export function navyUpkeepDay(state: GameState, rules: GameRules): GameState {
  const monthly: Record<string, { gold: number; food: number }> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    const sum = (monthly[fleet.country] ??= { gold: 0, food: 0 })
    for (const ship of fleet.ships) {
      const { upkeep } = shipOf(rules, ship.type)
      sum.gold += upkeep.gold
      sum.food += upkeep.food
    }
  }
  let s = state
  for (const [country, m] of Object.entries(monthly)) {
    s = charge(s, country, 'gold', 'navy', roundDiv(m.gold, 30))
    s = charge(s, country, 'food', 'navy', roundDiv(m.food, 30))
  }
  return s
}

/**
 * An idle fleet docked where it may no longer dock sails for its ships' first home port it may reach; with
 * none, it puts out to the first zone its port touches.
 */
export function evictDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const fleet of Object.values(state.navy.fleets)) {
    if (!fleet.docked || fleet.path.length > 0 || !free(s, fleet)) continue
    if (mayDock(s, rules, fleet.country, fleet.place)) continue
    let path: string[] | null = null
    for (const home of [...new Set(fleet.ships.map((x) => x.home))]) {
      if (home === fleet.place) continue
      const found = findSeaPath(s, rules, fleet, home)
      if ('path' in found) {
        path = found.path
        break
      }
    }
    const out = rules.provinces.find((p) => p.key === fleet.place)?.seaZones[0]
    const next: Fleet =
      path !== null
        ? { ...fleet, path, progress: 0 }
        : out !== undefined
          ? { ...fleet, place: out, docked: false, path: [], progress: 0 }
          : fleet
    s = withFleets(s, { [fleet.id]: next })
  }
  return s
}

/**
 * A standing fleet off its station, idle, not fighting or retreating, at full hull and morale, sets sail
 * back to its station.
 */
export function stationDay(state: GameState, rules: GameRules): GameState {
  const fleets: Record<string, Fleet> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.station === null || fleet.place === fleet.station) continue
    if (fleet.path.length > 0 || fleet.retreating || !free(state, fleet)) continue
    if (fleet.morale < maxFleetMorale(rules, fleet)) continue
    if (fleet.ships.some((x) => x.hull < shipOf(rules, x.type).hull)) continue
    const found = findSeaPath(state, rules, fleet, fleet.station)
    if ('path' in found) fleets[fleet.id] = { ...fleet, path: found.path, progress: 0 }
  }
  return withFleets(state, fleets)
}

/** Warships of `type` calling `port` home, refitting there, or on order there as warships. */
function portWarshipsOf(state: GameState, port: string, type: ShipType): number {
  let count = 0
  for (const fleet of Object.values(state.navy.fleets)) {
    for (const ship of fleet.ships) if (ship.home === port && ship.type === type) count++
  }
  count += state.navy.refits.filter((r) => r.province === port && r.type === type).length
  count += state.navy.orders.filter(
    (o) => o.province === port && o.type === type && (o.type === 'galley' || o.replacement),
  ).length
  return count
}

/**
 * Each of the player's military ports below its target of a type orders one replacement of it at a time
 * at its province's shipyard, paid in full as a warship; or waits, with why.
 */
export function replacementsDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  if (player === null) return state
  let s = state
  for (const [port, targets] of Object.entries(state.navy.targets)) {
    if (portProblem(s, player, port) !== null) continue
    let waiting: string | null = null
    for (const type of SHIP_TYPES) {
      const target = targets[type]
      if (target === 0 || portWarshipsOf(s, port, type) >= target) continue
      const ordered = s.navy.orders.some(
        (o) => o.province === port && o.type === type && o.replacement,
      )
      if (ordered) continue
      if (!hasBuilding(s, rules, port, 'shipyard')) {
        waiting = 'ui.navy.waiting.noShipyard'
        break
      }
      const cost = orderCost(rules, type, true)
      const problem = fullProblem(s, rules, port) ?? costProblem(s, player, cost)
      if (problem) {
        waiting ??= problem.reason.replace('ui.navy.refusal.', 'ui.navy.waiting.')
        continue
      }
      s = placeOrder(s, rules, player, port, type, cost, true)
    }
    if (s.navy.waiting[port] !== waiting) {
      s = { ...s, navy: { ...s.navy, waiting: { ...s.navy.waiting, [port]: waiting } } }
    }
  }
  return s
}

/** The navy's day. */
export function navyDay(state: GameState, rules: GameRules): GameState {
  let s = refitDay(shipyardDay(state, rules), rules)
  const sailed = sailDay(s, rules)
  s = navalBattleDay(sailed.state, rules, sailed.arrived)
  s = rangeDay(s, rules)
  s = repairDay(s, rules)
  s = fleetMoraleDay(s, rules)
  s = navyUpkeepDay(s, rules)
  s = evictDay(s, rules)
  s = stationDay(s, rules)
  s = replacementsDay(s, rules)
  s = admiralsAge(payAdmirals(s, rules), rules)
  return merchantUpkeepDay(s, rules)
}
