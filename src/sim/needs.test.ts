import { expect, test } from 'vitest'
import { runEconomyDay } from './economy-day'
import { emptyLedger, ledgerChange, type Ledger } from './economy-state'
import { fixed, ONE } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { classNeeds, marketShare, needsMet, serveNeeds } from './needs'
import { normal, setStock, withNeeds, withStaffed } from './test-rules'

const BASE_GOODS = {
  slaves: 0.00007,
  serfs: 0.00014,
  lowWage: 0.00035,
  middle: 0.0014,
  elites: 0.0028,
  nobles: 0.0035,
}

/** The test world's start under `rules`, every province free of slaves. */
function start(rules: GameRules): GameState {
  const s = normal(newGame(rules, 1))
  const provinces = Object.fromEntries(
    Object.entries(s.provinces).map(([key, p]) => [key, { ...p, slaves: 0 }]),
  )
  return { ...s, provinces }
}

test("a province's needs are its classes' needs summed", () => {
  const r = withNeeds({ serfs: 0.0002, nobles: 0.005 }, { nobles: 0.05 })
  // 100,000 free people with no buildings: 3,000 nobles and 97,000 serfs.
  const b = { ...start(r).provinces.b!, population: 100_000 }
  expect(classNeeds(r, b)).toEqual({ goods: fixed(0.0344), luxuries: fixed(0.15) })
})

test('a million-person province wants its needs without overflowing', () => {
  const r = withNeeds(BASE_GOODS, { middle: 0.063, elites: 0.189, nobles: 0.315 })
  const big = { ...start(r).provinces.b!, population: 1_000_000 }
  // 970,000 serfs and 30,000 nobles.
  expect(classNeeds(r, big)).toEqual({ goods: fixed(0.2408), luxuries: fixed(9.45) })
})

test("needs take goods from the stock after the day's goods are made", () => {
  const r = withNeeds({ serfs: 0.01, nobles: 0.01 })
  const s = start(r)
  const wanted = ['a', 'b', 'e'].reduce((sum, k) => sum + classNeeds(r, s.provinces[k]!).goods, 0)
  const n = runEconomyDay(s, r).countries.north!
  expect(n.month.goods.needs).toBe(-wanted)
  expect(n.month.needs.goodsWanted).toBe(wanted)
  expect(n.month.needs.goodsMet).toBe(wanted)
  expect(n.stock.goods - s.countries.north!.stock.goods).toBe(ledgerChange(n.month, 'goods'))
})

test('a stock short of the needs shares what it has; it never goes below 0', () => {
  expect(serveNeeds(fixed(1), 0, fixed(4))).toEqual({ first: 0, rest: fixed(1) })
  expect(serveNeeds(fixed(-5), fixed(1), fixed(4))).toEqual({ first: 0, rest: 0 })
  // In the day: a stock below 0 after the day's goods gives nothing and stays where it was.
  const r = withNeeds({ serfs: 0.01, nobles: 0.01 })
  const s = setStock(start(r), 'north', 'goods', fixed(-50))
  const n = runEconomyDay(s, r).countries.north!
  expect(n.month.goods.needs).toBe(0)
  expect(n.month.needs.goodsMet).toBe(0)
  expect(n.stock.goods).toBe(fixed(-50) + n.month.goods.made + n.month.goods.workshops)
})

test("a market's province takes the first claim on goods", () => {
  expect(serveNeeds(fixed(3), fixed(2), fixed(2))).toEqual({ first: fixed(2), rest: fixed(1) })
  // In the day: a full market in b claims all b's needs first.
  const r = withNeeds({ serfs: 0.01, nobles: 0.01 })
  const s = withStaffed(start(r), 'b', ['market'], [{ middle: 2000 }])
  const n = runEconomyDay(s, r).countries.north!
  const bWants = classNeeds(r, s.provinces.b!).goods
  expect(n.month.needs.goodsFirstWanted).toBe(bWants)
  expect(n.month.needs.goodsFirstMet).toBe(bWants)
})

test("a half-staffed market claims half its province's needs first", () => {
  const r = withNeeds({ serfs: 0.01 })
  const half = withStaffed(start(r), 'b', ['market'], [{ middle: 1000 }])
  expect(marketShare(half, r, 'b')).toBe(ONE / 2)
  expect(marketShare(half, r, 'a')).toBe(0)
})

/** A month's ledger with these luxuries and goods needs. */
function ledger(edit: Partial<Ledger>, needs: Partial<Ledger['needs']> = {}): Ledger {
  const l = emptyLedger()
  return { ...l, ...edit, needs: { ...l.needs, ...needs } }
}

test("luxuries met are shared the same way, the market's claim first", () => {
  const met = needsMet(
    ledger({ luxuriesMade: fixed(3), luxuriesWanted: fixed(4) }, { luxuriesFirstWanted: fixed(2) }),
    fixed(1.5),
  )
  expect([met.luxuriesFirst, met.luxuriesRest, met.luxuriesFirstMet]).toEqual([
    ONE,
    ONE / 2,
    fixed(2),
  ])
  // Bought luxuries count their foreign weight; sold ones are gone.
  const traded = needsMet(
    ledger({
      luxuriesMade: fixed(2),
      luxuriesSold: fixed(1),
      luxuriesBought: fixed(2),
      luxuriesWanted: fixed(8),
    }),
    fixed(1.5),
  )
  expect(traded.luxuriesRest).toBe(fixed(0.5))
})

test('goods met split between the first claims and the rest', () => {
  const met = needsMet(
    ledger(
      {},
      {
        goodsWanted: fixed(4),
        goodsMet: fixed(3),
        goodsFirstWanted: fixed(2),
        goodsFirstMet: fixed(2),
      },
    ),
    fixed(1.5),
  )
  expect([met.goodsFirst, met.goodsRest]).toEqual([ONE, ONE / 2])
})

test('no demand counts as met; no record means goods met and no luxuries', () => {
  const none = needsMet(ledger({}), fixed(1.5))
  expect([none.goodsFirst, none.goodsRest, none.luxuriesFirst, none.luxuriesRest]).toEqual([
    ONE,
    ONE,
    ONE,
    ONE,
  ])
  const unrecorded = needsMet(null, fixed(1.5))
  expect([
    unrecorded.goodsFirst,
    unrecorded.goodsRest,
    unrecorded.luxuriesFirst,
    unrecorded.luxuriesRest,
  ]).toEqual([ONE, ONE, 0, 0])
})
