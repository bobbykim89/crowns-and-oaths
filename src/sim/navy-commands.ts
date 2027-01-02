import type { Refusal } from './commands'
import { outsideEconomy } from './economy-state'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { withoutAdmiral } from './admirals'
import { heritageBonus } from './heritage-rules'
import { findSeaPath } from './sea-paths'
import {
  applyOperationCommand,
  OPERATION_COMMANDS,
  operationProblem,
  type OperationCommand,
} from './operations'
import {
  charge,
  freeFleetNumber,
  hasBuilding,
  inNavalBattle,
  maxFleetMorale,
  mayDock,
  offDuty,
  portWarships,
  withFleets,
  type Fleet,
  type Paid,
  type Refit,
  type Ship,
  type ShipOrder,
  portCapacity,
} from './navy'
import { noCargo, shipOf, SHIP_TYPES, type CargoShipType, type ShipType } from './navy-rules'
import { hasUnlock, researchBonus, shipDays, unlockedBy } from './research'

// The player's navy as commands: build ships at shipyards, refit, decommission and scrap them, and set
// home ports. Checked, then applied at once, even while paused.

export type NavyCommand =
  | { type: 'buildShip'; province: string; ship: ShipType }
  | { type: 'cancelShip'; order: string }
  /** A cargo ship of the merchant fleet refitted as a warship at a military port. */
  | { type: 'refitShip'; province: string; ship: CargoShipType }
  /** A warship back to the merchant fleet, in a friendly port. */
  | { type: 'decommissionShip'; fleet: string; ship: string }
  /** A warship removed, its crew back to manpower, in a friendly port. */
  | { type: 'scrapShip'; fleet: string; ship: string }
  /** The fleet's ships call home the player's military port it is docked in. */
  | { type: 'setHomePort'; fleet: string }
  /** Sails along the fastest path to a sea zone or a port it may dock in. */
  | { type: 'moveFleet'; fleet: string; to: string }
  | { type: 'stopFleet'; fleet: string }
  /** Every other idle fleet of the country in the same place joins this one. */
  | { type: 'mergeFleets'; fleet: string }
  /**
   * Halves the fleet; with `deepWater`, its ships that cross deep water split off from its galleys; with
   * `ships`, those split off and the rest stay.
   */
  | { type: 'splitFleet'; fleet: string; deepWater?: boolean; ships?: readonly string[] }
  | { type: 'hireAdmiral'; candidate: string }
  /** Puts an admiral on a fleet; a fleet that has one swaps them. */
  | { type: 'assignAdmiral'; admiral: string; fleet: string }
  | { type: 'unassignAdmiral'; admiral: string }
  | { type: 'dismissAdmiral'; admiral: string }
  /** How many warships of a type the player's military port keeps, replacing those lost. */
  | { type: 'setShipTarget'; port: string; ship: ShipType; count: number }
  | OperationCommand

export const NAVY_COMMANDS: readonly NavyCommand['type'][] = [
  'buildShip',
  'cancelShip',
  'refitShip',
  'decommissionShip',
  'scrapShip',
  'setHomePort',
  'moveFleet',
  'stopFleet',
  'mergeFleets',
  'splitFleet',
  'hireAdmiral',
  'assignAdmiral',
  'unassignAdmiral',
  'dismissAdmiral',
  'setShipTarget',
  ...OPERATION_COMMANDS,
]

export function isNavyCommand(command: { type: string }): command is NavyCommand {
  return (NAVY_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/**
 * What `country` ordering a ship of `type` pays: its gold and goods × (1 + its heritage's `ship.cost`), and a
 * galley's crew and equipment too.
 */
export function orderCost(
  rules: GameRules,
  country: string,
  type: ShipType,
  warship: boolean,
): Paid {
  const ship = shipOf(rules, type)
  const factor = ONE + heritageBonus(rules, country, 'ship.cost')
  return {
    gold: mul(ship.cost.gold, factor),
    goods: mul(ship.cost.goods, factor),
    manpower: warship ? ship.crew : 0,
    equipment: warship ? ship.equipment : 0,
  }
}

/** Why `country` can't afford `cost` with `gold` of its treasury to spend (all of it), or null. */
export function costProblem(
  state: GameState,
  country: string,
  cost: Paid,
  gold: Fixed = state.countries[country]!.stock.gold,
): Refusal | null {
  const here = state.countries[country]!
  if (gold < cost.gold) return refuse('ui.navy.refusal.gold')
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
  const owner = state.provinces[port]?.owner ?? null
  const capacity =
    owner === null ? rules.navy.portCapacity : portCapacity(state, rules, owner, port)
  return count + adding > capacity
    ? refuse('ui.navy.refusal.portFull', { count: String(count), capacity: String(capacity) })
    : null
}

/** The days `country`'s refit takes: the navy's refit days × (1 + its heritage's `ship.days`), rounded up. */
export function refitDays(rules: GameRules, country: string): number {
  const factor = ONE + heritageBonus(rules, country, 'ship.days')
  return Math.ceil((rules.navy.refitDays * factor) / ONE)
}

/** What `country`'s refit of `type` pays: the ship's crew, and its equipment × (1 + Gunpowder's refit equipment). */
export function refitCost(
  state: GameState,
  rules: GameRules,
  country: string,
  type: ShipType,
): Paid {
  const ship = shipOf(rules, type)
  const equipment = mul(
    ship.equipment,
    ONE + researchBonus(state, rules, country, 'refit.equipment'),
  )
  return { gold: 0, goods: 0, manpower: ship.crew, equipment }
}

/** The refusal for a refit with no cargo ship of its type. */
const NO_CARGO: Readonly<Record<CargoShipType, string>> = {
  caravel: 'ui.navy.refusal.noCargoCaravel',
  carrack: 'ui.navy.refusal.noCargoCarrack',
  galleon: 'ui.navy.refusal.noCargoGalleon',
}

/** Why `country` can't refit a cargo ship of `type` at `province`, or null. */
export function refitProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  type: CargoShipType,
): Refusal | null {
  const place = portProblem(state, country, province)
  if (place) return place
  if (!hasBuilding(state, rules, province, 'militaryPort')) {
    return refuse('ui.navy.refusal.noMilitaryPort')
  }
  if ((state.navy.merchant[country]?.[type] ?? 0) < 1) {
    return refuse(NO_CARGO[type])
  }
  return (
    fullProblem(state, rules, province) ??
    costProblem(state, country, refitCost(state, rules, country, type))
  )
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

type FleetCommand = Extract<
  NavyCommand,
  { type: 'moveFleet' | 'stopFleet' | 'mergeFleets' | 'splitFleet' }
>

/** `country`'s other idle fleets in the fleet's place (not moving, retreating or fighting), by number. */
function mergeable(state: GameState, fleet: Fleet): Fleet[] {
  return Object.values(state.navy.fleets)
    .filter(
      (f) =>
        f.id !== fleet.id &&
        f.country === fleet.country &&
        f.place === fleet.place &&
        f.docked === fleet.docked &&
        f.path.length === 0 &&
        !f.retreating &&
        !inNavalBattle(state, f.id),
    )
    .sort((a, b) => a.number - b.number)
}

/** Why `country` can't give `fleet` an order, or null. */
function fleetProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  command: FleetCommand,
): Refusal | null {
  const fleet = state.navy.fleets[command.fleet]
  if (!fleet || fleet.country !== country) return refuse('ui.navy.refusal.noFleet')
  if (inNavalBattle(state, fleet.id)) return refuse('ui.navy.refusal.inBattle')
  if (fleet.retreating) return refuse('ui.navy.refusal.retreating')
  switch (command.type) {
    case 'moveFleet': {
      const found = findSeaPath(state, rules, fleet, command.to)
      return 'refusal' in found ? refuse(`ui.navy.refusal.${found.refusal}`) : null
    }
    case 'stopFleet':
      return fleet.path.length > 0 ? null : refuse('ui.navy.refusal.notMoving')
    case 'mergeFleets':
      return mergeable(state, fleet).length > 0 ? null : refuse('ui.navy.refusal.nothingToMerge')
    case 'splitFleet': {
      const listed = command.ships
      if (listed !== undefined) {
        if (command.deepWater) return refuse('ui.navy.refusal.notInFleet')
        if (fleet.ships.length <= 1) return refuse('ui.navy.refusal.tooSmallToSplit')
        if (listed.length === 0) return refuse('ui.navy.refusal.splitNone')
        const ids = new Set(fleet.ships.map((s) => s.id))
        if (!listed.every((id) => ids.has(id))) return refuse('ui.navy.refusal.notInFleet')
        return new Set(listed).size >= ids.size ? refuse('ui.navy.refusal.splitAll') : null
      }
      if (command.deepWater) {
        const deep = fleet.ships.filter((s) => shipOf(rules, s.type).deepWater).length
        return deep > 0 && deep < fleet.ships.length ? null : refuse('ui.navy.refusal.allOneKind')
      }
      return fleet.ships.length > 1 ? null : refuse('ui.navy.refusal.tooSmallToSplit')
    }
  }
}

/** The fleet's morale as a share of its maximum (ONE for a fleet with none to lose). */
function moraleShare(rules: GameRules, fleets: readonly Fleet[]): Fixed {
  const max = fleets.reduce((sum, f) => sum + maxFleetMorale(rules, f), 0)
  const morale = fleets.reduce((sum, f) => sum + f.morale, 0)
  return max === 0 ? ONE : Math.min(ONE, ratio(morale, max))
}

type AdmiralCommand = Extract<
  NavyCommand,
  { type: 'hireAdmiral' | 'assignAdmiral' | 'unassignAdmiral' | 'dismissAdmiral' }
>

/** Why `country` can't hire, assign, unassign or dismiss an admiral, or null. */
function admiralProblem(
  state: GameState,
  country: string,
  command: AdmiralCommand,
): Refusal | null {
  if (command.type === 'hireAdmiral') {
    return (state.navy.admiralCandidates[country] ?? []).some((c) => c.id === command.candidate)
      ? null
      : refuse('ui.navy.refusal.noCandidate')
  }
  const hired = (state.navy.admirals[country] ?? []).some((a) => a.id === command.admiral)
  if (!hired) return refuse('ui.navy.refusal.noAdmiral')
  const leading = Object.values(state.navy.fleets).find((f) => f.admiral === command.admiral)
  if (command.type === 'assignAdmiral') {
    const fleet = state.navy.fleets[command.fleet]
    if (fleet?.country !== country) return refuse('ui.navy.refusal.noFleet')
    if (inNavalBattle(state, fleet.id) || (leading && inNavalBattle(state, leading.id))) {
      return refuse('ui.navy.refusal.inBattle')
    }
    return null
  }
  if (leading && inNavalBattle(state, leading.id)) return refuse('ui.navy.refusal.inBattle')
  if (command.type === 'unassignAdmiral' && !leading) return refuse('ui.navy.refusal.notAssigned')
  return null
}

/** Why `country` can't build `type` yet: it needs the research that unlocks it; null when it may. */
export function lockedProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  type: ShipType,
): Refusal | null {
  const unlock = shipOf(rules, type).unlock
  if (unlock === null || hasUnlock(state, country, unlock)) return null
  return refuse('ui.navy.refusal.needsResearch', { project: unlockedBy(rules, unlock) ?? '' })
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
  const locked = lockedProblem(state, rules, country, type)
  if (locked) return locked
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
  return costProblem(state, country, orderCost(rules, country, type, warship))
}

/** `country` paying `cost` for ships (or, `sign` −1, getting `cost` back), each on its line. */
export function payShips(state: GameState, country: string, cost: Paid, sign: 1 | -1): GameState {
  let s = charge(state, country, 'gold', 'shipbuilding', sign * cost.gold)
  s = charge(s, country, 'goods', 'shipbuilding', sign * cost.goods)
  s = charge(s, country, 'manpower', 'crews', sign * cost.manpower)
  return charge(s, country, 'equipment', 'shipbuilding', sign * cost.equipment)
}

/**
 * A ship of `type` ordered at `province`'s shipyard, `cost` paid. A replacement joins the end of the queue;
 * the player's own order goes ahead of the replacements not yet in work.
 */
export function placeOrder(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  type: ShipType,
  cost: Paid,
  replacement: boolean,
): GameState {
  const paid = payShips(state, country, cost, 1)
  const days = shipDays(state, rules, country, type)
  const order: ShipOrder = {
    id: `order-${paid.navy.nextId}`,
    country,
    province,
    type,
    daysLeft: days,
    days,
    replacement,
    paid: cost,
  }
  const orders = [...paid.navy.orders]
  const working = orders.find((o) => o.province === province)
  const before = replacement
    ? -1
    : orders.findIndex((o) => o.province === province && o.replacement && o.id !== working?.id)
  if (before < 0) orders.push(order)
  else orders.splice(before, 0, order)
  return { ...paid, navy: { ...paid.navy, orders, nextId: paid.navy.nextId + 1 } }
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
  const share = full || !inWork(state, order) ? ONE : ratio(order.daysLeft, order.days)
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
    case 'startPatrol':
    case 'startConvoy':
    case 'startRaid':
    case 'startSupport':
    case 'joinOperation':
    case 'endOperation':
      return operationProblem(state, rules, country, command)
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
    case 'moveFleet':
    case 'stopFleet':
    case 'mergeFleets':
    case 'splitFleet':
      return fleetProblem(state, rules, country, command)
    case 'hireAdmiral':
    case 'assignAdmiral':
    case 'unassignAdmiral':
    case 'dismissAdmiral':
      return admiralProblem(state, country, command)
    case 'setShipTarget': {
      const here = state.provinces[command.port]
      if (here?.owner !== country || !hasBuilding(state, rules, command.port, 'militaryPort')) {
        return refuse('ui.navy.refusal.notOwnPort')
      }
      const { count } = command
      const fits =
        Number.isInteger(count) &&
        count >= 0 &&
        count <= portCapacity(state, rules, country, command.port)
      if (!fits || !SHIP_TYPES.includes(command.ship)) return refuse('ui.navy.refusal.badTarget')
      // A locked type's target may only fall (one taken with a port steps down to 0); raising it needs research.
      const was = state.navy.targets[command.port]?.[command.ship] ?? 0
      return count > was ? lockedProblem(state, rules, country, command.ship) : null
    }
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
      const cost = orderCost(rules, country, command.ship, warship)
      return placeOrder(state, rules, country, command.province, command.ship, cost, false)
    }
    case 'cancelShip':
      return cancelOrder(
        state,
        rules,
        state.navy.orders.find((o) => o.id === command.order)!,
      )
    case 'refitShip': {
      const cost = refitCost(state, rules, country, command.ship)
      let s = charge(state, country, 'manpower', 'crews', cost.manpower)
      s = charge(s, country, 'equipment', 'refits', cost.equipment)
      const fleet = s.navy.merchant[country]!
      const refit: Refit = {
        id: `refit-${s.navy.nextId}`,
        country,
        province: command.province,
        type: command.ship,
        daysLeft: refitDays(rules, country),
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
      const merchant = s.navy.merchant[country] ?? noCargo()
      const type = ship.type as CargoShipType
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
    case 'startPatrol':
    case 'startConvoy':
    case 'startRaid':
    case 'startSupport':
    case 'joinOperation':
    case 'endOperation':
      return applyOperationCommand(state, rules, country, command)
    // Ordering a fleet by hand takes it off its operation.
    case 'moveFleet': {
      const s = offDuty(state, [command.fleet])
      const fleet = s.navy.fleets[command.fleet]!
      const found = findSeaPath(s, rules, fleet, command.to) as { path: string[] }
      return withFleets(s, { [fleet.id]: { ...fleet, path: found.path, progress: 0 } })
    }
    case 'stopFleet': {
      const s = offDuty(state, [command.fleet])
      const fleet = s.navy.fleets[command.fleet]!
      return withFleets(s, { [fleet.id]: { ...fleet, path: [], progress: 0 } })
    }
    case 'mergeFleets': {
      const fleet = state.navy.fleets[command.fleet]!
      const others = mergeable(state, fleet)
      state = offDuty(state, [fleet.id, ...others.map((f) => f.id)])
      const all = [fleet, ...others]
      const ships = all.flatMap((f) => f.ships)
      const share = moraleShare(rules, all)
      const admiral = fleet.admiral ?? others.find((f) => f.admiral !== null)?.admiral ?? null
      const merged: Fleet = {
        ...fleet,
        ships,
        admiral,
        morale: mul(maxFleetMorale(rules, { ships }), share),
        daysAway: Math.max(...all.map((f) => f.daysAway)),
        path: [],
        progress: 0,
      }
      return withFleets(state, {
        [fleet.id]: merged,
        ...Object.fromEntries(others.map((f) => [f.id, null])),
      })
    }
    case 'splitFleet': {
      state = offDuty(state, [command.fleet])
      const fleet = state.navy.fleets[command.fleet]!
      const order = (type: ShipType) => SHIP_TYPES.indexOf(type)
      const sorted = [...fleet.ships].sort((a, b) => order(a.type) - order(b.type))
      const share = moraleShare(rules, [fleet])
      const deep = (ship: (typeof sorted)[number]) => shipOf(rules, ship.type).deepWater
      const listed = command.ships
      const leaves = (ship: (typeof sorted)[number], i: number) =>
        listed ? listed.includes(ship.id) : command.deepWater ? deep(ship) : i % 2 === 1
      // A list or a deep-water split keeps the fleet's order; halving goes by type.
      const ships = listed || command.deepWater ? fleet.ships : sorted
      const keptShips = ships.filter((s, i) => !leaves(s, i))
      const splitShips = ships.filter(leaves)
      const kept: Fleet = {
        ...fleet,
        ships: keptShips,
        morale: mul(maxFleetMorale(rules, { ships: keptShips }), share),
      }
      const split: Fleet = {
        ...fleet,
        id: `fleet-${state.navy.nextId}`,
        number: freeFleetNumber(state, country),
        ships: splitShips,
        admiral: null,
        morale: mul(maxFleetMorale(rules, { ships: splitShips }), share),
        path: [],
        progress: 0,
      }
      const next = withFleets(state, { [fleet.id]: kept, [split.id]: split })
      return { ...next, navy: { ...next.navy, nextId: next.navy.nextId + 1 } }
    }
    case 'hireAdmiral': {
      const offered = state.navy.admiralCandidates[country] ?? []
      const hired = offered.find((c) => c.id === command.candidate)!
      return {
        ...state,
        navy: {
          ...state.navy,
          admiralCandidates: {
            ...state.navy.admiralCandidates,
            [country]: offered.filter((c) => c.id !== hired.id),
          },
          admirals: {
            ...state.navy.admirals,
            [country]: [...(state.navy.admirals[country] ?? []), hired],
          },
        },
      }
    }
    case 'assignAdmiral': {
      const target = state.navy.fleets[command.fleet]!
      const previous = Object.values(state.navy.fleets).find((f) => f.admiral === command.admiral)
      if (previous?.id === target.id) return state
      const changes: Record<string, Fleet> = {
        [target.id]: { ...target, admiral: command.admiral },
      }
      // Swap: the target's admiral takes the moved one's old fleet, or none.
      if (previous) changes[previous.id] = { ...previous, admiral: target.admiral }
      return withFleets(state, changes)
    }
    case 'unassignAdmiral': {
      const fleet = Object.values(state.navy.fleets).find((f) => f.admiral === command.admiral)!
      return withFleets(state, { [fleet.id]: { ...fleet, admiral: null } })
    }
    case 'dismissAdmiral':
      return withoutAdmiral(state, country, command.admiral)
    case 'setShipTarget': {
      const current =
        state.navy.targets[command.port] ??
        (Object.fromEntries(SHIP_TYPES.map((t) => [t, 0])) as Record<ShipType, number>)
      const next = { ...current, [command.ship]: command.count }
      return {
        ...state,
        navy: { ...state.navy, targets: { ...state.navy.targets, [command.port]: next } },
      }
    }
  }
}
