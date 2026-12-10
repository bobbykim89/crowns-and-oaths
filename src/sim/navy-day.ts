import { fromDayNumber } from './calendar'
import { outsideEconomy } from './economy-state'
import type { GameRules, GameState } from './game'
import { roundDiv } from './fixed'
import { charge, dockWarship, type ShipOrder } from './navy'
import { shipOf } from './navy-rules'
import { cancelOrder } from './navy-commands'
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

/** The navy's day. */
export function navyDay(state: GameState, rules: GameRules): GameState {
  return merchantUpkeepDay(refitDay(shipyardDay(state, rules), rules), rules)
}
