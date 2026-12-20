import { expect, test } from 'vitest'
import { runEconomyDay } from './economy-day'
import { emptyLedger, ledgerChange, type Ledger } from './economy-state'
import { fixed, ONE } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import {
  classNeeds,
  contentmentPoints,
  countryContentment,
  marketShare,
  needsMet,
  provinceMood,
  serveNeeds,
} from './needs'
import { cedeProvince } from './ownership'
import { normal, setStock, withLastMonth, withNeeds, withStaffed } from './test-rules'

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

test('goods nobody wanted count as met, luxuries nobody wanted as none; so does no record', () => {
  const none = needsMet(ledger({}), fixed(1.5))
  expect([none.goodsFirst, none.goodsRest, none.luxuriesFirst, none.luxuriesRest]).toEqual([
    ONE,
    ONE,
    0,
    0,
  ])
  const unrecorded = needsMet(null, fixed(1.5))
  expect([
    unrecorded.goodsFirst,
    unrecorded.goodsRest,
    unrecorded.luxuriesFirst,
    unrecorded.luxuriesRest,
  ]).toEqual([ONE, ONE, 0, 0])
})

// Moods

/** North's month: its goods and luxuries, and food unmet, as given. */
function month(
  goods: { wanted: number; met: number; firstWanted?: number; firstMet?: number },
  luxuries: { made: number; wanted: number },
  foodUnmetShare = 0,
): Ledger {
  const l = emptyLedger()
  return {
    ...l,
    luxuriesMade: fixed(luxuries.made),
    luxuriesWanted: fixed(luxuries.wanted),
    // Unmet ÷ (eaten + unmet): 1 eaten for each share left.
    foodUnmet: foodUnmetShare === 0 ? 0 : fixed(foodUnmetShare),
    food: { ...l.food, eaten: foodUnmetShare === 0 ? 0 : -fixed(1 - foodUnmetShare) },
    needs: {
      ...l.needs,
      goodsWanted: fixed(goods.wanted),
      goodsMet: fixed(goods.met),
      goodsFirstWanted: fixed(goods.firstWanted ?? 0),
      goodsFirstMet: fixed(goods.firstMet ?? 0),
    },
  }
}

test('a class short of goods is unhappy in that share', () => {
  const r = withNeeds({ serfs: 0.01 })
  const s = withLastMonth(start(r), 'north', month({ wanted: 10, met: 7 }, { made: 0, wanted: 4 }))
  const mood = provinceMood(s, r, 'b')
  expect([mood.goods, mood.unhappy, mood.happy]).toEqual([fixed(0.7), fixed(0.3), 0])
})

test('partial luxuries make that share happy; serfs are never happy', () => {
  const r = withNeeds({ serfs: 0.01 }, { nobles: 0.33 })
  const s = withLastMonth(
    start(r),
    'north',
    month({ wanted: 10, met: 10 }, { made: 6, wanted: 10 }),
  )
  const mood = provinceMood(s, r, 'b')
  expect([mood.luxuries, mood.happy, mood.unhappy]).toEqual([fixed(0.6), fixed(0.6), 0])
  // The happy share is of those who can be happy (its nobles), so it counts in full: +6.
  expect(contentmentPoints(r, s, 'b', mood)).toBe(fixed(6))
})

test("short of food, every class is unhappy by the country's unmet share", () => {
  const r = withNeeds({ serfs: 0.01 })
  const s = withLastMonth(
    start(r),
    'north',
    month({ wanted: 10, met: 10 }, { made: 10, wanted: 10 }, 0.5),
  )
  const mood = provinceMood(s, r, 'b')
  expect([mood.food, mood.unhappy, mood.happy]).toEqual([fixed(0.5), fixed(0.5), fixed(0.5)])
})

test("a province ceded mid-month reads its new owner's last month and has no first claim", () => {
  const r = withNeeds({ serfs: 0.01 })
  let s = withStaffed(start(r), 'b', ['market'], [{ middle: 2000 }])
  s = withLastMonth(
    s,
    'north',
    month({ wanted: 10, met: 5, firstWanted: 5, firstMet: 5 }, { made: 0, wanted: 0 }),
  )
  expect(provinceMood(s, r, 'b').goods).toBe(ONE)
  s = withLastMonth(s, 'south', month({ wanted: 10, met: 4 }, { made: 0, wanted: 0 }))
  const ceded = cedeProvince(s, r, 'b', 'south')
  expect(marketShare(ceded, r, 'b')).toBe(0)
  expect(provinceMood(ceded, r, 'b').goods).toBe(fixed(0.4))
})

test("a million-person province's mood weighting doesn't overflow", () => {
  const r = withNeeds(BASE_GOODS, { middle: 0.063, elites: 0.189, nobles: 0.315 })
  let s = start(r)
  s = { ...s, provinces: { ...s.provinces, b: { ...s.provinces.b!, population: 1_000_000 } } }
  s = withLastMonth(s, 'north', month({ wanted: 10, met: 7 }, { made: 6, wanted: 10 }))
  expect(countryContentment(s, r, 'north', s.countries.north!.lastMonth)).toEqual({
    happy: fixed(0.6),
    unhappy: fixed(0.3),
  })
})

// The final review's fixes.

test("a month's needs met are worked out once per record", () => {
  const l = { ...emptyLedger(), luxuriesWanted: fixed(10), luxuriesMade: fixed(6) }
  // Read for every province every day: the same record gives the same answer, not a new one.
  expect(needsMet(l, fixed(1.5))).toBe(needsMet(l, fixed(1.5)))
  expect(needsMet(l, fixed(1.5)).luxuriesRest).toBe(fixed(0.6))
  // Another weight is another answer.
  expect(needsMet(l, ONE)).not.toBe(needsMet(l, fixed(1.5)))
})

test('a province without a market reads no building effects for its market share', () => {
  const rules = withNeeds({}, { nobles: 0.33 })
  // Every building but the market counts the reads of its effects.
  let reads = 0
  const counted: GameRules = {
    ...rules,
    buildings: rules.buildings.map((b) =>
      b.id === 'market'
        ? b
        : Object.defineProperty({ ...b }, 'effects', {
            get() {
              reads++
              return b.effects
            },
          }),
    ),
  }
  const s = withStaffed(start(rules), 'b', ['farm'], [{}])
  // The first call learns which buildings are markets, once for these rules.
  expect(marketShare(s, counted, 'b')).toBe(0)
  reads = 0
  for (let i = 0; i < 10; i++) expect(marketShare(s, counted, 'b')).toBe(0)
  expect(reads).toBe(0)
  const market = withStaffed(start(rules), 'b', ['market'], [{ middle: 2000 }])
  expect(marketShare(market, rules, 'b')).toBe(ONE)
})

test("a province's first market doesn't lower its luxuries or raise its goods met", () => {
  const rules = withNeeds({ nobles: 0.0035 }, { nobles: 0.33 })
  const l = emptyLedger()
  // Last month no province had a market: no first claims. Its country met 60% of luxuries, 50% of goods.
  const month: Ledger = {
    ...l,
    luxuriesWanted: fixed(10),
    luxuriesMade: fixed(6),
    needs: { ...l.needs, goodsWanted: fixed(10), goodsMet: fixed(5) },
  }
  const s = withLastMonth(
    withStaffed(start(rules), 'b', ['market'], [{ middle: 2000 }]),
    'north',
    month,
  )
  const mood = provinceMood(s, rules, 'b')
  // Its market claims first from the 1st it hires, but last month's record had no first claim to read.
  expect(mood.luxuries).toBe(fixed(0.6))
  expect(mood.goods).toBe(fixed(0.5))
})
