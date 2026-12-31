import { expect, test } from 'vitest'
import { dealPrice, luxuryWorth, rareKinds, rareShare } from './deals'
import { fixed, mul, ONE, percent } from './fixed'
import { newGame } from './game'
import { priceOf } from './market'
import { testRules, withBuildings, withLuxuriesToday, withRules } from './test-rules'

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
