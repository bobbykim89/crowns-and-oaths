import { expect, test } from 'vitest'
import { fixed, ONE, percent, roundDiv } from './fixed'
import { advanceDay, currentDate, newGame } from './game'
import {
  normal,
  runDays,
  setStock,
  testRules,
  withHeritage,
  withProvince,
  withRules,
  withInfirmary,
  withStaffed,
} from './test-rules'

// From 1 January, 31 days reach 1 February: January's month closes.
const afterJanuary = () => runDays(normal(newGame(testRules(), 1)), 31)

test('after January, a hill province with a small surplus grows by 95', () => {
  const g = afterJanuary()
  expect(currentDate(g, testRules())).toEqual({ year: 149, month: 2, day: 1 })
  expect(g.provinces.b!.lastChange!.grew).toBe(95)
})

test('a big surplus grows at most 1.5% a year: 188 in the capital', () => {
  expect(afterJanuary().provinces.a!.lastChange!.grew).toBe(188)
})

test('a province short of its own food sends people to the surplus provinces, by surplus', () => {
  const { a, b, e } = afterJanuary().provinces
  expect(e!.lastChange).toEqual({ grew: 0, movedAway: 75, movedIn: 0, died: 0 })
  expect(a!.lastChange!.movedIn).toBe(66)
  expect(b!.lastChange!.movedIn).toBe(9)
})

test('population changes by what grew, moved and died', () => {
  const { a, b, e } = afterJanuary().provinces
  expect(a!.population).toBe(150_000 + 188 + 66)
  expect(b!.population).toBe(100_000 + 95 + 9)
  expect(e!.population).toBe(105_000 - 75)
})

test('the month record rolls over and the province food counts start again', () => {
  const g = afterJanuary()
  const n = g.countries.north!
  expect(n.lastMonth!.gold.tax).toBeGreaterThan(0)
  expect(n.month.gold.tax).toBe(0)
  expect([g.provinces.a!.foodMade, g.provinces.a!.foodEaten]).toEqual([0, 0])
})

test('with no surplus province, nobody moves', () => {
  const g = afterJanuary()
  expect(g.provinces.c!.lastChange).toEqual({ grew: 0, movedAway: 0, movedIn: 0, died: 0 })
  expect(g.provinces.c!.population).toBe(20_000)
})

test('in a month the store ran dry, nobody grows and every province loses people', () => {
  const g = runDays(setStock(normal(newGame(testRules(), 1)), 'south', 'food', 0), 31)
  // The whole month went unmet: the full 2% a year.
  expect(g.provinces.c!.lastChange).toEqual({
    grew: 0,
    movedAway: 0,
    movedIn: 0,
    died: roundDiv(20_000 * percent(2), ONE * 12),
  })
  expect(g.provinces.c!.population).toBe(20_000 - 33)
})

test('a shortage stops growth even where the province feeds itself', () => {
  // e swells to 2 million people, who eat 40 a day: north runs short, though a still feeds itself.
  const rules = withRules((r) => {
    r.start.population.e = 2_000_000
  })
  const g = runDays(setStock(normal(newGame(rules, 1)), 'north', 'food', 0), 31, rules)
  expect(g.countries.north!.lastMonth!.foodUnmet).toBeGreaterThan(0)
  expect(g.provinces.a!.lastChange!.grew).toBe(0)
  expect(g.provinces.a!.lastChange!.died).toBeGreaterThan(0)
})

test('unowned land never changes', () => {
  const g = runDays(newGame(testRules(), 1), 400)
  expect(g.provinces.d).toMatchObject({ population: 150_000, lastChange: null })
})

test('the month closes on every 1st for two years, and the dice turn every day', () => {
  const rules = testRules()
  let g = newGame(rules, 5)
  let closes = 0
  for (let i = 0; i < 730; i++) {
    const next = advanceDay(g, rules)
    if (next.countries.north!.lastMonth !== g.countries.north!.lastMonth) closes++
    // Every country rolls for events each day (harvests and revolts roll on the 1st as well).
    expect(next.dice).not.toEqual(g.dice)
    g = next
  }
  expect(currentDate(g, rules)).toEqual({ year: 151, month: 1, day: 1 })
  expect(closes).toBe(24)
})

test("a year's population changes conserve movers and leave the state plain data", () => {
  let g = normal(newGame(testRules(), 2))
  for (let m = 0; m < 12; m++) {
    g = runDays(g, 31)
    const changes = Object.values(g.provinces).map((p) => p.lastChange)
    const away = changes.reduce((s, c) => s + (c?.movedAway ?? 0), 0)
    const moved = changes.reduce((s, c) => s + (c?.movedIn ?? 0), 0)
    expect(moved).toBe(away)
  }
  expect(JSON.parse(JSON.stringify(g))).toEqual(g)
})

test('a huge province short of food closes its month without overflowing', () => {
  // 10 million people eat 200 a day: a month's shortfall is far past where a ratio times ONE stays exact.
  const rules = withRules((r) => {
    r.start.population.e = 10_000_000
  })
  const g = runDays(setStock(normal(newGame(rules, 1)), 'north', 'food', 0), 31, rules)
  expect(g.countries.north!.lastMonth!.foodUnmet).toBeGreaterThan(fixed(4_600))
  expect(g.provinces.e!.lastChange!.died).toBeGreaterThan(0)
  expect(g.provinces.e!.lastChange!.movedAway).toBeGreaterThan(0)
})

test("growth and movement keep each province's slave share", () => {
  let s = withProvince(normal(newGame(testRules(), 1)), 'b', { slaves: 30_000 })
  s = withProvince(s, 'e', { slaves: 21_000 })
  s = runDays(s, 31)
  const { b, e } = s.provinces
  expect(b!.population).not.toBe(100_000)
  expect(e!.population).not.toBe(105_000)
  expect(b!.slaves).toBe(Math.round((30_000 * b!.population) / 100_000))
  expect(e!.slaves).toBe(Math.round((21_000 * e!.population) / 105_000))
})

test('Land of Abundance: growth ×1.05 in its regions, for its owner only', () => {
  const abundance = (country: string, region: string) =>
    withHeritage(testRules(), country, [
      { stat: 'population.growth', amount: percent(5), regions: [region] },
    ])
  const grew = (r: ReturnType<typeof testRules>) =>
    runDays(normal(newGame(r, 1)), 31, r).provinces.a!.lastChange!.grew
  // The capital grows at the cap, 1.5% a year: 188 a month; ×1.05 is 1.575%, 196.875.
  expect(grew(testRules())).toBe(188)
  expect(grew(abundance('north', 'west'))).toBe(197)
  // North's capital is in the west: an effect limited to the east leaves it, and south's doesn't reach it.
  expect(grew(abundance('north', 'east'))).toBe(188)
  expect(grew(abundance('south', 'west'))).toBe(188)
})

test("an infirmary adds 0.25% a year to its province's growth", () => {
  const r = withInfirmary(testRules())
  const g = runDays(
    withStaffed(normal(newGame(r, 1)), 'b', ['infirmary'], [{ elites: 1000 }]),
    31,
    r,
  )
  // 95 a month without it; 0.25% of 100,000 a year is about 21 more a month.
  expect(g.provinces.b!.lastChange!.grew).toBe(116)
})

test("a growing province with an infirmary but a famine doesn't grow", () => {
  // e swells to 2 million people: north runs short, though b feeds itself.
  const rules = withInfirmary(
    withRules((x) => {
      x.start.population.e = 2_000_000
    }),
  )
  const s = withStaffed(
    setStock(normal(newGame(rules, 1)), 'north', 'food', 0),
    'b',
    ['infirmary'],
    [{ elites: 1000 }],
  )
  const g = runDays(s, 31, rules)
  expect(g.countries.north!.lastMonth!.foodUnmet).toBeGreaterThan(0)
  expect(g.provinces.b!.lastChange!.grew).toBe(0)
})
