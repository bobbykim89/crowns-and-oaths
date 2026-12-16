import { expect, test } from 'vitest'
import { aiDay } from './ai'
import { foodRouteMove, routeMove, routeValue } from './ai-trade'
import { fromDayNumber } from './calendar'
import { foodDemand } from './economy-state'
import { fixed, mul, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { provinceOutput } from './province-output'
import {
  setStock,
  testRules,
  withBuildings,
  withEast,
  withHarbour,
  withProvince,
} from './test-rules'

const rules = testRules()
const east = withEast()

/** South with a merchant guild (two merchants) and gold to open routes, under `r`. */
function trader(r: GameRules): GameState {
  let s = newGame(r, 1, 'north', { ai: true })
  s = withBuildings(s, 'c', [...s.provinces.c!.buildings, 'merchant_guild'])
  return setStock(s, 'south', 'gold', fixed(1000))
}

/** `trader` under `withEast`, east holding d (south's neighbour) with food to spare. */
function withEastLand(): GameState {
  const s = withProvince(trader(east), 'd', { owner: 'east' })
  return setStock(s, 'east', 'food', fixed(1_000_000))
}

const sell = (partner: string, good: 'food' | 'goods' | 'luxuries') =>
  ({ type: 'openRoute', partner, good, direction: 'sell' }) as const

test("a domestic route is worth 5% of its province's tax a month", () => {
  const s = trader(rules)
  const tax = provinceOutput(s, rules, 'c').tax
  expect(routeValue(s, rules, 'south', { type: 'openDomesticRoute', province: 'c' })).toBe(
    30 * mul(tax, percent(5)),
  )
})

test("selling a spare good is worth the new route's capacity or the spare, whichever is less, plus the tariff", () => {
  const s = setStock(withEastLand(), 'east', 'food', 0)
  const reserve = foodDemand(s, east, 'south') * east.trade.food.spareAboveDays
  // 100 food spare is worth 5 gold, above the capacity of 3; 20 spare is worth 1.
  const plenty = setStock(s, 'south', 'food', reserve + fixed(100))
  expect(routeValue(plenty, east, 'south', sell('east', 'food'))).toBe(fixed(3.3))
  const little = setStock(s, 'south', 'food', reserve + fixed(20))
  expect(routeValue(little, east, 'south', sell('east', 'food'))).toBe(fixed(1.1))
})

test('goods, minerals, equipment and coal are never sold: a partner would have to buy them unasked', () => {
  const s = setStock(withEastLand(), 'south', 'goods', fixed(100))
  expect(routeValue(s, east, 'south', sell('east', 'goods'))).toBe(0)
})

test('food and luxuries sell only to a partner that wants them', () => {
  const s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  expect(routeValue(s, east, 'south', sell('east', 'food'))).toBe(0)
  expect(routeValue(s, east, 'south', sell('east', 'luxuries'))).toBe(0)
  const hungry = setStock(s, 'east', 'food', 0)
  expect(routeValue(hungry, east, 'south', sell('east', 'food'))).toBeGreaterThan(0)
})

test("a sea route's value is cut to the owner's cargo share", () => {
  const harbour = withHarbour()
  let s = newGame(harbour, 1, 'south', { ai: true })
  s = setStock(setStock(s, 'north', 'food', fixed(1_000_000)), 'east', 'food', 0)
  s = { ...s, navy: { ...s.navy, merchant: {} } }
  const route = sell('east', 'food')
  expect(routeValue(s, harbour, 'north', route)).toBe(0)
  const shipped = { ...s, navy: { ...s.navy, merchant: { north: { caravel: 3, carrack: 0 } } } }
  expect(routeValue(shipped, harbour, 'north', route)).toBe(fixed(3.3))
})

test('an AI with a free merchant opens the route worth most, never with a rival', () => {
  expect(routeMove(trader(rules), rules, 'south')).toEqual({
    type: 'openDomesticRoute',
    province: 'c',
  })
  let s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  s = setStock(s, 'east', 'food', 0)
  expect(routeMove(s, east, 'south')).toEqual(sell('east', 'food'))
})

test('short of food, the think opens a route buying food at its crisis, beyond the month’s limits', () => {
  const idle = withEast((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, actionsPerMonth: 0 } : p)),
    }
  })
  let s = withProvince(trader(idle), 'd', { owner: 'east' })
  s = setStock(setStock(s, 'east', 'food', fixed(1_000_000)), 'south', 'food', 0)
  expect(foodRouteMove(s, idle, 'south')).toEqual({
    type: 'openRoute',
    partner: 'east',
    good: 'food',
    direction: 'buy',
  })
  let day = s.day + 1
  while (fromDayNumber(idle.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, day }, idle)
  expect(
    after.trade.routes.some(
      (r) =>
        r.owner === 'south' &&
        r.kind === 'international' &&
        r.partner === 'east' &&
        r.good === 'food' &&
        r.direction === 'buy',
    ),
  ).toBe(true)
})

test('with food to spare, no food route', () => {
  const s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  expect(foodRouteMove(s, east, 'south')).toBeNull()
})

test('no free merchant, no route', () => {
  const s = setStock(newGame(rules, 1, 'north', { ai: true }), 'south', 'gold', fixed(1000))
  expect(routeMove(s, rules, 'south')).toBeNull()
})
