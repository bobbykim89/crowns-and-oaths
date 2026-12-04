import { expect, test } from 'vitest'
import { emptyLedger } from './economy-state'
import { fixed, mul, ONE, roundDiv } from './fixed'
import { newGame } from './game'
import { closeStability, luxuriesShare, stabilityModifier, stabilityTarget } from './stability'
import {
  normal,
  runDays,
  setStability,
  setStock,
  setTaxLevel,
  testRules,
  withBuildings,
  withHarvest,
  withRules,
} from './test-rules'

// North owns a, b and e; south owns c (a desert: it farms nothing); d is unowned.
const g = () => normal(newGame(testRules(), 1))

test('every country starts at its target, 50, and so does local stability', () => {
  const s = newGame(testRules(), 1)
  expect(s.countries.north!.stability).toBe(fixed(50))
  expect(s.countries.north!.taxLevel).toBe('moderate')
  expect(s.countries.north!.lastStability).toBeNull()
  expect(s.provinces.b!.stability).toBe(fixed(50))
  expect(s.provinces.b!.shortfall).toBe(0)
  expect(s.provinces.b!.revolt).toBe(false)
  expect(s.provinces.d!.stability).toBe(0)
})

test("stability's modifier is 0.4% a point away from 50", () => {
  expect(stabilityModifier(testRules(), fixed(50))).toBe(0)
  expect(stabilityModifier(testRules(), fixed(100))).toBe(200_000)
  expect(stabilityModifier(testRules(), 0)).toBe(-200_000)
})

test('stability walks up to 2 a month toward its target', () => {
  const s = runDays(setTaxLevel(g(), 'north', 'very_high'), 31)
  expect(s.countries.north!.lastStability).toMatchObject({
    before: fixed(50),
    target: fixed(30),
    moved: -fixed(2),
  })
  expect(s.countries.north!.stability).toBe(fixed(48))
  expect(runDays(s, 28).countries.north!.stability).toBe(fixed(46))
})

test('it stops at the target', () => {
  const s = setStability(setTaxLevel(g(), 'north', 'very_high'), 'north', fixed(31))
  expect(runDays(s, 31).countries.north!.stability).toBe(fixed(30))
})

test('a tax level held 10 days of 31 counts for 10/31', () => {
  const s = setTaxLevel(runDays(g(), 21), 'north', 'very_high')
  const record = runDays(s, 10).countries.north!.lastStability!
  expect(record.causes.taxLevel).toBe(roundDiv(-fixed(20) * 10, 31))
  expect(record.target).toBe(fixed(50) + roundDiv(-fixed(20) * 10, 31))
})

test('a month with no food pushes stability down by 20', () => {
  const south = runDays(setStock(g(), 'south', 'food', 0), 31).countries.south!
  expect(south.lastStability).toMatchObject({ target: fixed(50), moved: 0, food: -fixed(20) })
  expect(south.stability).toBe(fixed(30))
})

test('on 1 January the new harvest pushes stability', () => {
  const s = withHarvest(g(), 'north', 'bountiful')
  expect(closeStability(s, testRules(), true).countries.north!.lastStability!.harvest).toBe(
    fixed(5),
  )
  expect(closeStability(s, testRules(), false).countries.north!.lastStability!.harvest).toBe(0)
})

test('on 1 January the push uses the harvest just rolled', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
    const dec31 = runDays(normal(newGame(testRules(), seed)), 364)
    const jan1 = runDays(dec31, 1)
    const push = testRules().government.stability.harvests[jan1.countries.north!.harvest] ?? 0
    expect(jan1.countries.north!.lastStability!.harvest).toBe(push)
  }
})

test('stability and its target stay within 0-100', () => {
  let s = setTaxLevel(
    setStability(setStock(g(), 'south', 'food', 0), 'south', fixed(5)),
    'south',
    'very_high',
  )
  s = runDays(s, 31)
  expect(s.countries.south!.stability).toBe(0)
  expect(s.countries.south!.lastStability!.food).toBe(-fixed(7)) // only what it could take: 7 → 0
  // 99 moves to 97 toward 50, then a bountiful harvest's +5 stops at 100.
  const high = withHarvest(setStability(g(), 'north', fixed(99)), 'north', 'bountiful')
  const closed = closeStability(high, testRules(), true).countries.north!
  expect(closed.stability).toBe(fixed(100))
  expect(closed.lastStability!.harvest).toBe(fixed(3))
  const generous = withRules((r) => {
    r.government.stability.base = fixed(95)
  })
  const low = setTaxLevel(newGame(generous, 1), 'north', 'very_low')
  expect(stabilityTarget(low, generous, 'north', null).target).toBe(fixed(100)) // 95 + 20
})

test("local stability adds the patrol office and the province's own food shortfall", () => {
  const s = runDays(g(), 31)
  const e = s.provinces.e! // a cold shore: it farms less than it eats
  expect(e.shortfall).toBeGreaterThan(0)
  expect(e.shortfall).toBeLessThan(ONE)
  expect(e.stability).toBe(s.countries.north!.stability + mul(-fixed(20), e.shortfall))
  const guarded = runDays(withBuildings(g(), 'e', ['patrol_office']), 31)
  expect(guarded.provinces.e!.stability).toBe(e.stability + fixed(20))
  expect(s.provinces.d!.stability).toBe(0)
})

test('the luxuries share and a negative treasury move the target', () => {
  const guild = runDays(withBuildings(g(), 'a', ['royal_palace', 'artisan_guild']), 31)
  const share = luxuriesShare(guild.countries.north!.lastMonth)
  expect(share).toBeGreaterThan(0)
  expect(guild.countries.north!.lastStability!.causes.luxuries).toBe(mul(fixed(10), share))
  expect(
    luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(3), luxuriesWanted: fixed(4) }),
  ).toBe(750_000)
  expect(
    luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(5), luxuriesWanted: fixed(4) }),
  ).toBe(ONE)
  expect(luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(5), luxuriesWanted: 0 })).toBe(0)
  expect(luxuriesShare(null)).toBe(0)
  const broke = runDays(setStock(g(), 'north', 'gold', -fixed(1000)), 31)
  expect(broke.countries.north!.lastStability!.causes.treasury).toBe(-fixed(10))
  expect(guild.countries.north!.lastStability!.causes.treasury).toBe(0)
})
