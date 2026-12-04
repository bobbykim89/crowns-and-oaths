import { expect, test } from 'vitest'
import type { Calendar } from './calendar'
import { seedDice } from './dice'
import { advanceDay, currentDate, newGame, type GameRules } from './game'

const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const calendar: Calendar = { months: LENGTHS.map((days, i) => ({ id: `m${i + 1}`, days })) }
// Task 4 replaces this with testRules(); until then the economy fields are empty.
const RULES = {
  calendar,
  startDate: { year: 149, month: 1, day: 1 },
} as unknown as GameRules

test('a new game starts on the start date with seeded dice', () => {
  const g = newGame(RULES, 42)
  expect(currentDate(g, RULES)).toEqual({ year: 149, month: 1, day: 1 })
  expect(g.dice).toEqual(seedDice(42))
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
