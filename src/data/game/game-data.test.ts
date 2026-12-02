import { expect, test } from 'vitest'
import calendarJson from './calendar.json'
import { gameData, parseGameData } from './game-data'
import speedsJson from './speeds.json'

test('the bundled data parses', () => {
  expect(gameData.speeds).toEqual([0.5, 1, 2, 5, 10])
  expect(gameData.rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
  expect(gameData.rules.calendar.months.map((m) => m.name)).toEqual([
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ])
})

const cal = structuredClone(calendarJson)
const spd = structuredClone(speedsJson)
const withMonth = (i: number, change: object) => ({
  ...cal,
  months: cal.months.map((m, j) => (j === i ? { ...m, ...change } : m)),
})

test.each([
  [
    '13 months',
    { ...cal, months: [...cal.months, { name: 'Extra', days: 30 }] },
    spd,
    /calendar\.json.*months/,
  ],
  ['a 32-day month', withMonth(0, { days: 32 }), spd, /calendar\.json.*days/],
  ['a 364-day year', withMonth(1, { days: 27 }), spd, /calendar\.json.*365/],
  [
    'a start date that does not exist',
    { ...cal, startDate: { year: 149, month: 2, day: 30 } },
    spd,
    /calendar\.json.*startDate/,
  ],
  ['a month without a name', withMonth(0, { name: '' }), spd, /calendar\.json.*name/],
  ['speeds out of order', cal, { daysPerSecond: [0.5, 2, 1, 5, 10] }, /speeds\.json.*increasing/],
  ['a zero speed', cal, { daysPerSecond: [0, 1, 2, 5, 10] }, /speeds\.json.*daysPerSecond/],
  ['four speeds', cal, { daysPerSecond: [1, 2, 5, 10] }, /speeds\.json.*daysPerSecond/],
])('rejects %s', (_, c, s, message) => {
  expect(() => parseGameData(c, s)).toThrow(message)
})
