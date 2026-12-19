import { expect, test } from 'vitest'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { colonyManpowerShare, draftablePeople, draftableShare, manpowerOf } from './manpower'
import {
  normal,
  runDays,
  setRevolt,
  setStability,
  setTaxLevel,
  testRules,
  withColonies,
  withMeter,
  withProvince,
} from './test-rules'

const rules = testRules()
const g = () => normal(newGame(rules, 1))

test('the draftable share is 5% at 50 and moves 1% per 10 points', () => {
  expect(draftableShare(rules, fixed(50))).toBe(percent(5))
  expect(draftableShare(rules, fixed(60))).toBe(percent(6))
  expect(draftableShare(rules, fixed(35))).toBe(percent(3.5))
})

test('the share stays within 1% and 10%', () => {
  expect(draftableShare(rules, 0)).toBe(percent(1))
  expect(draftableShare(rules, fixed(100))).toBe(percent(10))
})

test('manpower is the share of the people in provinces not in revolt', () => {
  // North owns a (150,000), b (100,000) and e (105,000).
  expect(manpowerOf(g(), rules, 'north')).toBe(17_750)
  expect(manpowerOf(setRevolt(g(), 'b'), rules, 'north')).toBe(12_750)
  expect(g().countries.north!.manpower).toBe(17_750)
})

test('a country with every province in revolt has no manpower', () => {
  let s = g()
  for (const key of ['a', 'b', 'e']) s = setRevolt(s, key)
  expect(manpowerOf(s, rules, 'north')).toBe(0)
})

test('manpower follows stability on the 1st, after revolts', () => {
  // Very high tax walks stability down to 48 on 1 February.
  const s = runDays(setTaxLevel(setStability(g(), 'north', fixed(50)), 'north', 'very_high'), 30)
  const feb1 = advanceDay(s, rules)
  expect(feb1.countries.north!.stability).toBe(fixed(48))
  expect(feb1.countries.north!.manpower).toBe(manpowerOf(feb1, rules, 'north'))
  expect(feb1.countries.north!.manpower).toBeLessThan(s.countries.north!.manpower)
})

test('the share is kept to hundredths of a percent', () => {
  expect(draftableShare(rules, 56_432_100)).toBe(percent(5.64))
  expect(manpowerOf(setStability(g(), 'north', 56_432_100), rules, 'north')).toBe(20_022)
})

test('a non-core province gives half its manpower', () => {
  const s = normal(newGame(rules, 1))
  const taken = withProvince(s, 'b', {
    conquest: { from: 'south', integrateOn: s.day + 1000, integration: null },
  })
  const share = draftableShare(rules, s.countries.north!.stability)
  // North's people: a 150,000, b 100,000 (half counts), e 105,000.
  expect(manpowerOf(taken, rules, 'north')).toBe(
    Math.floor(((150_000 + 50_000 + 105_000) * share) / 1_000_000),
  )
  expect(manpowerOf(taken, rules, 'north')).toBeLessThan(manpowerOf(s, rules, 'north'))
})

test('slaves give no manpower', () => {
  // b's 100,000 with 40,000 slaves drafts from 60,000: 5% of 40,000 fewer people.
  const s = withProvince(g(), 'b', { slaves: 40_000 })
  expect(manpowerOf(s, rules, 'north')).toBe(17_750 - 2_000)
})

/** `s` with a faction bonus of `amount` on `stat` for north. */
const withBonus = (s: GameState, stat: string, amount: number): GameState => ({
  ...s,
  factions: {
    ...s.factions,
    north: { ...s.factions.north!, bonuses: { ...s.factions.north!.bonuses, [stat]: amount } },
  },
})

test("a manpower bonus raises the maximum, the player's and the computer's", () => {
  const played = normal(newGame(rules, 1, 'north'))
  expect(manpowerOf(withBonus(played, 'manpower', percent(10)), rules, 'north')).toBe(19_525)
  const unplayed = g()
  expect(manpowerOf(withBonus(unplayed, 'manpower', percent(10)), rules, 'north')).toBe(19_525)
})

test("a colony's people count toward manpower by the bond, the player's and the computer's", () => {
  // North as Leon: mainland a 150,000, b 100,000, e 105,000; its colony d 150,000.
  const colonies = withColonies()
  const at = (bond: number, player = 'north') =>
    withMeter(newGame(colonies, 1, player), 'north', 'bond', fixed(bond))
  const mainland = 150_000 + 100_000 + 105_000
  expect(draftablePeople(at(60), colonies, 'north')).toBe(mainland + 90_000)
  expect(draftablePeople(at(100), colonies, 'north')).toBe(mainland + 150_000)
  expect(draftablePeople(at(0), colonies, 'north')).toBe(mainland)
  expect(draftablePeople(at(62.5), colonies, 'north')).toBe(mainland + 93_750)
  expect(colonyManpowerShare(at(62.5), colonies, 'north')).toBe(percent(62.5))
  // An AI's colonies count by its bond too; a country with no covering meter has no share.
  expect(draftablePeople(at(0, 'south'), colonies, 'north')).toBe(mainland)
  expect(colonyManpowerShare(at(60, 'south'), colonies, 'north')).toBe(percent(60))
  expect(colonyManpowerShare(g(), rules, 'north')).toBe(null)
})
