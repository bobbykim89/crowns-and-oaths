import { admiralsAge, payAdmirals } from './admirals'
import { available } from './ai-savings'
import { fromDayNumber } from './calendar'
import { outsideEconomy } from './economy-state'
import type { GameRules, GameState } from './game'
import { mul, ratio, roundDiv, type Fixed } from './fixed'
import {
  charge,
  dockWarship,
  hasBuilding,
  inNavalBattle,
  maxFleetMorale,
  mayDock,
  PIRATES,
  portWarships,
  withFleets,
  type Fleet,
  type Refit,
  type Ship,
  type ShipOrder,
  warshipGold,
} from './navy'
import { transportsHomeDay } from './landings-day'
import { controllerOf } from './ownership'
import { findSeaPath, zoneDays } from './sea-paths'
import {
  cargoUpkeepIn,
  isCargoType,
  noCargo,
  shipOf,
  SHIP_TYPES,
  type CargoShipType,
} from './navy-rules'
import {
  cancelOrder,
  costProblem,
  fullProblem,
  lockedProblem,
  orderCost,
  placeOrder,
  portProblem,
} from './navy-commands'
import { dominanceDay } from './dominance'
import { operationsDay, raidDay } from './operations-day'
import { piratesLeaveDay, sinkCargoDay, spawnPiratesDay } from './pirates'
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
  const cargo = isCargoType(order.type) && !order.replacement
  if (cargo) {
    const fleet = s.navy.merchant[order.country] ?? noCargo()
    const type = order.type as CargoShipType
    const merchant = { ...fleet, [type]: fleet[type] + 1 }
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

/** `refit` cancelled: its crew, equipment and cargo ship come back. */
export function cancelRefit(state: GameState, refit: Refit): GameState {
  let s = charge(state, refit.country, 'manpower', 'crews', -refit.paid.manpower)
  s = charge(s, refit.country, 'equipment', 'refits', -refit.paid.equipment)
  const fleet = s.navy.merchant[refit.country] ?? noCargo()
  const type = refit.type as CargoShipType
  const merchant = { ...s.navy.merchant, [refit.country]: { ...fleet, [type]: fleet[type] + 1 } }
  const refits = s.navy.refits.filter((r) => r.id !== refit.id)
  return { ...s, navy: { ...s.navy, refits, merchant } }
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
      s = cancelRefit(s, refit)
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
    const monthly = cargoUpkeepIn(rules, fleet)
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
    if (fleet.country === PIRATES) continue
    let daysAway = fleet.daysAway
    if (fleet.docked && mayDock(state, rules, fleet.country, fleet.place)) daysAway = 0
    else if (!touchesFriendlyPort(state, rules, fleet.country, fleet.place)) daysAway++
    if (daysAway !== fleet.daysAway) fleets[fleet.id] = { ...fleet, daysAway }
  }
  return withFleets(state, fleets)
}

/** The equipment that mends `hull` of a ship's hull: a fifth of it. */
export function repairEquipment(hull: Fixed): Fixed {
  return roundDiv(hull, 5)
}

/**
 * Each ship docked in a port its country holds, not fighting, regains a 30th of its monthly repair share of
 * full hull, paying that share of its gold cost and of its crew, and a fifth of the hull it mends in
 * equipment, when the country can pay all three.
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
      const equipment = repairEquipment(repaired)
      const here = s.countries[fleet.country]
      if (
        !here ||
        here.stock.gold < gold ||
        here.manpowerPool < crew ||
        here.stock.equipment < equipment
      )
        return ship
      s = charge(s, fleet.country, 'gold', 'repairs', gold)
      s = charge(s, fleet.country, 'manpower', 'crews', crew)
      s = charge(s, fleet.country, 'equipment', 'repairs', equipment)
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

/**
 * Each country pays its warships' gold upkeep (with its Gunpowder), a 30th of a month's a day, as the gold line Navy. Their food
 * is eaten in the economy's day with the people's and the soldiers' (`sailorFood`), sharing any shortage.
 */
export function navyUpkeepDay(state: GameState, rules: GameRules): GameState {
  const monthly: Record<string, number> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    for (const ship of fleet.ships) {
      monthly[fleet.country] =
        (monthly[fleet.country] ?? 0) + warshipGold(state, rules, fleet.country, ship.type)
    }
  }
  let s = state
  for (const [country, gold] of Object.entries(monthly)) {
    s = charge(s, country, 'gold', 'navy', roundDiv(gold, 30))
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
 * back to its station. With the AI on, the AI places its countries' fleets: only pirates keep a station.
 */
export function stationDay(state: GameState, rules: GameRules): GameState {
  const fleets: Record<string, Fleet> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.station === null || fleet.place === fleet.station) continue
    if (state.ai && fleet.country !== PIRATES) continue
    if (fleet.path.length > 0 || fleet.retreating || !free(state, fleet)) continue
    if (fleet.morale < maxFleetMorale(rules, fleet)) continue
    if (fleet.ships.some((x) => x.hull < shipOf(rules, x.type).hull)) continue
    const found = findSeaPath(state, rules, fleet, fleet.station)
    if ('path' in found) fleets[fleet.id] = { ...fleet, path: found.path, progress: 0 }
  }
  return withFleets(state, fleets)
}

/**
 * Each military port below its target of a type orders one replacement of it at a time at its province's
 * shipyard, paid in full as a warship by the port's owner, an AI's from its navy's savings; or waits, with why.
 */
export function replacementsDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const [port, targets] of Object.entries(state.navy.targets)) {
    const owner = s.provinces[port]?.owner ?? null
    if (owner === null || portProblem(s, owner, port) !== null) continue
    let waiting: string | null = null
    for (const type of SHIP_TYPES) {
      const target = targets[type]
      if (target === 0 || portWarships(s, port, type) >= target) continue
      const ordered = s.navy.orders.some(
        (o) => o.province === port && o.type === type && o.replacement,
      )
      if (ordered) continue
      if (lockedProblem(s, rules, owner, type)) {
        waiting ??= 'ui.navy.waiting.needsResearch'
        continue
      }
      if (!hasBuilding(s, rules, port, 'shipyard')) {
        waiting = 'ui.navy.waiting.noShipyard'
        break
      }
      const cost = orderCost(rules, owner, type, true)
      // An AI's navy pays from its own savings; the player has none, and pays from the treasury.
      const gold = available(s, owner, 'navy')
      const problem = fullProblem(s, rules, port) ?? costProblem(s, owner, cost, gold)
      if (problem) {
        waiting ??= problem.reason.replace('ui.navy.refusal.', 'ui.navy.waiting.')
        continue
      }
      s = placeOrder(s, rules, owner, port, type, cost, true)
    }
    if (s.navy.waiting[port] !== waiting) {
      s = { ...s, navy: { ...s.navy, waiting: { ...s.navy.waiting, [port]: waiting } } }
    }
  }
  return s
}

/** The navy's day. */
export function navyDay(state: GameState, rules: GameRules): GameState {
  let s = refitDay(shipyardDay(transportsHomeDay(state), rules), rules)
  const sailed = sailDay(operationsDay(s, rules), rules)
  s = navalBattleDay(sailed.state, rules, sailed.arrived)
  s = dominanceDay(s, rules)
  s = raidDay(s, rules)
  s = piratesLeaveDay(s)
  s = sinkCargoDay(s, rules)
  s = spawnPiratesDay(s, rules)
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
