import { expect, test } from 'vitest'
import { daysInYear, formatDate, fromDayNumber, toDayNumber, type Calendar } from './calendar'

const REAL: Calendar = {
  months: [
    ['January', 31],
    ['February', 28],
    ['March', 31],
    ['April', 30],
    ['May', 31],
    ['June', 30],
    ['July', 31],
    ['August', 31],
    ['September', 30],
    ['October', 31],
    ['November', 30],
    ['December', 31],
  ].map(([name, days]) => ({ name: name as string, days: days as number })),
}

const d = (year: number, month: number, day: number) => toDayNumber(REAL, { year, month, day })

test('day 0 is 1 January of year 1', () => {
  expect(fromDayNumber(REAL, 0)).toEqual({ year: 1, month: 1, day: 1 })
})

test('the start date round-trips', () => {
  const start = { year: 149, month: 1, day: 1 }
  expect(toDayNumber(REAL, start)).toBe(148 * 365)
  expect(fromDayNumber(REAL, toDayNumber(REAL, start))).toEqual(start)
})

test('month and year ends roll over', () => {
  expect(fromDayNumber(REAL, d(149, 1, 31) + 1)).toEqual({ year: 149, month: 2, day: 1 })
  expect(fromDayNumber(REAL, d(149, 2, 28) + 1)).toEqual({ year: 149, month: 3, day: 1 })
  expect(fromDayNumber(REAL, d(149, 12, 31) + 1)).toEqual({ year: 150, month: 1, day: 1 })
})

test('every day round-trips across several years, and far in the future', () => {
  for (let n = 148 * 365; n < 152 * 365; n++)
    expect(toDayNumber(REAL, fromDayNumber(REAL, n))).toBe(n)
  for (const year of [500, 10_000]) {
    const date = { year, month: 12, day: 31 }
    expect(fromDayNumber(REAL, toDayNumber(REAL, date))).toEqual(date)
  }
})

test('a year has 365 days', () => {
  expect(daysInYear(REAL)).toBe(365)
})

test('formats dates', () => {
  expect(formatDate(REAL, { year: 149, month: 1, day: 1 })).toBe('1 January 149')
  expect(formatDate(REAL, { year: 149, month: 3, day: 14 })).toBe('14 March 149')
})
