import { expect, test } from 'vitest'
import { dealPrice, largeTerms, luxuryWorth, rareKinds, rareShare } from './deals'
import { fixed, mul, ONE, percent } from './fixed'
import { newGame, type GameState } from './game'
import { priceOf } from './market'
import {
  runDays,
  testRules,
  withBuildings,
  withLuxuriesToday,
  withProvince,
  withRelation,
  withRules,
} from './test-rules'
import { tradeDay } from './trade-day'

const rules = testRules()
const SPICED = { made: 20, kinds: { spices: 15 } }
/** North makes 15 spices and 5 plain luxuries a day; south makes `south`. */
const world = (south: Parameters<typeof withLuxuriesToday>[2] = { wanted: 15 }) =>
  withLuxuriesToday(withLuxuriesToday(newGame(rules, 1, 'north'), 'north', SPICED), 'south', south)

test('what a buyer does not make is rare to it, and plain luxuries never are', () => {
  const s = world()
  expect(rareKinds(s, rules, 'north', 'south')).toEqual(['spices'])
  expect(rareShare(s, rules, 'north', 'south')).toBe(fixed(0.75))
  expect(luxuryWorth(s, rules, 'north', 'south')).toBe(fixed(1.375))
  const price = priceOf(s, rules, 'south', 'luxuries')
  expect(dealPrice(s, rules, 'north', 'south', 'luxuries', 'south')).toBe(mul(price, fixed(1.375)))
  // Only luxuries have kinds.
  expect(dealPrice(s, rules, 'north', 'south', 'goods', 'south')).toBe(
    priceOf(s, rules, 'south', 'goods'),
  )
  // The other way, south has nothing to sell.
  expect(rareShare(s, rules, 'south', 'north')).toBe(0)
  expect(luxuryWorth(s, rules, 'south', 'north')).toBe(ONE)
})

test('a kind the buyer makes too is not rare', () => {
  const s = world({ made: 1, wanted: 15, kinds: { spices: 1 } })
  expect(rareKinds(s, rules, 'north', 'south')).toEqual([])
  expect(luxuryWorth(s, rules, 'north', 'south')).toBe(ONE)
  expect(dealPrice(s, rules, 'north', 'south', 'luxuries', 'south')).toBe(
    priceOf(s, rules, 'south', 'luxuries'),
  )
})

test('the price is taken where the deal is made: at the partner, whoever sells', () => {
  const s = world()
  const at = (country: string) => mul(priceOf(s, rules, country, 'luxuries'), fixed(1.375))
  expect(dealPrice(s, rules, 'north', 'south', 'luxuries', 'north')).toBe(at('north'))
})

test('before a day has run, rare kinds come from the first day', () => {
  const r = withRules((x) => {
    x.provinces[0]!.luxury = 'spices'
  })
  const s = withBuildings(newGame(r, 1, 'north'), 'a', ['artisan_guild'])
  expect(s.countries.north!.luxuriesToday.made).toBe(0)
  expect(rareKinds(s, r, 'north', 'south')).toEqual(['spices'])
  expect(rareShare(s, r, 'north', 'south')).toBeGreaterThan(percent(70))
})

// Large countries (Phase 20b): north's three provinces make it large here, south's one doesn't.

const sized = (provinces: number) =>
  withRules((r) => {
    r.trade.large.provinces = provinces
  })
const large = sized(3)
/** The price's change when `seller` sells goods to `buyer` at `at`. */
const change = (s: GameState, r: typeof rules, seller: string, buyer: string, at: string) =>
  dealPrice(s, r, seller, buyer, 'goods', at) / priceOf(s, r, at, 'goods')
const apart = (r: typeof rules, points = 50) =>
  withRelation(newGame(r, 1, 'north'), 'north', 'south', points)

test('a large buyer pays 25% more and a large seller gets 25% less', () => {
  const s = apart(large)
  expect(largeTerms(s, large, 'south', 'north')).toEqual({ seller: false, buyer: true })
  expect(largeTerms(s, large, 'north', 'south')).toEqual({ seller: true, buyer: false })
  // Whoever owns the route, and so wherever its price is taken.
  for (const at of ['north', 'south']) {
    expect(change(s, large, 'south', 'north', at)).toBe(1.25)
    expect(change(s, large, 'north', 'south', at)).toBe(0.75)
  }
  expect(change(s, rules, 'south', 'north', 'south')).toBe(1)
})

test('two large countries feel both changes', () => {
  const both = sized(1)
  expect(change(apart(both), both, 'north', 'south', 'south')).toBe(0.9375)
})

test('a relationship of 60 ends it, and 59.9 does not', () => {
  expect(change(apart(large, 60), large, 'south', 'north', 'south')).toBe(1)
  expect(change(apart(large, 59.9), large, 'south', 'north', 'south')).toBe(1.25)
})

test('it stacks with a rare kind', () => {
  let s = withLuxuriesToday(apart(large), 'south', { made: 10, kinds: { spices: 10 } })
  s = withLuxuriesToday(s, 'north', { wanted: 10 })
  const price = priceOf(s, large, 'south', 'luxuries')
  expect(dealPrice(s, large, 'south', 'north', 'luxuries', 'south')).toBe(
    mul(mul(price, fixed(1.5)), fixed(1.25)),
  )
})

test('in a new game, before a day has run, the terms come from the start', () => {
  const s = apart(large)
  expect(s.countries.north!.prices).toBeNull()
  expect(change(s, large, 'south', 'north', 'south')).toBe(1.25)
  // And its first day of trade settles them, the same.
  const traded = tradeDay(s, large)
  expect(traded.countries.north!.largeFriends).toEqual([])
  expect(traded.countries.south!.largeFriends).toBeNull()
  expect(change(traded, large, 'south', 'north', 'south')).toBe(1.25)
})

test('it is set on the 1st and holds for the month', () => {
  // North takes a fourth province on the 10th, crossing the line.
  const four = sized(4)
  let s = runDays(apart(four), 9, four)
  expect(change(s, four, 'south', 'north', 'south')).toBe(1)
  s = withProvince(s, 'd', { owner: 'north' })
  expect(change(s, four, 'south', 'north', 'south')).toBe(1)
  s = withRelation(runDays(s, 23, four), 'north', 'south', 70)
  // The 1st made it large; their new friendship counts from the next.
  expect(change(s, four, 'south', 'north', 'south')).toBe(1.25)
  s = runDays(s, 28, four)
  expect(s.countries.north!.largeFriends).toEqual(['south'])
  expect(change(s, four, 'south', 'north', 'south')).toBe(1)
})
