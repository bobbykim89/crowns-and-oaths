import { expect, test } from 'vitest'
import { coloniesOf, isColony } from './faction-rules'
import { fixed, percent } from './fixed'
import { newGame, type GameState } from './game'
import { factionBonus, provinceFactionLines } from './meters'
import { cedeProvince } from './ownership'
import { withColonies, withMeter } from './test-rules'

const rules = withColonies()

/** North (Leon, the player) with its bond at `bond`. */
function leon(bond: number, player: string | null = 'north'): GameState {
  return withMeter(newGame(rules, 1, player), 'north', 'bond', fixed(bond))
}

/** `s` with g settled by north as a colony. */
function settled(s: GameState): GameState {
  return {
    ...s,
    provinces: { ...s.provinces, g: { ...s.provinces.g!, owner: 'north', colony: true } },
  }
}

test('a colony is a province of a covered region, or one its owner settled', () => {
  const s = leon(60)
  expect(coloniesOf(s, rules, 'north')).toEqual(['d'])
  expect(isColony(s, rules, 'd')).toBe(true)
  expect(isColony(s, rules, 'a')).toBe(false)
  expect(isColony(s, rules, 'g')).toBe(false)
  const more = settled(s)
  expect(isColony(more, rules, 'g')).toBe(true)
  expect(coloniesOf(more, rules, 'north')).toEqual(['d', 'g'])
})

test("a covered region's province is no colony of a country with no covering meter", () => {
  const s = cedeProvince(leon(60), rules, 'd', 'south')
  expect(isColony(s, rules, 'd')).toBe(false)
  expect(coloniesOf(s, rules, 'south')).toEqual([])
})

test('a settled colony that changes hands is ordinary land, even back with its settler', () => {
  const lost = cedeProvince(settled(leon(60)), rules, 'g', 'south')
  expect(lost.provinces.g!.colony).toBeUndefined()
  const back = cedeProvince(cedeProvince(lost, rules, 'g', 'north'), rules, 'd', 'south')
  expect(isColony(back, rules, 'g')).toBe(false)
  const regained = cedeProvince(back, rules, 'd', 'north')
  expect(isColony(regained, rules, 'd')).toBe(true)
})

test("the bond's bands reach only the colonies", () => {
  const s = leon(100)
  expect(provinceFactionLines(s, rules, 'd', 'production')).toEqual([
    { meter: 'bond', amount: percent(25) },
  ])
  expect(provinceFactionLines(s, rules, 'd', 'luxuries')).toEqual([
    { meter: 'bond', amount: percent(25) },
  ])
  expect(provinceFactionLines(s, rules, 'a', 'production')).toEqual([])
  expect(factionBonus(s, rules, 'north', 'production')).toBe(0)
})

test('the bond slides from +10% at 50 to +25% at 100, and gives nothing from 20 to 49', () => {
  const at = (bond: number) => provinceFactionLines(leon(bond), rules, 'd', 'production')
  expect(at(50)).toEqual([{ meter: 'bond', amount: percent(10) }])
  expect(at(75)).toEqual([{ meter: 'bond', amount: percent(17.5) }])
  expect(at(100)).toEqual([{ meter: 'bond', amount: percent(25) }])
  expect(at(49)).toEqual([])
  expect(at(20)).toEqual([])
})

test("an AI's bond gives nothing", () => {
  expect(provinceFactionLines(leon(100, 'south'), rules, 'd', 'production')).toEqual([])
})
