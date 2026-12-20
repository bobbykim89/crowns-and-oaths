import { expect, test } from 'vitest'
import { aiDay } from './ai'
import { applyCommand } from './commands'
import { foodRouteMove, routeMove, routeValue } from './ai-trade'
import { fromDayNumber } from './calendar'
import { foodDemand } from './economy-state'
import { fixed, mul, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { provinceOutput } from './province-output'
import type { Route } from './trade'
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

test('a domestic route in a province occupied or in revolt is worth nothing: it pays no tax', () => {
  const route = { type: 'openDomesticRoute', province: 'c' } as const
  const occupied = withProvince(trader(rules), 'c', { occupier: 'north' })
  expect(routeValue(occupied, rules, 'south', route)).toBe(0)
  const revolting = withProvince(trader(rules), 'c', { revolt: true })
  expect(routeValue(revolting, rules, 'south', route)).toBe(0)
  expect(routeMove(revolting, rules, 'south')).toBeNull()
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

test("selling is worth no more than the partner's unmet want", () => {
  let s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  const wanted = foodDemand(s, east, 'east') * east.trade.food.wantedUpToDays
  // East 20 food short of its wanted days: worth 1 gold, plus the tariff, though the capacity is 3.
  s = setStock(s, 'east', 'food', wanted - fixed(20))
  expect(routeValue(s, east, 'south', sell('east', 'food'))).toBe(fixed(1.1))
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
  const shipped = {
    ...s,
    navy: { ...s.navy, merchant: { north: { caravel: 3, carrack: 0, galleon: 0 } } },
  }
  // Fully shipped: the whole value, east's unmet want (below the capacity) at 0.05 gold a food, plus the tariff.
  const want = foodDemand(s, harbour, 'east') * harbour.trade.food.wantedUpToDays
  expect(routeValue(shipped, harbour, 'north', route)).toBe(
    mul(mul(want, harbour.trade.values.food), fixed(1.1)),
  )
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
  expect(foodRouteMove(s, idle, 'south')).toEqual([
    { type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' },
  ])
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
  expect(foodRouteMove(s, east, 'south')).toEqual([])
})

/** `withEastLand` with both of south's merchants at work: a domestic route in c, then `abroad` with east. */
function busy(abroad: 'food' | 'luxuries' | 'buying food'): GameState {
  let s = withEastLand()
  const away =
    abroad === 'buying food'
      ? ({ type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' } as const)
      : sell('east', abroad)
  for (const command of [{ type: 'openDomesticRoute', province: 'c' } as const, away]) {
    const done = applyCommand(s, east, 'south', command)
    if (!done.ok) throw new Error(`not opened: ${command.type}`)
    s = done.state
  }
  return setStock(s, 'south', 'food', 0)
}

const routeId = (s: GameState, match: (r: Route) => boolean) =>
  s.trade.routes.find((r) => r.owner === 'south' && match(r))!.id

test('short of food with every merchant at work, the crisis closes its route selling food to buy it', () => {
  const s = busy('food')
  const selling = routeId(s, (r) => r.kind === 'international')
  expect(foodRouteMove(s, east, 'south')).toEqual([
    { type: 'routeAction', route: selling, action: 'close' },
    { type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' },
  ])
})

test('selling no food, the crisis closes the route that earned least last month', () => {
  let s = busy('luxuries')
  const earned = (r: Route) => (r.kind === 'domestic' ? fixed(2) : fixed(0.5))
  s = {
    ...s,
    trade: {
      ...s.trade,
      routes: s.trade.routes.map((r) => ({
        ...r,
        lastMonth: { moved: 0, gold: earned(r), tariff: 0 },
      })),
    },
  }
  expect(foodRouteMove(s, east, 'south')[0]).toEqual({
    type: 'routeAction',
    route: routeId(s, (r) => r.kind === 'international'),
    action: 'close',
  })
  // The think closes it and buys food in the same crisis.
  let day = s.day + 1
  while (fromDayNumber(east.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, day }, east)
  const mine = after.trade.routes.filter((r) => r.owner === 'south')
  expect(mine.some((r) => r.kind === 'international' && r.direction === 'buy')).toBe(true)
  expect(mine.some((r) => r.kind === 'international' && r.good === 'luxuries')).toBe(false)
})

test('the crisis never closes a route already buying food, though it pays out most', () => {
  let s = busy('buying food')
  const buying = routeId(s, (r) => r.kind === 'international')
  s = {
    ...s,
    trade: {
      ...s.trade,
      routes: s.trade.routes.map((r) => ({
        ...r,
        lastMonth: {
          moved: fixed(10),
          gold: r.kind === 'domestic' ? fixed(2) : fixed(-1),
          tariff: 0,
        },
      })),
    },
  }
  const moves = foodRouteMove(s, east, 'south')
  expect(moves.some((m) => m.type === 'routeAction' && m.route === buying)).toBe(false)
})

test('with no partner to buy food from, the crisis closes nothing', () => {
  const s = setStock(busy('food'), 'east', 'food', 0)
  expect(foodRouteMove(s, east, 'south')).toEqual([])
})

test('no free merchant, no route', () => {
  const s = setStock(newGame(rules, 1, 'north', { ai: true }), 'south', 'gold', fixed(1000))
  expect(routeMove(s, rules, 'south')).toBeNull()
})

test('with every merchant at work, the AI closes a route abroad that moved nothing last month', () => {
  const month = (moved: number) => ({ moved: fixed(moved), gold: 0, tariff: 0 })
  const lastly = (s: GameState, moved: number): GameState => ({
    ...s,
    trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, lastMonth: month(moved) })) },
  })
  const s = setStock(busy('luxuries'), 'south', 'food', fixed(1_000_000))
  expect(routeMove(lastly(s, 0), east, 'south')).toEqual({
    type: 'routeAction',
    route: routeId(s, (r) => r.kind === 'international'),
    action: 'close',
  })
  // One that moved something stays; so does a domestic route, which moves no goods, and one not yet a month old.
  expect(routeMove(lastly(s, 1), east, 'south')).toBeNull()
  expect(routeMove(s, east, 'south')).toBeNull()
})
