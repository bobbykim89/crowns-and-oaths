import { expect, test } from 'vitest'
import { fixed, percent } from './fixed'
import { newGame, type GameState } from './game'
import { fallingTotal, researchPoints, startingResearch } from './research'
import {
  editDynasty,
  setRevolt,
  testRules,
  withBuildings,
  withProvince,
  withRules,
} from './test-rules'

const rules = testRules()
const start = (): GameState => newGame(rules, 1, 'north')
/** North with a university in `b` and `e`. */
const twoUniversities = (): GameState =>
  withBuildings(withBuildings(start(), 'b', ['university']), 'e', ['university'])

test('the palace gives 2 research a day', () => {
  const points = researchPoints(start(), rules, 'north')
  expect(points.palace).toBe(fixed(2))
  expect(points.universities).toEqual([])
  expect(points.total).toBe(fixed(2))
})

test('each further university gives 80% of the one before', () => {
  const points = researchPoints(twoUniversities(), rules, 'north')
  expect(points.universities).toEqual([
    { province: 'b', amount: fixed(5) },
    { province: 'e', amount: fixed(4) },
  ])
  expect(points.total).toBe(fixed(11))
  expect(fallingTotal(Array(5).fill(fixed(5)), percent(80))).toBe(fixed(16.808))
  expect(
    Math.abs(fallingTotal(Array(10).fill(fixed(5)), percent(80)) - fixed(22.315_645)),
  ).toBeLessThanOrEqual(10)
})

test('a university in revolt or occupied gives nothing', () => {
  const revolt = researchPoints(setRevolt(twoUniversities(), 'b'), rules, 'north')
  expect(revolt.universities).toEqual([{ province: 'e', amount: fixed(5) }])
  const occupied = researchPoints(
    withProvince(twoUniversities(), 'b', { occupier: 'south' }),
    rules,
    'north',
  )
  expect(occupied.universities).toEqual([{ province: 'e', amount: fixed(5) }])
})

test("a conquered province's university counts for its new owner", () => {
  const conquered = withProvince(twoUniversities(), 'b', { owner: 'south' })
  expect(researchPoints(conquered, rules, 'north').universities).toEqual([
    { province: 'e', amount: fixed(5) },
  ])
  expect(researchPoints(conquered, rules, 'south').universities).toEqual([
    { province: 'b', amount: fixed(5) },
  ])
})

test("the ruler's research trait applies to the total, and none in a regency", () => {
  const pious = editDynasty(start(), 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, trait: 'pious' },
  }))
  const points = researchPoints(pious, rules, 'north')
  expect(points.trait).toBe(percent(-15))
  expect(points.total).toBe(fixed(1.7))
  const young = editDynasty(pious, 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, born: pious.day - 365 * 5 },
  }))
  expect(researchPoints(young, rules, 'north').total).toBe(fixed(2))
})

test('the boost adds 50%', () => {
  const s = start()
  const boosted: GameState = {
    ...s,
    research: { ...s.research, north: { ...s.research.north!, boost: true } },
  }
  const points = researchPoints(boosted, rules, 'north')
  expect(points.boost).toBe(fixed(1))
  expect(points.total).toBe(fixed(3))
})

test('every country starts with its finished projects', () => {
  expect(startingResearch(rules).north).toEqual({
    finished: [],
    active: {},
    progress: {},
    pool: 0,
    boost: false,
    bonuses: {},
    unlocks: [],
  })
  const started = withRules((r) => {
    r.start.research = { north: ['crop_rotation_1', 'revision_of_succession_law'] }
  })
  const north = startingResearch(started).north!
  expect(north.finished).toEqual(['crop_rotation_1', 'revision_of_succession_law'])
  expect(north.bonuses).toEqual({ 'building.farm.efficiency': percent(10) })
  expect(north.unlocks).toEqual(['heir.daughter'])
  expect(startingResearch(started).south!.finished).toEqual([])
})
