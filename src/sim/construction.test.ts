import { expect, test } from 'vitest'
import { advanceConstruction, constructionSpeed, daysToFinish } from './construction'
import { slotsAt } from './economy-rules'
import type { Construction } from './economy-state'
import { fixed, ONE } from './fixed'
import { newGame } from './game'
import { provinceOutput } from './province-output'
import {
  normal,
  runDays,
  setConstruction,
  setRevolt,
  testRules,
  withBuildings,
  withProvince,
} from './test-rules'

const start = (key: string, c: Construction) =>
  setConstruction(normal(newGame(testRules(), 1)), key, c)

test('speed is 1 + goods a day / 10', () => {
  const g = normal(newGame(testRules(), 1))
  expect(constructionSpeed(g, testRules(), 'b')).toBe(fixed(1.1)) // level 1
  expect(constructionSpeed(g, testRules(), 'a')).toBe(fixed(1.5)) // level 5
})

test("a province's workshops speed its building, at the workshop share", () => {
  const g = withBuildings(normal(newGame(testRules(), 1)), 'b', ['workshop'])
  expect(constructionSpeed(g, testRules(), 'b')).toBe(fixed(1.6)) // 1 + 5 workshop goods at full share
  const half = {
    ...g,
    countries: { ...g.countries, north: { ...g.countries.north!, workshopShare: ONE / 2 } },
  }
  expect(constructionSpeed(half, testRules(), 'b')).toBe(fixed(1.35)) // 1 + 2.5 workshop goods
})

test('a farm in the capital finishes on day 80', () => {
  const s = start('a', { kind: 'building', building: 'farm', progress: 0 })
  expect(daysToFinish(s, testRules(), 'a', 120)).toBe(80)
  const day79 = runDays(s, 79)
  expect(day79.provinces.a!.buildings).toEqual(['royal_palace'])
  expect(day79.provinces.a!.construction).toEqual({
    kind: 'building',
    building: 'farm',
    progress: 79 * 12_500,
  })
  const day80 = runDays(s, 80)
  expect(day80.provinces.a!.buildings).toEqual(['royal_palace', 'farm'])
  expect(day80.provinces.a!.construction).toBeNull()
})

test('a mine at level 1 takes 137 days', () => {
  // 1.1 / 150 = 7,333 millionths a day; 137 days reach 1.
  const s = start('b', { kind: 'building', building: 'mine', progress: 0 })
  expect(runDays(s, 136).provinces.b!.buildings).toEqual([])
  expect(runDays(s, 137).provinces.b!.buildings).toEqual(['mine'])
})

test('raising infrastructure adds a level and a slot', () => {
  const s = start('b', { kind: 'infrastructure', progress: 0 })
  expect(runDays(s, 163).provinces.b!.infrastructure).toBe(1) // 1.1 / 180 = 6,111 a day
  const done = runDays(s, 164)
  expect(done.provinces.b!.infrastructure).toBe(2)
  expect(done.provinces.b!.construction).toBeNull()
  expect(slotsAt(testRules().infrastructure, done.provinces.b!.infrastructure)).toBe(5)
})

test('a finished building works from the next day', () => {
  const s = start('b', { kind: 'building', building: 'mine', progress: ONE - 1 })
  const next = runDays(s, 1)
  expect(next.provinces.b!.buildings).toEqual(['mine'])
  expect(provinceOutput(next, testRules(), 'b').minerals).toBe(fixed(6.5)) // 1 × 1.5 + 5
})

test('a province with nothing to build is left as it was', () => {
  const g = normal(newGame(testRules(), 1))
  expect(advanceConstruction(g, testRules()).provinces).toBe(g.provinces)
})

test('a construction pauses while its province is in revolt', () => {
  const s = setRevolt(start('b', { kind: 'building', building: 'farm', progress: 1000 }), 'b')
  expect(advanceConstruction(s, testRules()).provinces.b!.construction).toEqual({
    kind: 'building',
    building: 'farm',
    progress: 1000,
  })
})

test('an occupied province builds nothing', () => {
  const s = withProvince(start('b', { kind: 'building', building: 'farm', progress: 0 }), 'b', {
    occupier: 'south',
  })
  expect(advanceConstruction(s, testRules()).provinces.b!.construction).toEqual({
    kind: 'building',
    building: 'farm',
    progress: 0,
  })
})
