import { expect, test } from 'vitest'
import { seedDice } from './dice'
import { advanceConstruction } from './construction'
import { diplomacyDay } from './diplomacy-day'
import { dynastyDay } from './dynasty-day'
import { runEconomyDay } from './economy-day'
import { rollEvents } from './event-firing'
import { advanceDay, currentDate, newGame } from './game'
import { researchDay } from './research-day'
import { testRules } from './test-rules'

const RULES = testRules()

test('a new game starts on the start date with seeded dice', () => {
  const g = newGame(RULES, 42)
  expect(currentDate(g, RULES)).toEqual({ year: 149, month: 1, day: 1 })
  expect(g.dice).not.toEqual(seedDice(42)) // the first year's harvests were rolled
  expect(newGame(RULES, 42).dice).toEqual(g.dice)
})

test('advanceDay moves one day and leaves its input alone', () => {
  const g = newGame(RULES, 1)
  const before = JSON.parse(JSON.stringify(g)) as unknown
  expect(currentDate(advanceDay(g, RULES), RULES)).toEqual({ year: 149, month: 1, day: 2 })
  expect(g).toEqual(before)
})

test('a year of days lands on 1 January 150', () => {
  let g = newGame(RULES, 1)
  for (let i = 0; i < 365; i++) g = advanceDay(g, RULES)
  expect(currentDate(g, RULES)).toEqual({ year: 150, month: 1, day: 1 })
})

test('the state is plain data', () => {
  const g = advanceDay(newGame(RULES, 3), RULES)
  expect(JSON.parse(JSON.stringify(g))).toEqual(g)
})

test("advanceDay runs the family, then diplomacy, after the day's economy and before the event roll", () => {
  const g = newGame(RULES, 5)
  const worked = researchDay(advanceConstruction(runEconomyDay(g, RULES), RULES), RULES)
  const family = dynastyDay({ ...worked, day: g.day + 1 }, RULES)
  const expected = rollEvents(diplomacyDay(family, RULES), RULES)
  expect(advanceDay(g, RULES)).toEqual(expected)
  expect(g.chronicle).toEqual([])
})
