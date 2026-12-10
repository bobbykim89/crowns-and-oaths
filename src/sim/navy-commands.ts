import type { Refusal } from './commands'
import { outsideEconomy } from './economy-state'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { charge, hasBuilding, type Paid, type ShipOrder } from './navy'
import { shipOf, SHIP_TYPES, type ShipType } from './navy-rules'

// The player's navy as commands: build a ship at a shipyard or cancel it. Checked, then applied at once,
// even while paused.

export type NavyCommand =
  { type: 'buildShip'; province: string; ship: ShipType } | { type: 'cancelShip'; order: string }

export const NAVY_COMMANDS: readonly NavyCommand['type'][] = ['buildShip', 'cancelShip']

export function isNavyCommand(command: { type: string }): command is NavyCommand {
  return (NAVY_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** What ordering a ship of `type` pays: its gold and goods, and a galley's crew and equipment too. */
export function orderCost(rules: GameRules, type: ShipType, warship: boolean): Paid {
  const ship = shipOf(rules, type)
  return {
    gold: ship.cost.gold,
    goods: ship.cost.goods,
    manpower: warship ? ship.crew : 0,
    equipment: warship ? ship.equipment : 0,
  }
}

/** Why `country` can't afford `cost`, or null. */
export function costProblem(state: GameState, country: string, cost: Paid): Refusal | null {
  const here = state.countries[country]!
  if (here.stock.gold < cost.gold) return refuse('ui.navy.refusal.gold')
  if (here.stock.goods < cost.goods) return refuse('ui.navy.refusal.goods')
  if (here.manpowerPool < cost.manpower) return refuse('ui.navy.refusal.manpower')
  if (here.stock.equipment < cost.equipment) return refuse('ui.navy.refusal.equipment')
  return null
}

/** Why `country` can't use `province`'s navy buildings now: not its own, in revolt, occupied; or null. */
export function portProblem(state: GameState, country: string, province: string): Refusal | null {
  const here = state.provinces[province]
  if (!here || here.owner !== country) return refuse('ui.navy.refusal.notYours')
  if (here.revolt) return refuse('ui.navy.refusal.inRevolt')
  if (outsideEconomy(here)) return refuse('ui.navy.refusal.occupied')
  return null
}

/** Why `country` can't order a ship of `type` at `province`'s shipyard, or null. */
export function buildProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  type: ShipType,
): Refusal | null {
  if (!SHIP_TYPES.includes(type)) return refuse('ui.navy.refusal.noShip')
  const place = portProblem(state, country, province)
  if (place) return place
  if (!hasBuilding(state, rules, province, 'shipyard')) return refuse('ui.navy.refusal.noShipyard')
  const warship = shipOf(rules, type).cargo === 0
  if (warship && !hasBuilding(state, rules, province, 'militaryPort')) {
    return refuse('ui.navy.refusal.needsMilitaryPort')
  }
  return costProblem(state, country, orderCost(rules, type, warship))
}

/** `country` paying `cost` for ships (or, `sign` −1, getting `cost` back), each on its line. */
export function payShips(state: GameState, country: string, cost: Paid, sign: 1 | -1): GameState {
  let s = charge(state, country, 'gold', 'shipbuilding', sign * cost.gold)
  s = charge(s, country, 'goods', 'shipbuilding', sign * cost.goods)
  s = charge(s, country, 'manpower', 'crews', sign * cost.manpower)
  return charge(s, country, 'equipment', 'shipbuilding', sign * cost.equipment)
}

/** `paid` × `share`, each part. */
export function shareOf(paid: Paid, share: Fixed): Paid {
  return {
    gold: mul(paid.gold, share),
    goods: mul(paid.goods, share),
    manpower: mul(paid.manpower, share),
    equipment: mul(paid.equipment, share),
  }
}

/** Whether `order` is the one its shipyard works on: the first of its province's in the queue. */
export function inWork(state: GameState, order: ShipOrder): boolean {
  return state.navy.orders.find((o) => o.province === order.province)?.id === order.id
}

/** `order` cancelled: the one in work refunds the share of its days left, a queued one in full. */
export function cancelOrder(
  state: GameState,
  rules: GameRules,
  order: ShipOrder,
  full = false,
): GameState {
  const share =
    full || !inWork(state, order) ? ONE : ratio(order.daysLeft, shipOf(rules, order.type).cost.days)
  const refunded = payShips(state, order.country, shareOf(order.paid, share), -1)
  return {
    ...refunded,
    navy: { ...refunded.navy, orders: refunded.navy.orders.filter((o) => o.id !== order.id) },
  }
}

export function navyCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: NavyCommand,
): Refusal | null {
  switch (command.type) {
    case 'buildShip':
      return buildProblem(state, rules, country, command.province, command.ship)
    case 'cancelShip': {
      const order = state.navy.orders.find((o) => o.id === command.order)
      return order?.country === country ? null : refuse('ui.navy.refusal.noOrder')
    }
  }
}

export function applyNavyCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: NavyCommand,
): GameState {
  switch (command.type) {
    case 'buildShip': {
      const warship = shipOf(rules, command.ship).cargo === 0
      const cost = orderCost(rules, command.ship, warship)
      const paid = payShips(state, country, cost, 1)
      const order: ShipOrder = {
        id: `order-${paid.navy.nextId}`,
        country,
        province: command.province,
        type: command.ship,
        daysLeft: shipOf(rules, command.ship).cost.days,
        replacement: false,
        paid: cost,
      }
      return {
        ...paid,
        navy: { ...paid.navy, orders: [...paid.navy.orders, order], nextId: paid.navy.nextId + 1 },
      }
    }
    case 'cancelShip':
      return cancelOrder(
        state,
        rules,
        state.navy.orders.find((o) => o.id === command.order)!,
      )
  }
}
