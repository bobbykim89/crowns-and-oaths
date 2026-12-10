import type { Refusal } from './commands'
import { outsideEconomy } from './economy-state'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  charge,
  hasBuilding,
  maxFleetMorale,
  mayDock,
  portWarships,
  withFleets,
  type Fleet,
  type Paid,
  type Refit,
  type Ship,
  type ShipOrder,
} from './navy'
import { shipOf, SHIP_TYPES, type ShipType } from './navy-rules'

// The player's navy as commands: build ships at shipyards, refit, decommission and scrap them, and set
// home ports. Checked, then applied at once, even while paused.

export type NavyCommand =
  | { type: 'buildShip'; province: string; ship: ShipType }
  | { type: 'cancelShip'; order: string }
  /** A cargo ship of the merchant fleet refitted as a warship at a military port. */
  | { type: 'refitShip'; province: string; ship: 'caravel' | 'carrack' }
  /** A warship back to the merchant fleet, in a friendly port. */
  | { type: 'decommissionShip'; fleet: string; ship: string }
  /** A warship removed, its crew back to manpower, in a friendly port. */
  | { type: 'scrapShip'; fleet: string; ship: string }
  /** The fleet's ships call home the player's military port it is docked in. */
  | { type: 'setHomePort'; fleet: string }

export const NAVY_COMMANDS: readonly NavyCommand['type'][] = [
  'buildShip',
  'cancelShip',
  'refitShip',
  'decommissionShip',
  'scrapShip',
  'setHomePort',
]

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

/** "The port is full (25 of 25)" when `port` can call no more warships home, else null. */
export function fullProblem(
  state: GameState,
  rules: GameRules,
  port: string,
  adding = 1,
): Refusal | null {
  const count = portWarships(state, port)
  const capacity = rules.navy.portCapacity
  return count + adding > capacity
    ? refuse('ui.navy.refusal.portFull', { count: String(count), capacity: String(capacity) })
    : null
}

/** What a refit of `type` pays: the ship's crew and equipment. */
export function refitCost(rules: GameRules, type: ShipType): Paid {
  const ship = shipOf(rules, type)
  return { gold: 0, goods: 0, manpower: ship.crew, equipment: ship.equipment }
}

/** Why `country` can't refit a cargo ship of `type` at `province`, or null. */
export function refitProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  type: 'caravel' | 'carrack',
): Refusal | null {
  const place = portProblem(state, country, province)
  if (place) return place
  if (!hasBuilding(state, rules, province, 'militaryPort')) {
    return refuse('ui.navy.refusal.noMilitaryPort')
  }
  if ((state.navy.merchant[country]?.[type] ?? 0) < 1) {
    return refuse(
      type === 'caravel' ? 'ui.navy.refusal.noCargoCaravel' : 'ui.navy.refusal.noCargoCarrack',
    )
  }
  return fullProblem(state, rules, province) ?? costProblem(state, country, refitCost(rules, type))
}

/** Why `country` can't decommission or scrap `ship` of `fleet`, or null. */
function shipProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  command: { type: 'decommissionShip' | 'scrapShip'; fleet: string; ship: string },
): Refusal | null {
  const fleet = state.navy.fleets[command.fleet]
  const ship = fleet?.ships.find((s) => s.id === command.ship)
  if (!fleet || fleet.country !== country || !ship) return refuse('ui.navy.refusal.noFleet')
  if (fleet.retreating) return refuse('ui.navy.refusal.retreating')
  if (!fleet.docked || !mayDock(state, rules, country, fleet.place)) {
    return refuse('ui.navy.refusal.notInPort')
  }
  if (command.type === 'decommissionShip' && shipOf(rules, ship.type).cargo === 0) {
    return refuse('ui.navy.refusal.galleyNoCargo')
  }
  return null
}

/** `ship` taken off `fleet` (the fleet gone with its last ship), its crew back in the share of its hull left. */
function withoutShip(state: GameState, rules: GameRules, fleet: Fleet, ship: Ship): GameState {
  const type = shipOf(rules, ship.type)
  const ships = fleet.ships.filter((s) => s.id !== ship.id)
  const left: Fleet | null =
    ships.length === 0
      ? null
      : { ...fleet, ships, morale: Math.min(fleet.morale, maxFleetMorale(rules, { ships })) }
  const crew = mul(type.crew, ratio(ship.hull, type.hull))
  return charge(withFleets(state, { [fleet.id]: left }), fleet.country, 'manpower', 'crews', -crew)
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
  if (warship) {
    const full = fullProblem(state, rules, province)
    if (full) return full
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
    case 'refitShip':
      return refitProblem(state, rules, country, command.province, command.ship)
    case 'decommissionShip':
    case 'scrapShip':
      return shipProblem(state, rules, country, command)
    case 'setHomePort': {
      const fleet = state.navy.fleets[command.fleet]
      if (!fleet || fleet.country !== country) return refuse('ui.navy.refusal.noFleet')
      const here = state.provinces[fleet.place]
      if (
        !fleet.docked ||
        here?.owner !== country ||
        !hasBuilding(state, rules, fleet.place, 'militaryPort')
      ) {
        return refuse('ui.navy.refusal.notOwnPort')
      }
      const moving = fleet.ships.filter((s) => s.home !== fleet.place).length
      return moving === 0 ? null : fullProblem(state, rules, fleet.place, moving)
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
    case 'refitShip': {
      const cost = refitCost(rules, command.ship)
      let s = charge(state, country, 'manpower', 'crews', cost.manpower)
      s = charge(s, country, 'equipment', 'refits', cost.equipment)
      const fleet = s.navy.merchant[country]!
      const refit: Refit = {
        id: `refit-${s.navy.nextId}`,
        country,
        province: command.province,
        type: command.ship,
        daysLeft: rules.navy.refitDays,
        paid: cost,
      }
      const merchant = { ...fleet, [command.ship]: fleet[command.ship] - 1 }
      return {
        ...s,
        navy: {
          ...s.navy,
          merchant: { ...s.navy.merchant, [country]: merchant },
          refits: [...s.navy.refits, refit],
          nextId: s.navy.nextId + 1,
        },
      }
    }
    case 'decommissionShip': {
      const fleet = state.navy.fleets[command.fleet]!
      const ship = fleet.ships.find((x) => x.id === command.ship)!
      const s = withoutShip(state, rules, fleet, ship)
      const merchant = s.navy.merchant[country] ?? { caravel: 0, carrack: 0 }
      const type = ship.type as 'caravel' | 'carrack'
      const back = { ...merchant, [type]: merchant[type] + 1 }
      return { ...s, navy: { ...s.navy, merchant: { ...s.navy.merchant, [country]: back } } }
    }
    case 'scrapShip': {
      const fleet = state.navy.fleets[command.fleet]!
      return withoutShip(
        state,
        rules,
        fleet,
        fleet.ships.find((x) => x.id === command.ship)!,
      )
    }
    case 'setHomePort': {
      const fleet = state.navy.fleets[command.fleet]!
      const ships = fleet.ships.map((x) => ({ ...x, home: fleet.place }))
      return withFleets(state, { [fleet.id]: { ...fleet, ships } })
    }
  }
}
