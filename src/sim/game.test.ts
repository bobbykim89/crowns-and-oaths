import { expect, test } from 'vitest'
import { seedDice } from './dice'
import { advanceConstruction } from './construction'
import { diplomacyDay } from './diplomacy-day'
import { dynastyDay } from './dynasty-day'
import { tradeDay } from './trade-day'
import { runEconomyDay } from './economy-day'
import { rollEvents } from './event-firing'
import { advanceDay, currentDate, newGame } from './game'
import { researchDay } from './research-day'
import { testRules, withRules } from './test-rules'
import { addBuilding, classesOf, classTax, EMPTY_STAFF, fullStaff } from './classes'
import { cedeProvince } from './ownership'
import { fixed } from './fixed'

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
  const worked = researchDay(
    advanceConstruction(tradeDay(runEconomyDay(g, RULES), RULES), RULES),
    RULES,
  )
  const family = dynastyDay({ ...worked, day: g.day + 1 }, RULES)
  const expected = rollEvents(diplomacyDay(family, RULES), RULES)
  expect(advanceDay(g, RULES)).toEqual(expected)
  expect(g.chronicle).toEqual([])
})

test("hiring runs on the 1st, after the month's growth", () => {
  const rules = withRules((r) => {
    r.buildings = r.buildings.map((b) =>
      b.id === 'mine' ? { ...b, jobs: { lowWage: 10_000, middle: 0, elites: 0 } } : b,
    )
  })
  let s = newGame(rules, 1)
  for (let d = 0; d < 14; d++) s = advanceDay(s, rules)
  s = { ...s, provinces: { ...s.provinces, b: addBuilding(s.provinces.b!, 'mine') } }
  while (currentDate(s, rules).day !== 1) {
    s = advanceDay(s, rules)
    if (currentDate(s, rules).day !== 1) expect(s.provinces.b!.staff.at(-1)!.lowWage).toBe(0)
  }
  expect(s.provinces.b!.staff.at(-1)!.lowWage).toBe(2500)
})

test("a province ceded mid-month pays serfs' and nobles' tax that day and rehires on the 1st", () => {
  const rules = withRules((r) => {
    r.buildings = r.buildings.map((b) =>
      b.id === 'mine' ? { ...b, jobs: { lowWage: 10_000, middle: 0, elites: 0 } } : b,
    )
    r.economy.classes.tax.lowWage = fixed(0.05)
  })
  let s = newGame(rules, 1)
  for (let d = 0; d < 14; d++) s = advanceDay(s, rules)
  const b = s.provinces.b!
  s = {
    ...s,
    provinces: {
      ...s.provinces,
      b: {
        ...b,
        buildings: [...b.buildings, 'mine'],
        staff: [...b.staff, fullStaff(rules, 'mine', 0)],
      },
    },
  }
  const staffedTax = classTax(rules, s.provinces.b!)
  s = advanceDay(cedeProvince(s, rules, 'b', 'south'), rules)
  // The next day it is south's, its mine's workers serfs again: only serfs and nobles pay.
  const ceded = s.provinces.b!
  expect(ceded.owner).toBe('south')
  expect(ceded.staff.every((x) => x.lowWage === 0 && x.slaves === 0)).toBe(true)
  expect(classesOf(rules, ceded)).toMatchObject({ lowWage: 0, middle: 0, elites: 0 })
  expect(classTax(rules, ceded)).toBeLessThan(staffedTax)
  expect(classTax(rules, ceded)).toBe(
    classTax(rules, { ...ceded, staff: ceded.staff.map(() => EMPTY_STAFF) }),
  )
  while (currentDate(s, rules).day !== 1) {
    s = advanceDay(s, rules)
    if (currentDate(s, rules).day !== 1) expect(s.provinces.b!.staff.at(-1)!.lowWage).toBe(0)
  }
  // On the 1st its mine hires a quarter of its jobs under its new owner.
  expect(s.provinces.b!.owner).toBe('south')
  expect(s.provinces.b!.staff.at(-1)!.lowWage).toBe(2500)
})

test("each country starts with equipmentUpkeepMonths of its standing armies' upkeep", () => {
  const rules = withRules((x) => {
    x.start.armies.push({ country: 'north', province: 'a', regiments: { knight: 2, levy: 1 } })
    x.economy.start.equipmentUpkeepMonths = 24
  })
  const g = newGame(rules, 1)
  // Two knights use 15 a month each.
  expect(g.countries.north!.stock.equipment).toBe(rules.economy.start.equipment + fixed(30) * 24)
  expect(g.countries.south!.stock.equipment).toBe(rules.economy.start.equipment)
})
