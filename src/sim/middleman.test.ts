import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { middlemanPrices, type MiddlemanOffer } from './deals'
import { fixed, mul, ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { priceOf } from './market'
import { middlemanForecast } from './middleman'
import {
  editCountry,
  middlemanRules,
  middlemanWorld,
  seaMiddlemanRules,
  setStock,
  withLuxuriesToday,
  withMarket,
  withWar,
} from './test-rules'
import { tradeDay } from './trade-day'

const rules = middlemanRules()
const carry: MiddlemanOffer = { seller: 'north', buyer: 'east', good: 'minerals' }
const opened = (s: GameState, r: GameRules = rules, offer = carry) => {
  const result = applyCommand(s, r, 'south', { type: 'openMiddleman', ...offer })
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

test('what is rare is what the buyer does not make', () => {
  const luxuries = { ...carry, good: 'luxuries' as const }
  const s = withLuxuriesToday(middlemanWorld(rules), 'north', { made: 9, kinds: { spices: 9 } })
  const spices = { made: 1, kinds: { spices: 1 } }
  const normal = {
    buys: priceOf(s, rules, 'north', 'luxuries'),
    sells: priceOf(s, rules, 'east', 'luxuries'),
  }
  // Rare to south, which only carries them; not to east.
  const known = withLuxuriesToday(s, 'east', spices)
  expect(middlemanPrices(known, rules, 'south', luxuries)).toEqual(normal)
  const rare = withLuxuriesToday(s, 'south', spices)
  expect(middlemanPrices(rare, rules, 'south', luxuries)).toEqual({
    buys: mul(normal.buys, fixed(1.5)),
    sells: mul(normal.sells, fixed(1.5)),
  })
})

test('a large owner pays more and gets less', () => {
  // North is large this month, and nobody is its friend.
  const s = editCountry(middlemanWorld(rules, 'north'), 'north', { largeFriends: [] })
  const offer = { seller: 'south', buyer: 'east', good: 'minerals' } as const
  expect(middlemanPrices(s, rules, 'north', offer)).toEqual({
    buys: mul(priceOf(s, rules, 'south', 'minerals'), fixed(1.25)),
    sells: mul(priceOf(s, rules, 'east', 'minerals'), fixed(0.75)),
  })
})

test('the forecast is what the route then earns', () => {
  const s = middlemanWorld(rules)
  const f = middlemanForecast(s, rules, 'south', carry)!
  expect([f.buys, f.sells]).toEqual([fixed(0.05), fixed(0.2)])
  expect(f.first).toEqual({ units: fixed(60), gold: fixed(9), tariff: fixed(1.5) })
  expect(f.grown).toEqual({ units: fixed(300), gold: fixed(45), tariff: fixed(7.5) })
  let g = opened(s)
  for (let i = 0; i < 31; i++) g = tradeDay(g, rules)
  const { moved, gold, tariff } = g.trade.routes[0]!.month
  expect(moved / ONE).toBeCloseTo(60, 1)
  expect(gold / ONE).toBeCloseTo(9, 1)
  expect(tariff / ONE).toBeCloseTo(1.5, 1)
  // Two pairs carry twice as much.
  expect(middlemanForecast(s, rules, 'south', carry, undefined, 2)!.first.units).toBe(fixed(120))
})

test('it earns nothing where the buyer pays no more than the seller asks', () => {
  const s = withMarket(
    middlemanWorld(rules),
    rules,
    'east',
    { minerals: [0, 100] },
    { minerals: 0.5 },
  )
  const f = middlemanForecast(s, rules, 'south', carry)!
  const none = { units: 0, gold: 0, tariff: 0 }
  expect([f.first, f.grown, f.paybackMonths]).toEqual([none, none, null])
})

test('once grown, a stock is spread over a year and other routes are counted', () => {
  // East uses 10 a day and makes none: 300 a month and a twelfth of the 900 it wants in stock.
  const s = withMarket(middlemanWorld(rules), rules, 'east', { minerals: [0, 2] }, { minerals: 2 })
  // 60 a month and a twelfth of 180.
  expect(middlemanForecast(s, rules, 'south', carry)!.grown.units).toBe(fixed(75))
  const last = { moved: fixed(25), gold: 0, tariff: 0 }
  const routes = opened(s).trade.routes.map((r) => ({ ...r, lastMonth: last }))
  const by = (owner: string): GameState => ({
    ...s,
    trade: { ...s.trade, routes: routes.map((r) => ({ ...r, owner })) },
  })
  expect(middlemanForecast(by('kush'), rules, 'south', carry)!.grown.units).toBe(fixed(50))
  // Its own route for the same offer is the one being weighed.
  expect(middlemanForecast(by('south'), rules, 'south', carry)!.grown.units).toBe(fixed(75))
  // North's stock, once: 1,200 over a year.
  const store = setStock(middlemanWorld(rules), 'north', 'minerals', fixed(1200))
  expect(middlemanForecast(store, rules, 'south', carry)!.grown.units).toBe(fixed(100))
})

test('the payback counts the relationship growing', () => {
  // 10.5 gold the first month and 0.525 more each month: 103.95 after 8, 117.3 after... past 105 in the 9th.
  const r = middlemanRules((x) => {
    x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(105) }
  })
  const f = middlemanForecast(middlemanWorld(r), r, 'south', carry)!
  expect(f.opening).toBe(fixed(105))
  expect(f.paybackMonths).toBe(9)
})

test("the payback counts the seller's stock once", () => {
  // North mines nothing, so its 60 minerals bring 10.5 gold and no more, all in the first month.
  const payback = (opening: number) => {
    const r = middlemanRules((x) => {
      x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(opening) }
    })
    const s = setStock(middlemanWorld(r), 'north', 'minerals', fixed(60))
    return middlemanForecast(s, r, 'south', carry)!.paybackMonths
  }
  expect(payback(10)).toBe(1)
  expect(payback(11)).toBeNull()
})

test('by sea it carries what its own cargo ships allow, or all with the fleet it needs', () => {
  const sea = seaMiddlemanRules()
  let s = middlemanWorld(sea, 'north')
  s = setStock(withMarket(s, sea, 'south', {}, { minerals: 0.5 }), 'south', 'minerals', 1e12)
  const offer = { seller: 'south', buyer: 'east', good: 'minerals' } as const
  const units = (caravel: number, fleet?: 'needed') => {
    const merchant = { ...s.navy.merchant, north: { caravel, carrack: 0, galleon: 0 } }
    const g = { ...s, navy: { ...s.navy, merchant } }
    return middlemanForecast(g, sea, 'north', offer, undefined, 1, fleet)!.grown.units
  }
  expect([units(6), units(3), units(0), units(0, 'needed')]).toEqual([
    fixed(300),
    fixed(150),
    0,
    fixed(300),
  ])
})

test('no forecast when either end cannot be reached', () => {
  const s = middlemanWorld(rules)
  const at = (x: GameState, offer: MiddlemanOffer = carry) =>
    middlemanForecast(x, rules, 'south', offer)
  expect(at(s)).not.toBeNull()
  expect(at(withWar(s, ['south'], ['north']))).toBeNull()
  expect(at(withWar(s, ['south'], ['east']))).toBeNull()
  expect(at(s, { ...carry, seller: 'nowhere' })).toBeNull()
  expect(at(s, { ...carry, buyer: 'nowhere' })).toBeNull()
  expect(at(s, { ...carry, buyer: 'north' })).toBeNull()
  expect(at(s, { ...carry, seller: 'south' })).toBeNull()
  const landless = {
    ...s,
    provinces: Object.fromEntries(
      Object.entries(s.provinces).map(([k, p]) => [
        k,
        p.owner === 'east' ? { ...p, owner: null } : p,
      ]),
    ),
  }
  expect(at(landless)).toBeNull()
})
