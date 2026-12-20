import { expect, test } from 'vitest'
import { emptyLedger, type Ledger } from './economy-state'
import { fixed } from './fixed'
import { advanceDay, newGame } from './game'
import { marketGold, payMarkets } from './markets'
import { normal, runDays, testRules, withLastMonth } from './test-rules'

/** A month whose markets' first claims consumed these goods, of these luxuries wanted first, of these made. */
function month(goodsFirstMet: number, luxuries: { firstWanted: number; made: number }): Ledger {
  const l = emptyLedger()
  return {
    ...l,
    luxuriesMade: fixed(luxuries.made),
    luxuriesWanted: fixed(luxuries.firstWanted),
    needs: {
      ...l.needs,
      goodsFirstWanted: fixed(goodsFirstMet),
      goodsFirstMet: fixed(goodsFirstMet),
      luxuriesFirstWanted: fixed(luxuries.firstWanted),
    },
  }
}

test('a market earns 20% of the value of what its province consumed', () => {
  // 10 goods at 2.7 and 40 luxuries at 0.025: 0.2 × (27 + 1).
  expect(marketGold(testRules(), month(10, { firstWanted: 40, made: 40 }))).toBe(fixed(5.6))
})

test('a market whose claim went unmet earns only on what was consumed', () => {
  // 40 luxuries wanted first, 10 made: 0.2 × (10 × 0.025).
  expect(marketGold(testRules(), month(0, { firstWanted: 40, made: 10 }))).toBe(fixed(0.05))
})

test('a country with no market earns nothing', () => {
  expect(marketGold(testRules(), emptyLedger())).toBe(0)
  const s = normal(newGame(testRules(), 1))
  expect(payMarkets(s, testRules())).toEqual(s)
})

test("markets are paid on the 1st into last month's Markets line, as income", () => {
  // The day before a 1st, with this month's first claims already recorded.
  let s = runDays(normal(newGame(testRules(), 1)), 30)
  const north = s.countries.north!
  const consumed = month(10, { firstWanted: 40, made: 40 })
  s = {
    ...s,
    countries: {
      ...s.countries,
      north: {
        ...north,
        month: {
          ...north.month,
          needs: consumed.needs,
          luxuriesMade: north.month.luxuriesMade + fixed(40),
          luxuriesWanted: north.month.luxuriesWanted + fixed(40),
        },
      },
    },
  }
  const paid = payMarkets(s, testRules()).countries.north!
  expect(paid.month.gold.markets).toBe(fixed(5.6))
  expect(paid.stock.gold - north.stock.gold).toBe(fixed(5.6))
  expect(paid.month.goldIn - north.month.goldIn).toBe(fixed(5.6))
  // Through the day: the 1st closes the month with the markets paid in it.
  const feb1 = advanceDay(s, testRules()).countries.north!
  expect(feb1.lastMonth!.gold.markets).toBe(fixed(5.6))
  expect(withLastMonth(s, 'north', emptyLedger()).countries.north!.lastMonth!.gold.markets).toBe(0)
})
