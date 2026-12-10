import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { cargoNeed, cargoOf, cargoShare, fleetsOf, routeNeed } from './navy'
import { ONE, ratio, roundDiv } from './fixed'
import { treaty, withHarbour, withTreaty } from './test-rules'
import type { Route } from './trade'
import { navyDay } from './navy-day'
import {
  setRevolt,
  setStock,
  testRules,
  withMilitaryPort,
  withProvince,
  withShipyard,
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
  s = apply(s, { type: 'cancelShip', order: s.navy.orders[0]!.id })
  expect(s.navy.orders).toHaveLength(0)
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
  navy: { ...s.navy, merchant: { ...s.navy.merchant, [country]: { caravel, carrack } } },
})
const first = (s: GameState): Route => s.trade.routes[0]!

test('every country with a trading port starts with 4 cargo caravels', () => {
  const s = newGame(harbour, 1, 'north')
  expect(s.navy.merchant.north).toEqual({ caravel: 4, carrack: 0 })
  expect(s.navy.merchant.east).toEqual({ caravel: 4, carrack: 0 })
  expect(s.navy.merchant.south).toBeUndefined()
  expect(cargoOf(withCargo(s, 'north', 3, 2), harbour, 'north')).toBe(7)
})

test('a sea route needs a cargo ship per 5 gold a month, rounded up', () => {
  // 15 gold a month a merchant × the relationship: 3 gold at 20, 15 at 100.
  expect(routeNeed(seaRoute(20), harbour, first(seaRoute(20)))).toBe(1)
  expect(routeNeed(seaRoute(100), harbour, first(seaRoute(100)))).toBe(3)
  expect(cargoNeed(seaRoute(100), harbour, 'north')).toBe(3)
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

test("other countries' routes need none", () => {
  const s = { ...seaRoute(100), player: 'east' }
  expect(routeNeed(s, harbour, first(s))).toBe(0)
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
