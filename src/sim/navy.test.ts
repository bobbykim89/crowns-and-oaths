import { expect, test } from 'vitest'
import { applyCommand, commandRefusal, type Command } from './commands'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { foodDemand } from './economy-state'
import { soldierFood } from './military'
import {
  cargoNeed,
  cargoOf,
  cargoShare,
  dockWarship,
  fleetsOf,
  maxFleetMorale,
  mayDock,
  rangeFactor,
  portCapacity,
  portWarships,
  sailorFood,
  warshipGold,
  routeNeed,
  withFleets,
  type Fleet,
  hasBuilding,
  movingSeaRoutes,
} from './navy'
import { mul, ONE, percent, ratio, roundDiv } from './fixed'
import {
  treaty,
  withHarbour,
  withResearchBonuses,
  withSouthPort,
  withTreaty,
  middlemanRules,
  middlemanWorld,
  seaMiddlemanRules,
  twoSeaMiddlemanRules,
  withMiddleman,
} from './test-rules'
import { monthlyCapacity, type Route } from './trade'
import { navyDay, repairDay } from './navy-day'
import { buildProblem, refitCost } from './navy-commands'
import { shipOf } from './navy-rules'
import {
  addArmy,
  addFleet,
  setRevolt,
  setStock,
  testRules,
  withMilitaryPort,
  withProvince,
  withHeritage,
  withShipyard,
  withJobs,
  withStaffed,
} from './test-rules'

const rules = testRules()
/** North with a merchant from a trading port at e, for an overland route. */
const withBuildings0 = (s: GameState): GameState => ({
  ...s,
  provinces: { ...s.provinces, e: { ...s.provinces.e!, buildings: ['trading_port'] } },
})

/** North with a shipyard at e and plenty of gold, goods and equipment. */
function start(r: GameRules = rules): GameState {
  let s = withShipyard(newGame(r, 1, 'north'), 'e')
  s = setStock(s, 'north', 'gold', fixed(1000))
  s = setStock(s, 'north', 'goods', fixed(1000))
  return setStock(s, 'north', 'equipment', fixed(1000))
}

function apply(state: GameState, command: Command, r: GameRules = rules): GameState {
  const result = applyCommand(state, r, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

function refusal(state: GameState, command: Command): string | null {
  const result = applyCommand(state, rules, 'north', command)
  return result.ok ? null : result.refusal.reason
}

function days(state: GameState, n: number, r: GameRules = rules): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = { ...navyDay(s, r), day: s.day + 1 }
  return s
}

const north = (s: GameState) => s.countries.north!

test('building a caravel pays its gold and goods and queues it', () => {
  const s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  expect(north(s).stock.gold).toBe(fixed(980))
  expect(north(s).stock.goods).toBe(fixed(990))
  expect(north(s).month.gold.shipbuilding).toBe(-fixed(20))
  expect(north(s).month.goods.shipbuilding).toBe(-fixed(10))
  expect(s.navy.orders).toHaveLength(1)
  expect(s.navy.orders[0]).toMatchObject({ province: 'e', type: 'caravel', daysLeft: 90 })
})

test('a shipyard works one ship at a time', () => {
  let s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'caravel' })
  const merchant = (x: GameState) => x.navy.merchant.north?.caravel ?? 0
  const before = merchant(s)
  s = days(s, 90)
  expect(merchant(s)).toBe(before + 1)
  expect(s.navy.orders).toHaveLength(1)
  expect(s.navy.orders[0]!.daysLeft).toBe(90)
  s = days(s, 90)
  expect(merchant(s)).toBe(before + 2)
  expect(s.navy.orders).toHaveLength(0)
})

test('a galley needs a military port here', () => {
  expect(refusal(start(), { type: 'buildShip', province: 'e', ship: 'galley' })).toBe(
    'ui.navy.refusal.needsMilitaryPort',
  )
  const ported = withMilitaryPort(start(), 'e')
  const pool = north(ported).manpowerPool
  let s = apply(ported, { type: 'buildShip', province: 'e', ship: 'galley' })
  expect(north(s).manpowerPool).toBe(pool - fixed(200))
  expect(north(s).month.manpower.crews).toBe(-fixed(200))
  expect(north(s).month.equipment.shipbuilding).toBe(-fixed(5))
  s = days(s, 60)
  const fleets = fleetsOf(s, 'north')
  expect(fleets).toHaveLength(1)
  expect(fleets[0]).toMatchObject({ place: 'e', docked: true, number: 1 })
  expect(fleets[0]!.ships).toEqual([
    { id: expect.stringMatching(/^ship-/), type: 'galley', hull: fixed(25), home: 'e' },
  ])
})

test('refusals: gold, goods, manpower, equipment, revolt, occupied, no shipyard, not yours', () => {
  const caravel: Command = { type: 'buildShip', province: 'e', ship: 'caravel' }
  const galley: Command = { type: 'buildShip', province: 'e', ship: 'galley' }
  expect(refusal(setStock(start(), 'north', 'gold', fixed(19)), caravel)).toBe(
    'ui.navy.refusal.gold',
  )
  expect(refusal(setStock(start(), 'north', 'goods', fixed(9)), caravel)).toBe(
    'ui.navy.refusal.goods',
  )
  const ported = withMilitaryPort(start(), 'e')
  const noCrew = {
    ...ported,
    countries: { ...ported.countries, north: { ...north(ported), manpowerPool: fixed(199) } },
  }
  expect(refusal(noCrew, galley)).toBe('ui.navy.refusal.manpower')
  expect(refusal(setStock(ported, 'north', 'equipment', fixed(4)), galley)).toBe(
    'ui.navy.refusal.equipment',
  )
  expect(refusal(setRevolt(start(), 'e'), caravel)).toBe('ui.navy.refusal.inRevolt')
  expect(refusal(withProvince(start(), 'e', { occupier: 'south' }), caravel)).toBe(
    'ui.navy.refusal.occupied',
  )
  expect(refusal(start(), { type: 'buildShip', province: 'b', ship: 'caravel' })).toBe(
    'ui.navy.refusal.noShipyard',
  )
  expect(
    refusal(withShipyard(start(), 'c'), { type: 'buildShip', province: 'c', ship: 'caravel' }),
  ).toBe('ui.navy.refusal.notYours')
})

test('cancelling the ship in work refunds the share of its days left', () => {
  let s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = days(s, 45)
  const received = north(s).month.goldIn
  s = apply(s, { type: 'cancelShip', order: s.navy.orders[0]!.id })
  expect(s.navy.orders).toHaveLength(0)
  // A refund is no income.
  expect(north(s).month.goldIn).toBe(received)
  expect(north(s).stock.gold).toBe(fixed(990))
  expect(north(s).stock.goods).toBe(fixed(995))
  expect(north(s).month.gold.shipbuilding).toBe(-fixed(10))
})

test('cancelling a queued ship refunds it in full', () => {
  let s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = days(s, 10)
  s = apply(s, { type: 'cancelShip', order: s.navy.orders[1]!.id })
  expect(north(s).stock.gold).toBe(fixed(980))
  expect(north(s).stock.goods).toBe(fixed(990))
  expect(refusal(s, { type: 'cancelShip', order: 'order-999' })).toBe('ui.navy.refusal.noOrder')
})

test("a shipyard's queue pauses while its province is in revolt", () => {
  let s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = days(setRevolt(s, 'e'), 10)
  expect(s.navy.orders[0]!.daysLeft).toBe(90)
  s = days(setRevolt(s, 'e', false), 10)
  expect(s.navy.orders[0]!.daysLeft).toBe(80)
})

test("a shipyard's queue is refunded when its province changes owner", () => {
  let s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = days(s, 30)
  s = days(withProvince(s, 'e', { owner: 'south' }), 1)
  expect(s.navy.orders).toHaveLength(0)
  expect(north(s).stock.gold).toBe(fixed(1000))
  expect(north(s).stock.goods).toBe(fixed(1000))
})

test("a finished ship's notice comes once per shipyard per month", () => {
  let s = withMilitaryPort(start(), 'e')
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'galley' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'galley' })
  s = { ...s, navy: { ...s.navy, orders: s.navy.orders.map((o) => ({ ...o, daysLeft: 1 })) } }
  s = days(s, 2)
  const notices = north(s).pending.filter(
    (p) => p.kind === 'notice' && 'notice' in p && p.notice === 'shipFinished',
  )
  expect(fleetsOf(s, 'north')[0]!.ships).toHaveLength(2)
  expect(notices).toHaveLength(1)
})

// The merchant fleet.

const harbour = withHarbour()

/** North selling food to east by sea, with its route's relationship at `relationship`. */
function seaRoute(relationship = 20): GameState {
  let s = newGame(harbour, 1, 'north')
  s = apply(s, { type: 'openRoute', partner: 'east', good: 'food', direction: 'sell' }, harbour)
  const routes = s.trade.routes.map((r) => ({ ...r, relationship: fixed(relationship) }))
  return { ...s, trade: { ...s.trade, routes } }
}
const withCargo = (s: GameState, country: string, caravel: number, carrack = 0): GameState => ({
  ...s,
  navy: {
    ...s.navy,
    merchant: { ...s.navy.merchant, [country]: { caravel, carrack, galleon: 0 } },
  },
})
const first = (s: GameState): Route => s.trade.routes[0]!

test('every country with a trading port starts with 4 cargo caravels', () => {
  const s = newGame(harbour, 1, 'north')
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
  expect(s.navy.merchant.east).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
  expect(s.navy.merchant.south).toBeUndefined()
  expect(cargoOf(withCargo(s, 'north', 3, 2), harbour, 'north')).toBe(7)
})

test('a sea route needs a cargo ship per 5 gold a month, rounded up', () => {
  // 15 gold a month a merchant × the relationship: 3 gold at 20, 15 at 100.
  expect(routeNeed(seaRoute(20), harbour, first(seaRoute(20)))).toBe(1)
  expect(routeNeed(seaRoute(100), harbour, first(seaRoute(100)))).toBe(3)
  expect(cargoNeed(seaRoute(100), harbour, 'north')).toBe(3)
})

test('Trade Contracts carry more without needing more cargo ships', () => {
  const s = seaRoute(100)
  const contracted = withResearchBonuses(s, 'north', { 'trade.capacity': percent(90) })
  expect(monthlyCapacity(contracted, harbour, first(s))).toBeGreaterThan(
    monthlyCapacity(s, harbour, first(s)),
  )
  expect(routeNeed(contracted, harbour, first(s))).toBe(routeNeed(s, harbour, first(s)))
})

test('a stopped or blocked sea route needs none, and neither does an overland one', () => {
  const s = seaRoute(100)
  const stopped = { ...s, trade: { ...s.trade, routes: [{ ...first(s), stopped: true }] } }
  expect(routeNeed(stopped, harbour, first(stopped))).toBe(0)
  const embargo = withTreaty(s, treaty('embargo', 'east', 'north', s.day))
  expect(routeNeed(embargo, harbour, first(embargo))).toBe(0)
  let land = newGame(rules, 1, 'north')
  land = apply(withBuildings0(land), {
    type: 'openRoute',
    partner: 'south',
    good: 'food',
    direction: 'sell',
  })
  expect(routeNeed(land, rules, first(land))).toBe(0)
})

test("every country's routes need cargo ships, the player's or not", () => {
  const s = seaRoute(100)
  expect(routeNeed({ ...s, player: 'east' }, harbour, first(s))).toBe(
    routeNeed(s, harbour, first(s)),
  )
  expect(routeNeed(s, harbour, first(s))).toBeGreaterThan(0)
})

test('the cargo share is cargo ÷ need, whole when it covers the need', () => {
  const s = seaRoute(100)
  expect(cargoShare(withCargo(s, 'north', 2), harbour, 'north')).toBe(ratio(2, 3))
  expect(cargoShare(withCargo(s, 'north', 3), harbour, 'north')).toBe(ONE)
  expect(cargoShare(withCargo(s, 'north', 0, 2), harbour, 'north')).toBe(ONE)
})

test('cargo ships cost upkeep on the Merchant fleet line', () => {
  const s = days(newGame(harbour, 1, 'north'), 30, harbour)
  // 4 caravels × 0.1 gold a month, a 30th a day.
  expect(north(s).month.gold.merchantFleet).toBe(-30 * roundDiv(fixed(0.4), 30))
})

// Refits, decommissioning, scrapping and home ports.

/** North with a shipyard and a military port at e, plenty of everything, and 4 cargo caravels. */
function port(r: GameRules = rules): GameState {
  return withCargo(withMilitaryPort(start(r), 'e'), 'north', 4, 1)
}
/** `port()` with a docked fleet at e of `ships`. */
function docked(ships: ('caravel' | 'carrack' | 'galley')[], s: GameState = port()): GameState {
  let x = s
  for (const ship of ships) x = dockWarship(x, rules, 'north', 'e', ship)
  return x
}
const fleet1 = (s: GameState) => fleetsOf(s, 'north')[0]!

test('a refit takes a cargo caravel, pays crew and equipment, and docks a warship in 30 days', () => {
  const s0 = port()
  const pool = north(s0).manpowerPool
  let s = apply(s0, { type: 'refitShip', province: 'e', ship: 'caravel' })
  expect(s.navy.merchant.north).toEqual({ caravel: 3, carrack: 1, galleon: 0 })
  expect(north(s).manpowerPool).toBe(pool - fixed(100))
  expect(north(s).month.manpower.crews).toBe(-fixed(100))
  expect(north(s).month.equipment.refits).toBe(-fixed(5))
  s = days(s, 29)
  expect(fleetsOf(s, 'north')).toHaveLength(0)
  s = days(s, 1)
  expect(fleet1(s).ships).toEqual([
    { id: expect.stringMatching(/^ship-/), type: 'caravel', hull: fixed(20), home: 'e' },
  ])
  expect(s.navy.refits).toHaveLength(0)
})

test('refit refusals: no cargo caravel or carrack, manpower, equipment, revolt, occupied, no port', () => {
  const caravel: Command = { type: 'refitShip', province: 'e', ship: 'caravel' }
  const carrack: Command = { type: 'refitShip', province: 'e', ship: 'carrack' }
  expect(refusal(withCargo(port(), 'north', 0, 1), caravel)).toBe('ui.navy.refusal.noCargoCaravel')
  expect(refusal(withCargo(port(), 'north', 4, 0), carrack)).toBe('ui.navy.refusal.noCargoCarrack')
  const s = port()
  const noCrew = {
    ...s,
    countries: { ...s.countries, north: { ...north(s), manpowerPool: fixed(99) } },
  }
  expect(refusal(noCrew, caravel)).toBe('ui.navy.refusal.manpower')
  expect(refusal(setStock(port(), 'north', 'equipment', fixed(4)), caravel)).toBe(
    'ui.navy.refusal.equipment',
  )
  expect(refusal(setRevolt(port(), 'e'), caravel)).toBe('ui.navy.refusal.inRevolt')
  expect(refusal(withProvince(port(), 'e', { occupier: 'south' }), caravel)).toBe(
    'ui.navy.refusal.occupied',
  )
  expect(refusal(withCargo(start(), 'north', 4), caravel)).toBe('ui.navy.refusal.noMilitaryPort')
})

test("the port's 25 counts refits and galleys on order", () => {
  let s = docked(Array.from({ length: 23 }, () => 'caravel' as const))
  s = apply(s, { type: 'refitShip', province: 'e', ship: 'caravel' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'galley' })
  expect(portWarships(s, 'e')).toBe(25)
  const full = applyCommand(s, rules, 'north', {
    type: 'refitShip',
    province: 'e',
    ship: 'caravel',
  })
  expect(full.ok ? null : full.refusal).toEqual({
    reason: 'ui.navy.refusal.portFull',
    params: { count: '25', capacity: '25' },
  })
  expect(refusal(s, { type: 'buildShip', province: 'e', ship: 'galley' })).toBe(
    'ui.navy.refusal.portFull',
  )
  // A cargo caravel isn't a warship: the yard still builds one.
  expect(refusal(s, { type: 'buildShip', province: 'e', ship: 'caravel' })).toBeNull()
})

test('decommissioning returns the ship to the merchant fleet and its crew to manpower, not its equipment', () => {
  const s0 = docked(['caravel', 'carrack'])
  const pool = north(s0).manpowerPool
  const carrack = fleet1(s0).ships[1]!
  const s = apply(s0, { type: 'decommissionShip', fleet: fleet1(s0).id, ship: carrack.id })
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 2, galleon: 0 })
  expect(north(s).manpowerPool).toBe(pool + fixed(250))
  expect(north(s).month.manpower.crews).toBe(fixed(250))
  expect(north(s).month.equipment.refits).toBe(0)
  expect(fleet1(s).ships.map((x) => x.type)).toEqual(['caravel'])
})

test('a galleon refitted, decommissioned or its refit cancelled stays a galleon', () => {
  const s0 = port()
  const withGalleon = {
    ...s0,
    navy: { ...s0.navy, merchant: { north: { caravel: 4, carrack: 1, galleon: 1 } } },
  }
  let s = apply(withGalleon, { type: 'refitShip', province: 'e', ship: 'galleon' })
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 1, galleon: 0 })
  expect(s.navy.refits.map((r) => r.type)).toEqual(['galleon'])
  // Its port lost before it is done: the cargo galleon comes back.
  const lost = { ...s, provinces: { ...s.provinces, e: { ...s.provinces.e!, owner: 'south' } } }
  expect(days(lost, 1).navy.merchant.north).toEqual({ caravel: 4, carrack: 1, galleon: 1 })
  s = days(s, 30)
  expect(fleet1(s).ships.map((x) => x.type)).toEqual(['galleon'])
  const galleon = fleet1(s).ships[0]!
  s = apply(s, { type: 'decommissionShip', fleet: fleet1(s).id, ship: galleon.id })
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 1, galleon: 1 })
})

test('a damaged ship decommissioned returns its crew in the share of its hull left', () => {
  const s0 = docked(['caravel'])
  const f = fleet1(s0)
  const hurt = withFleets(s0, { [f.id]: { ...f, ships: [{ ...f.ships[0]!, hull: fixed(10) }] } })
  const s = apply(hurt, { type: 'decommissionShip', fleet: f.id, ship: f.ships[0]!.id })
  expect(north(s).month.manpower.crews).toBe(fixed(50))
})

test('the last ship decommissioned removes its fleet', () => {
  const s0 = docked(['caravel'])
  const f = fleet1(s0)
  const s = apply(s0, { type: 'decommissionShip', fleet: f.id, ship: f.ships[0]!.id })
  expect(fleetsOf(s, 'north')).toHaveLength(0)
})

test('decommission needs a friendly port; a galley is scrapped instead', () => {
  const s0 = docked(['caravel', 'galley'])
  const f = fleet1(s0)
  const atSea = withFleets(s0, { [f.id]: { ...f, place: 'north_sea', docked: false } })
  expect(refusal(atSea, { type: 'decommissionShip', fleet: f.id, ship: f.ships[0]!.id })).toBe(
    'ui.navy.refusal.notInPort',
  )
  expect(refusal(s0, { type: 'decommissionShip', fleet: f.id, ship: f.ships[1]!.id })).toBe(
    'ui.navy.refusal.galleyNoCargo',
  )
  const pool = north(s0).manpowerPool
  const s = apply(s0, { type: 'scrapShip', fleet: f.id, ship: f.ships[1]!.id })
  expect(fleet1(s).ships.map((x) => x.type)).toEqual(['caravel'])
  expect(north(s).manpowerPool).toBe(pool + fixed(200))
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 1, galleon: 0 })
  expect(refusal(atSea, { type: 'scrapShip', fleet: f.id, ship: f.ships[1]!.id })).toBe(
    'ui.navy.refusal.notInPort',
  )
})

test("set home port moves the fleet's ships' home to the port it's docked in", () => {
  // Built at e, the fleet docks at f, east's port, then at c, south's.
  const r = withSouthPort()
  let s = withCargo(withMilitaryPort(withShipyard(newGame(r, 1, 'north'), 'e'), 'e'), 'north', 4)
  s = withShipyard(s, 'c')
  s = dockWarship(s, r, 'north', 'e', 'caravel')
  const f = fleet1(s)
  const atC = withFleets(s, { [f.id]: { ...f, place: 'c' } })
  const notOurs = applyCommand(atC, r, 'north', { type: 'setHomePort', fleet: f.id })
  expect(notOurs.ok ? null : notOurs.refusal.reason).toBe('ui.navy.refusal.notOwnPort')
  const ours = withProvince(atC, 'c', { owner: 'north' })
  const moved = applyCommand(ours, r, 'north', { type: 'setHomePort', fleet: f.id })
  expect(moved.ok && fleet1(moved.state).ships[0]!.home).toBe('c')
})

test('docking: own, allied and defensive-pact ports with a military port, never others', () => {
  const r = withSouthPort()
  const s = newGame(r, 1, 'north')
  expect(mayDock(withMilitaryPort(s, 'e'), r, 'north', 'e')).toBe(true)
  expect(mayDock(s, r, 'north', 'e')).toBe(false)
  expect(mayDock(s, r, 'north', 'c')).toBe(false)
  expect(mayDock(withTreaty(s, treaty('alliance', 'north', 'south', s.day)), r, 'north', 'c')).toBe(
    true,
  )
  expect(
    mayDock(withTreaty(s, treaty('defensivePact', 'south', 'north', s.day)), r, 'north', 'c'),
  ).toBe(true)
})

// Fleets at sea.

const south = withSouthPort()
/** North with a military port at e and a docked fleet there of `ships`, on the south-port map. */
function fleetGame(ships: ('caravel' | 'carrack' | 'galley')[]): GameState {
  let s = withMilitaryPort(newGame(south, 1, 'north'), 'e')
  s = setStock(setStock(s, 'north', 'gold', fixed(1000)), 'north', 'food', fixed(1000))
  s = setStock(s, 'north', 'equipment', fixed(1000))
  for (const ship of ships) s = dockWarship(s, south, 'north', 'e', ship)
  return s
}
const sapply = (s: GameState, c: Command) => apply(s, c, south)
const srefusal = (s: GameState, c: Command) => {
  const result = applyCommand(s, south, 'north', c)
  return result.ok ? null : result.refusal.reason
}
const sdays = (s: GameState, n: number) => days(s, n, south)
const moved = (s: GameState, fleet: Fleet, edit: Partial<Fleet>) =>
  withFleets(s, { [fleet.id]: { ...fleet, ...edit } })

test('a fleet sails a zone every 7 days and docks', () => {
  let s = fleetGame(['caravel'])
  s = sapply(s, { type: 'moveFleet', fleet: fleet1(s).id, to: 'south_sea' })
  s = sdays(s, 6)
  expect(fleet1(s)).toMatchObject({ place: 'e', docked: true })
  s = sdays(s, 1)
  expect(fleet1(s)).toMatchObject({ place: 'north_sea', docked: false })
  s = sdays(s, 7)
  expect(fleet1(s).place).toBe('north_deep')
  s = sdays(s, 7)
  expect(fleet1(s)).toMatchObject({ place: 'south_sea', docked: false, path: [] })
  s = sapply(s, { type: 'moveFleet', fleet: fleet1(s).id, to: 'e' })
  s = sdays(s, 21)
  expect(fleet1(s)).toMatchObject({ place: 'e', docked: true, path: [] })
})

test('move refusals say why', () => {
  const s = fleetGame(['galley'])
  const id = fleet1(s).id
  expect(srefusal(s, { type: 'moveFleet', fleet: id, to: 'south_sea' })).toBe(
    'ui.navy.refusal.deepSea',
  )
  expect(srefusal(s, { type: 'moveFleet', fleet: id, to: 'c' })).toBe('ui.navy.refusal.cantDock')
  expect(srefusal(s, { type: 'moveFleet', fleet: 'fleet-999', to: 'north_sea' })).toBe(
    'ui.navy.refusal.noFleet',
  )
  const back = moved(s, fleet1(s), { retreating: true })
  expect(srefusal(back, { type: 'moveFleet', fleet: id, to: 'north_sea' })).toBe(
    'ui.navy.refusal.retreating',
  )
})

test('stop clears the path', () => {
  let s = fleetGame(['caravel'])
  expect(srefusal(s, { type: 'stopFleet', fleet: fleet1(s).id })).toBe('ui.navy.refusal.notMoving')
  s = sapply(s, { type: 'moveFleet', fleet: fleet1(s).id, to: 'north_deep' })
  s = sdays(s, 8)
  s = sapply(s, { type: 'stopFleet', fleet: fleet1(s).id })
  expect(fleet1(s)).toMatchObject({ place: 'north_sea', path: [], progress: 0 })
})

test('split refuses a one-ship fleet and halves a bigger one', () => {
  const one = fleetGame(['caravel'])
  expect(srefusal(one, { type: 'splitFleet', fleet: fleet1(one).id })).toBe(
    'ui.navy.refusal.tooSmallToSplit',
  )
  let s = fleetGame(['caravel', 'caravel', 'galley', 'galley'])
  s = moved(s, fleet1(s), { morale: fleet1(s).morale / 2 })
  s = sapply(s, { type: 'splitFleet', fleet: fleet1(s).id })
  const [a, b] = fleetsOf(s, 'north')
  expect(a!.ships.map((x) => x.type)).toEqual(['caravel', 'galley'])
  expect(b!).toMatchObject({ number: 2, place: 'e', docked: true, admiral: null })
  expect(b!.ships.map((x) => x.type)).toEqual(['caravel', 'galley'])
  expect(a!.morale).toBe(maxFleetMorale(south, a!) / 2)
  expect(b!.morale).toBe(maxFleetMorale(south, b!) / 2)
})

test('a deep-water split sends the ships that cross deep water off from the galleys', () => {
  let s = fleetGame(['caravel', 'galley', 'carrack', 'galley'])
  s = sapply(s, { type: 'splitFleet', fleet: fleet1(s).id, deepWater: true })
  const [a, b] = fleetsOf(s, 'north')
  expect(a!.ships.map((x) => x.type)).toEqual(['galley', 'galley'])
  expect(b!.ships.map((x) => x.type)).toEqual(['caravel', 'carrack'])
  expect(b!).toMatchObject({ number: 2, place: 'e', docked: true, admiral: null })
  // A fleet all of one kind has nothing to split off.
  for (const ships of [
    ['caravel', 'carrack'],
    ['galley', 'galley'],
  ] as const) {
    const same = fleetGame([...ships])
    expect(srefusal(same, { type: 'splitFleet', fleet: fleet1(same).id, deepWater: true })).toBe(
      'ui.navy.refusal.allOneKind',
    )
  }
})

test('a split with a list takes exactly those ships, the admiral staying', () => {
  let s = fleetGame(['caravel', 'galley', 'carrack', 'galley'])
  s = moved(s, fleet1(s), { morale: fleet1(s).morale / 2, admiral: 'admiral-1' })
  const [x0, x1, x2, x3] = fleet1(s).ships.map((x) => x.id)
  s = sapply(s, { type: 'splitFleet', fleet: fleet1(s).id, ships: [x3!, x1!] })
  const [a, b] = fleetsOf(s, 'north')
  expect(a!.ships.map((x) => x.id)).toEqual([x0, x2])
  expect(a!.admiral).toBe('admiral-1')
  // In the fleet's order, whatever order they were ticked in.
  expect(b!.ships.map((x) => x.id)).toEqual([x1, x3])
  expect(b!).toMatchObject({ number: 2, place: 'e', admiral: null, path: [] })
  expect(a!.morale).toBe(maxFleetMorale(south, a!) / 2)
  expect(b!.morale).toBe(maxFleetMorale(south, b!) / 2)
})

test('a split list is refused when empty, whole, naming a stranger, or with deepWater', () => {
  const s = fleetGame(['caravel', 'galley', 'carrack'])
  const id = fleet1(s).id
  const ids = fleet1(s).ships.map((x) => x.id)
  const cases: [Command, string][] = [
    [{ type: 'splitFleet', fleet: id, ships: [] }, 'ui.navy.refusal.splitNone'],
    [{ type: 'splitFleet', fleet: id, ships: ids }, 'ui.navy.refusal.splitAll'],
    [{ type: 'splitFleet', fleet: id, ships: [ids[0]!, 'ship-999'] }, 'ui.navy.refusal.notInFleet'],
    [
      { type: 'splitFleet', fleet: id, ships: [ids[0]!], deepWater: true },
      'ui.navy.refusal.notInFleet',
    ],
  ]
  for (const [command, reason] of cases) expect(srefusal(s, command)).toBe(reason)
})

test('merging keeps one admiral and unassigns the other', () => {
  let s = fleetGame(['caravel'])
  s = dockWarship(s, south, 'north', 'e', 'carrack')
  const [a] = fleetsOf(s, 'north')
  const lone = { ...a!, id: 'fleet-x', number: 2, ships: [a!.ships[1]!], admiral: 'admiral-2' }
  s = withFleets(s, {
    [a!.id]: { ...a!, ships: [a!.ships[0]!], admiral: 'admiral-1' },
    'fleet-x': lone,
  })
  s = sapply(s, { type: 'mergeFleets', fleet: a!.id })
  expect(fleetsOf(s, 'north')).toHaveLength(1)
  expect(fleet1(s).admiral).toBe('admiral-1')
  expect(fleet1(s).ships.map((x) => x.type)).toEqual(['caravel', 'carrack'])
  expect(srefusal(s, { type: 'mergeFleets', fleet: fleet1(s).id })).toBe(
    'ui.navy.refusal.nothingToMerge',
  )
})

test('days away count at sea and restock to 0 when docked', () => {
  let s = fleetGame(['caravel'])
  s = moved(s, fleet1(s), { place: 'north_deep', docked: false })
  s = sdays(s, 5)
  expect(fleet1(s).daysAway).toBe(5)
  s = moved(s, fleet1(s), { place: 'e', docked: true })
  s = sdays(s, 1)
  expect(fleet1(s).daysAway).toBe(0)
})

test('a zone touching a friendly port counts no days', () => {
  let s = fleetGame(['caravel'])
  s = moved(s, fleet1(s), { place: 'north_sea', docked: false, daysAway: 4 })
  s = sdays(s, 10)
  expect(fleet1(s).daysAway).toBe(4)
})

test('past 60 days attack and defense halve', () => {
  const f = fleet1(fleetGame(['caravel']))
  expect(rangeFactor(south, { ...f, daysAway: 60 })).toBe(ONE)
  expect(rangeFactor(south, { ...f, daysAway: 61 })).toBe(ONE / 2)
})

test('a docked ship repairs a 30th of 10% of its hull a day for that share of its gold, and its crew', () => {
  let s = fleetGame(['caravel'])
  const f = fleet1(s)
  s = moved(s, f, { ships: [{ ...f.ships[0]!, hull: fixed(10) }] })
  const pool = north(s).manpowerPool
  s = sdays(s, 30)
  const perDay = roundDiv(mul(fixed(20), percent(10)), 30)
  expect(fleet1(s).ships[0]!.hull).toBe(fixed(10) + 30 * perDay)
  expect(north(s).month.gold.repairs).toBe(-30 * mul(fixed(20), ratio(perDay, fixed(20))))
  expect(north(s).month.manpower.crews).toBe(-30 * mul(fixed(100), ratio(perDay, fixed(20))))
  expect(north(s).manpowerPool).toBeLessThan(pool)
})

test('repair pays a fifth of the hull it mends in equipment', () => {
  let s = setStock(fleetGame(['caravel']), 'north', 'equipment', fixed(10))
  const f = fleet1(s)
  s = moved(s, f, { ships: [{ ...f.ships[0]!, hull: fixed(10) }] })
  const perDay = roundDiv(2 * ONE, 30)
  const after = repairDay(s, south)
  expect(fleet1(after).ships[0]!.hull).toBe(fixed(10) + perDay)
  expect(north(after).month.equipment.repairs).toBe(-roundDiv(perDay, 5))
  expect(north(after).stock.equipment).toBe(fixed(10) - roundDiv(perDay, 5))
  expect(north(after).month.gold.repairs).toBe(-mul(fixed(20), ratio(perDay, fixed(20))))
  expect(north(after).month.manpower.crews).toBe(-mul(fixed(100), ratio(perDay, fixed(20))))
})

test('without the equipment a ship is not repaired that day', () => {
  let s = fleetGame(['caravel', 'caravel'])
  const f = fleet1(s)
  s = moved(s, f, { ships: f.ships.map((ship) => ({ ...ship, hull: fixed(10) })) })
  const none = setStock(s, 'north', 'equipment', 0)
  const unrepaired = repairDay(none, south)
  expect(fleet1(unrepaired).ships.map((x) => x.hull)).toEqual([fixed(10), fixed(10)])
  expect(north(unrepaired).stock.gold).toBe(north(none).stock.gold)
  expect(north(unrepaired).manpowerPool).toBe(north(none).manpowerPool)
  const perDay = roundDiv(2 * ONE, 30)
  const one = repairDay(setStock(s, 'north', 'equipment', roundDiv(perDay, 5)), south)
  expect(fleet1(one).ships.map((x) => x.hull)).toEqual([fixed(10) + perDay, fixed(10)])
  expect(north(one).stock.equipment).toBe(0)
})

test('morale recovers 10% a day in port and 5% at sea', () => {
  const s = fleetGame(['caravel'])
  const f = fleet1(s)
  const max = maxFleetMorale(south, f)
  const inPort = sdays(moved(s, f, { morale: 0 }), 1)
  expect(fleet1(inPort).morale).toBe(mul(max, percent(10)))
  const atSea = sdays(moved(s, f, { morale: 0, place: 'north_deep', docked: false }), 1)
  expect(fleet1(atSea).morale).toBe(mul(max, percent(5)))
  expect(fleet1(sdays(moved(s, f, { morale: max }), 1)).morale).toBe(max)
})

test('warships pay upkeep on the Navy lines', () => {
  // The whole day: the food is eaten in the economy's day, the gold paid in the navy's.
  let s = fleetGame(['carrack'])
  expect(sailorFood(s, south, 'north')).toBe(roundDiv(fixed(0.5), 30))
  for (let i = 0; i < 30; i++) s = advanceDay(s, south)
  expect(north(s).month.gold.navy).toBe(-30 * roundDiv(fixed(1.5), 30))
  expect(north(s).month.food.navy).toBe(-30 * roundDiv(fixed(0.5), 30))
})

test('a fleet docked where it may no longer dock sails home', () => {
  let s = fleetGame(['caravel'])
  s = withTreaty(s, treaty('alliance', 'north', 'south', s.day))
  s = moved(s, fleet1(s), { place: 'c', docked: true })
  // The alliance ends.
  s = { ...s, diplomacy: { ...s.diplomacy, treaties: [] } }
  s = sdays(s, 1)
  expect(fleet1(s).path).toEqual(['south_sea', 'north_deep', 'north_sea', 'e'])
})

test('a fleet docked in a lost port sails out to its station zone when no home port is left', () => {
  let s = fleetGame(['caravel'])
  s = withProvince(s, 'e', { owner: 'south' })
  s = sdays(s, 1)
  expect(fleet1(s)).toMatchObject({ place: 'north_sea', docked: false, path: [] })
})

// Home port targets and replacements.

/** North with a shipyard and military port at e, plenty of everything, and a target set there. */
function targeted(ship: 'caravel' | 'carrack' | 'galley', count: number, s0 = port()): GameState {
  return apply(s0, { type: 'setShipTarget', port: 'e', ship, count })
}
const replacements = (s: GameState) => s.navy.orders.filter((o) => o.replacement)

test('a port below its target orders a replacement at its shipyard', () => {
  const s0 = targeted('galley', 1)
  expect(s0.navy.targets.e).toEqual({ caravel: 0, carrack: 0, galley: 1, galleon: 0 })
  const pool = north(s0).manpowerPool
  const s = days(s0, 1)
  expect(replacements(s)).toHaveLength(1)
  expect(replacements(s)[0]).toMatchObject({ province: 'e', type: 'galley', daysLeft: 60 })
  expect(north(s).month.gold.shipbuilding).toBe(-fixed(15))
  expect(north(s).manpowerPool).toBe(pool - fixed(200))
  expect(s.navy.waiting.e).toBeNull()
})

test('a replacement caravel is paid in full at the order and docks as a warship', () => {
  let s = days(targeted('caravel', 1), 1)
  expect(north(s).month.gold.shipbuilding).toBe(-fixed(20))
  expect(north(s).month.goods.shipbuilding).toBe(-fixed(10))
  expect(north(s).month.manpower.crews).toBe(-fixed(100))
  expect(north(s).month.equipment.shipbuilding).toBe(-fixed(5))
  s = days(s, 90)
  expect(fleet1(s).ships.map((x) => [x.type, x.home])).toEqual([['caravel', 'e']])
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 1, galleon: 0 })
  // At its target now: no more orders.
  expect(replacements(days(s, 5))).toHaveLength(0)
})

test('a galleon needs the Galleons research to be built or targeted', () => {
  const needs = { reason: 'ui.navy.refusal.needsResearch', params: { project: 'galleons' } }
  const ported = port()
  const build: Command = { type: 'buildShip', province: 'e', ship: 'galleon' }
  const target = (count: number): Command => ({
    type: 'setShipTarget',
    port: 'e',
    ship: 'galleon',
    count,
  })
  expect(buildProblem(ported, rules, 'north', 'e', 'galleon')).toEqual(needs)
  expect(commandRefusal(ported, rules, 'north', target(1))).toEqual(needs)
  expect(commandRefusal(ported, rules, 'north', target(0))).toBeNull()
  const researched = withResearchBonuses(ported, 'north', {}, ['ship.galleon'])
  expect(buildProblem(researched, rules, 'north', 'e', 'galleon')).toBeNull()
  expect(commandRefusal(researched, rules, 'north', build)).toBeNull()
  expect(commandRefusal(researched, rules, 'north', target(1))).toBeNull()
})

test('replacements of a locked ship wait for research', () => {
  // A galleon target its owner can't build (a port taken from a country that could).
  const s0 = port()
  const targets = { e: { caravel: 0, carrack: 0, galley: 0, galleon: 1 } }
  const locked = { ...s0, navy: { ...s0.navy, targets } }
  const s = days(locked, 1)
  expect(replacements(s)).toHaveLength(0)
  expect(north(s).month.gold.shipbuilding).toBe(0)
  expect(s.navy.waiting.e).toBe('ui.navy.waiting.needsResearch')
  const researched = withResearchBonuses(locked, 'north', {}, ['ship.galleon'])
  expect(replacements(days(researched, 1)).map((o) => o.type)).toEqual(['galleon'])
})

test('a locked target taken over can be stepped down, never up', () => {
  const s0 = port()
  const targets = { e: { caravel: 0, carrack: 0, galley: 0, galleon: 3 } }
  const locked = { ...s0, navy: { ...s0.navy, targets } }
  const target = (count: number): Command => ({
    type: 'setShipTarget',
    port: 'e',
    ship: 'galleon',
    count,
  })
  expect(commandRefusal(locked, rules, 'north', target(2))).toBeNull()
  expect(commandRefusal(locked, rules, 'north', target(3))).toBeNull()
  expect(commandRefusal(locked, rules, 'north', target(4))).toEqual({
    reason: 'ui.navy.refusal.needsResearch',
    params: { project: 'galleons' },
  })
})

test('no shipyard here: the port waits with its reason', () => {
  let s = withCargo(withMilitaryPort(newGame(rules, 1, 'north'), 'e'), 'north', 4)
  s = setStock(s, 'north', 'gold', fixed(1000))
  s = days(targeted('galley', 1, s), 1)
  expect(replacements(s)).toHaveLength(0)
  expect(s.navy.waiting.e).toBe('ui.navy.waiting.noShipyard')
})

test('not enough gold: it waits for gold', () => {
  const s = days(targeted('galley', 1, setStock(port(), 'north', 'gold', fixed(5))), 1)
  expect(replacements(s)).toHaveLength(0)
  expect(s.navy.waiting.e).toBe('ui.navy.waiting.gold')
})

test("replacements queue behind the player's own orders", () => {
  let s = apply(port(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = days(targeted('galley', 2, s), 1)
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'carrack' })
  expect(s.navy.orders.map((o) => [o.type, o.replacement])).toEqual([
    ['caravel', false],
    ['carrack', false],
    ['galley', true],
  ])
})

test('one replacement at a time per type', () => {
  const s = days(targeted('galley', 3), 3)
  expect(replacements(s)).toHaveLength(1)
})

test('a target is set only on the player own military port, within its room', () => {
  expect(refusal(port(), { type: 'setShipTarget', port: 'b', ship: 'galley', count: 1 })).toBe(
    'ui.navy.refusal.notOwnPort',
  )
  expect(refusal(port(), { type: 'setShipTarget', port: 'e', ship: 'galley', count: 26 })).toBe(
    'ui.navy.refusal.badTarget',
  )
  expect(refusal(port(), { type: 'setShipTarget', port: 'e', ship: 'galley', count: -1 })).toBe(
    'ui.navy.refusal.badTarget',
  )
})

// Standing fleets.

/** The south-port map where south starts with a standing fleet of 2 caravels at c, played as north. */
const standing = withSouthPort((r) => {
  r.start.fleets = [
    { country: 'south', port: 'c', ships: { caravel: 2, carrack: 0, galley: 0, galleon: 0 } },
  ]
})
const southFleet = (s: GameState) => fleetsOf(s, 'south')[0]!
const stdays = (s: GameState, n: number) => days(s, n, standing)

test('a standing fleet holds its station and never moves', () => {
  let s = newGame(standing, 1, 'north')
  expect(southFleet(s)).toMatchObject({
    place: 'south_sea',
    station: 'south_sea',
    docked: false,
    path: [],
    daysAway: 0,
  })
  expect(southFleet(s).ships.map((x) => [x.type, x.hull, x.home])).toEqual([
    ['caravel', shipOf(standing, 'caravel').hull, 'c'],
    ['caravel', shipOf(standing, 'caravel').hull, 'c'],
  ])
  expect(southFleet(s).morale).toBe(maxFleetMorale(standing, southFleet(s)))
  s = stdays(s, 60)
  expect(southFleet(s)).toMatchObject({ place: 'south_sea', docked: false, path: [] })
})

test("the player's standing fleet has no station", () => {
  const s = newGame(standing, 1, 'south')
  expect(southFleet(s)).toMatchObject({ place: 'south_sea', station: null })
})

test('a beaten standing fleet sails back to its station once repaired and at full morale', () => {
  let s = setStock(newGame(standing, 1, 'north'), 'south', 'gold', fixed(1000))
  s = setStock(s, 'south', 'equipment', fixed(1000))
  const beaten = southFleet(s)
  s = moved(s, beaten, {
    place: 'c',
    docked: true,
    morale: 0,
    ships: beaten.ships.map((x) => ({ ...x, hull: x.hull / 2 })),
  })
  s = stdays(s, 120)
  expect(southFleet(s)).toMatchObject({ place: 'c', docked: true, path: [] })
  s = stdays(s, 50)
  expect(southFleet(s).ships.every((x) => x.hull === shipOf(standing, 'caravel').hull)).toBe(true)
  expect(southFleet(s)).toMatchObject({ place: 'south_sea', docked: false, path: [] })
})

test("an AI country's port orders replacements below its target", () => {
  let s = setStock(newGame(standing, 1, 'north'), 'south', 'gold', fixed(1000))
  s = setStock(s, 'south', 'goods', fixed(1000))
  s = setStock(s, 'south', 'equipment', fixed(1000))
  const set = applyCommand(s, standing, 'south', {
    type: 'setShipTarget',
    port: 'c',
    ship: 'carrack',
    count: 1,
  })
  if (!set.ok) throw new Error(set.refusal.reason)
  s = stdays(set.state, 1)
  expect(replacements(s)).toEqual([
    expect.objectContaining({ country: 'south', province: 'c', type: 'carrack' }),
  ])
  expect(s.countries.south!.month.gold.shipbuilding).toBe(-fixed(60))
})

test('with the AI on, an AI fleet off its station stays where it is', () => {
  let s = setStock(newGame(standing, 1, 'north', { ai: true }), 'south', 'gold', fixed(1000))
  s = moved(s, southFleet(s), { place: 'c', docked: true })
  s = stdays(s, 5)
  expect(southFleet(s)).toMatchObject({ place: 'c', docked: true, path: [] })
})

test("a port counts only its owner's warships: a conquered port's old fleet calls it home no more", () => {
  const rules = testRules()
  const s = withMilitaryPort(newGame(rules, 1, 'north'), 'e')
  // South's two caravels still call e home, from before north held it.
  const foreign = addFleet(s, rules, 'fleet-9', 'south', 'north_sea', ['caravel', 'caravel'], 'e')
  const own = addFleet(foreign, rules, 'fleet-8', 'north', 'e', ['caravel'], 'e')
  expect(portWarships(own, 'e')).toBe(1)
  expect(portWarships(own, 'e', 'caravel')).toBe(1)
  expect(portWarships(own, 'e', 'galley')).toBe(0)
})

test('a short store is shared by people, soldiers and sailors, and never goes below 0', () => {
  let s = fleetGame(Array(20).fill('carrack'))
  s = addArmy(
    setStock(s, 'north', 'food', 0),
    south,
    'army-1',
    'north',
    'a',
    Array(400).fill('levy'),
  )
  const people = foodDemand(s, south, 'north')
  const soldiers = soldierFood(s, south, 'north')
  const sailors = sailorFood(s, south, 'north')
  expect(sailors).toBe(roundDiv(fixed(10), 30))
  const after = north(advanceDay(s, south))
  const { month } = after
  expect(after.stock.food).toBe(0)
  expect(month.foodUnmet).toBeGreaterThan(0)
  expect(month.food.eaten + month.food.armies + month.food.navy).toBe(
    -(people + soldiers + sailors - month.foodUnmet),
  )
  expect(month.food.navy).toBe(
    -(sailors - mul(month.foodUnmet, ratio(sailors, people + soldiers + sailors))),
  )
})

test('Shipwright Guilds shorten a new order, and a cancelled one refunds by its own days', () => {
  const fast = withResearchBonuses(start(), 'north', { 'shipyard.speed': percent(10) })
  const s = apply(fast, { type: 'buildShip', province: 'e', ship: 'caravel' })
  expect(s.navy.orders[0]).toMatchObject({ daysLeft: 82, days: 82 })
  // Half its days worked: half its 20 gold back.
  const half: GameState = {
    ...s,
    navy: { ...s.navy, orders: s.navy.orders.map((o) => ({ ...o, daysLeft: 41 })) },
  }
  const cancelled = apply(half, { type: 'cancelShip', order: s.navy.orders[0]!.id })
  expect(north(cancelled).stock.gold).toBe(fixed(990))
})

test("Naval Docks raise the port's capacity", () => {
  const s = withResearchBonuses(port(), 'north', { 'militaryPort.capacity': fixed(5) })
  expect(portCapacity(s, rules, 'north', 'e')).toBe(30)
  expect(portCapacity(s, rules, 'south', 'e')).toBe(25)
  // The warship target may go to 30 now, and no further.
  const target = (count: number): Command => ({
    type: 'setShipTarget',
    port: 'e',
    ship: 'galley',
    count,
  })
  expect(refusal(s, target(30))).toBeNull()
  expect(refusal(s, target(31))).toBe('ui.navy.refusal.badTarget')
  expect(refusal(port(), target(26))).toBe('ui.navy.refusal.badTarget')
})

test('Gunpowder makes warships and refits dearer', () => {
  const s = withResearchBonuses(port(), 'north', {
    'warship.upkeep': percent(25),
    'refit.equipment': percent(50),
  })
  expect(warshipGold(s, rules, 'north', 'caravel')).toBe(fixed(0.625))
  expect(warshipGold(s, rules, 'south', 'caravel')).toBe(fixed(0.5))
  expect(refitCost(s, rules, 'north', 'caravel').equipment).toBe(fixed(7.5))
  expect(refitCost(port(), rules, 'north', 'caravel').equipment).toBe(fixed(5))
  const refitted = apply(s, { type: 'refitShip', province: 'e', ship: 'caravel' })
  expect(north(refitted).month.equipment.refits).toBe(-fixed(7.5))
  // The month's Navy line: a carrack's 1.5 gold × 1.25.
  let fleet = withResearchBonuses(fleetGame(['carrack']), 'north', {
    'warship.upkeep': percent(25),
  })
  for (let i = 0; i < 30; i++) fleet = advanceDay(fleet, south)
  expect(north(fleet).month.gold.navy).toBe(-30 * roundDiv(fixed(1.875), 30))
})

// Island Nation: the heritage's ship cost and days.

const island = withHeritage(rules, 'north', [
  { stat: 'ship.cost', amount: percent(-10), regions: null },
  { stat: 'ship.days', amount: percent(-10), regions: null },
])

test('Island Nation: a ship costs 10% less gold and goods and takes 10% fewer days', () => {
  const s = apply(start(island), { type: 'buildShip', province: 'e', ship: 'caravel' }, island)
  expect(north(s).month.gold.shipbuilding).toBe(-fixed(18))
  expect(north(s).month.goods.shipbuilding).toBe(-fixed(9))
  expect(s.navy.orders[0]).toMatchObject({ daysLeft: 81, days: 81 })
  const refit = apply(port(island), { type: 'refitShip', province: 'e', ship: 'caravel' }, island)
  expect(refit.navy.refits[0]!.daysLeft).toBe(27)
  const plain = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  expect(north(plain).month.gold.shipbuilding).toBe(-fixed(20))
  expect(north(plain).month.goods.shipbuilding).toBe(-fixed(10))
  expect(plain.navy.orders[0]).toMatchObject({ daysLeft: 90, days: 90 })
  expect(
    apply(port(), { type: 'refitShip', province: 'e', ship: 'caravel' }).navy.refits[0]!.daysLeft,
  ).toBe(30)
})

test('Island Nation: replacements pay the cut price and a cancelled order refunds what was paid', () => {
  const s0 = apply(
    port(island),
    { type: 'setShipTarget', port: 'e', ship: 'caravel', count: 1 },
    island,
  )
  const s = days(s0, 1, island)
  const order = replacements(s)[0]!
  expect(order.paid.gold).toBe(fixed(18))
  expect(order.days).toBe(81)
  const queued = apply(
    apply(start(island), { type: 'buildShip', province: 'e', ship: 'caravel' }, island),
    { type: 'buildShip', province: 'e', ship: 'caravel' },
    island,
  )
  const gold = north(queued).stock.gold
  const cancelled = apply(queued, { type: 'cancelShip', order: queued.navy.orders[1]!.id }, island)
  expect(north(cancelled).stock.gold - gold).toBe(fixed(18))
})

test('a half-staffed military port holds 13 warships', () => {
  const r = withJobs({ military_port: { middle: 1000 } })
  const s = withStaffed(start(r), 'e', ['shipyard', 'military_port'], [{}, { middle: 500 }])
  // 25 x 1/2, rounded up.
  expect(portCapacity(s, r, 'north', 'e')).toBe(13)
})

test('a port with 98% of its staff holds its full 25 warships', () => {
  const r = withJobs({ military_port: { middle: 1000 } })
  const s = withStaffed(start(r), 'e', ['shipyard', 'military_port'], [{}, { middle: 980 }])
  expect(portCapacity(s, r, 'north', 'e')).toBe(25)
})

test("an unstaffed shipyard can't build; one with a single worker can", () => {
  const r = withJobs({ shipyard: { lowWage: 1000 } })
  const empty = withStaffed(start(r), 'e', ['shipyard'], [])
  expect(hasBuilding(empty, r, 'e', 'shipyard')).toBe(false)
  const one = withStaffed(start(r), 'e', ['shipyard'], [{ lowWage: 1 }])
  expect(hasBuilding(one, r, 'e', 'shipyard')).toBe(true)
})

const demolishAt = (s: GameState, building: string): Command => ({
  type: 'demolish',
  province: 'e',
  index: s.provinces.e!.buildings.indexOf(building),
  building,
})

test("demolishing a shipyard cancels its province's ship orders with a full refund", () => {
  let s = apply(start(), { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'caravel' })
  s = days(s, 30)
  s = apply(s, demolishAt(s, 'shipyard'))
  expect(s.navy.orders).toHaveLength(0)
  expect(north(s).stock.gold).toBe(fixed(1000))
  expect(north(s).stock.goods).toBe(fixed(1000))
  // No ship comes of it.
  s = days(s, 200)
  expect(fleetsOf(s, 'north')).toEqual([])
})

test('demolishing a military port cancels its refits: crew, equipment and the cargo ship come back', () => {
  const s0 = port()
  const pool = north(s0).manpowerPool
  let s = apply(s0, { type: 'refitShip', province: 'e', ship: 'caravel' })
  s = apply(s, demolishAt(s, 'military_port'))
  expect(s.navy.refits).toHaveLength(0)
  expect(s.navy.merchant.north).toEqual(s0.navy.merchant.north)
  expect(north(s).manpowerPool).toBe(pool)
  expect(north(s).stock.equipment).toBe(north(s0).stock.equipment)
  s = days(s, 40)
  expect(fleetsOf(s, 'north')).toEqual([])
})

test('demolishing a military port ends its ship targets and cancels its replacements, refunded', () => {
  let s = apply(port(), { type: 'setShipTarget', port: 'e', ship: 'caravel', count: 2 })
  s = days(s, 1)
  const ordered = s.navy.orders.filter((o) => o.replacement)
  expect(ordered).not.toHaveLength(0)
  const paid = ordered.reduce((sum, o) => sum + o.paid.gold, 0)
  const gold = north(s).stock.gold
  s = apply(s, demolishAt(s, 'military_port'))
  expect(s.navy.targets.e).toBeUndefined()
  expect(s.navy.waiting.e).toBeUndefined()
  expect(s.navy.orders).toHaveLength(0)
  expect(north(s).stock.gold).toBe(gold + paid)
  // Nothing more is ordered, the shipyard standing.
  s = days(s, 30)
  expect(s.navy.orders).toHaveLength(0)
})

test('demolishing a military port cancels its warship orders, refunded, and keeps its cargo ships', () => {
  let s = apply(port(), { type: 'buildShip', province: 'e', ship: 'galley' })
  s = apply(s, { type: 'buildShip', province: 'e', ship: 'caravel' })
  const galley = s.navy.orders.find((o) => o.type === 'galley')!
  const gold = north(s).stock.gold
  s = apply(s, demolishAt(s, 'military_port'))
  expect(s.navy.orders.map((o) => o.type)).toEqual(['caravel'])
  expect(north(s).stock.gold).toBe(gold + galley.paid.gold)
  // The cargo caravel is still built; no warship docks.
  s = days(s, 200)
  expect(fleetsOf(s, 'north')).toEqual([])
  expect(s.navy.orders).toHaveLength(0)
})

test('a middleman route needs cargo ships for each end that goes by sea', () => {
  const need = (r: GameRules, ends: readonly [string, string, string]) => {
    const s = withMiddleman(middlemanWorld(r, 'north'), ends)
    return [routeNeed(s, r, first(s)), movingSeaRoutes(s, r, ends[0]).length]
  }
  // 30 gold a month for its pair, at 5 a ship.
  expect(need(middlemanRules(), ['south', 'north', 'east'])).toEqual([0, 0])
  expect(need(seaMiddlemanRules(), ['north', 'south', 'east'])).toEqual([6, 1])
  expect(need(twoSeaMiddlemanRules(), ['north', 'south', 'east'])).toEqual([12, 1])
})
