import { expect, test } from 'vitest'
import { fixed, percent } from './fixed'
import { newGame, type GameState } from './game'
import { ONE } from './fixed'
import {
  effectsIn,
  fallingTotal,
  fortressIn,
  researchBonus,
  researchPoints,
  shipDays,
  startingResearch,
  withEfficiency,
} from './research'
import {
  editDynasty,
  setRevolt,
  testRules,
  withBuildings,
  withProvince,
  withResearchBonuses,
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

const buildingOf = (id: string) => rules.buildings.find((b) => b.id === id)!

test("efficiency multiplies a building's numbers", () => {
  expect(withEfficiency(buildingOf('farm').effects, percent(30)).foodBonus).toBe(percent(65))
  const fishing = withEfficiency(buildingOf('fishing_port').effects, percent(30))
  expect(fishing.foodPerDay).toBe(fixed(6.5))
  expect(fishing.foodBonus).toBe(percent(39))
  const workshop = withEfficiency(buildingOf('workshop').effects, percent(30)).workshop!
  expect(workshop.goodsPerDay).toBe(fixed(6.5))
  expect(workshop.equipmentPerDay).toBe(fixed(6.5))
  expect(workshop.mineralsPerDay).toBe(fixed(5))
  expect(withEfficiency(buildingOf('patrol_office').effects, percent(30)).localStability).toBe(
    fixed(26),
  )
  const palace = buildingOf('royal_palace').effects
  expect(withEfficiency(palace, percent(20)).corruptionCut).toBe(percent(60))
  expect(withEfficiency(palace, percent(20)).researchPerDay).toBe(fixed(2.4))
  expect(withEfficiency(palace, percent(150)).corruptionCut).toBe(ONE)
  expect(withEfficiency(palace, 0)).toBe(palace)
})

test("effectsIn applies the province owner's efficiency to the terrain's overlay", () => {
  const s = withResearchBonuses(start(), 'north', { 'building.farm.efficiency': percent(10) })
  const hills = rules.provinces.find((p) => p.key === 'b')!
  expect(effectsIn(s, rules, buildingOf('farm'), hills).foodBonus).toBe(percent(55))
  const southern = withProvince(s, 'b', { owner: 'south' })
  expect(effectsIn(southern, rules, buildingOf('farm'), hills).foodBonus).toBe(percent(50))
})

test("a cap clamps a stat's total", () => {
  const capped = withRules((r) => {
    r.research = { ...r.research, caps: { 'building.workshop.efficiency': percent(50) } }
  })
  const s = withResearchBonuses(newGame(capped, 1, 'north'), 'north', {
    'building.workshop.efficiency': percent(70),
  })
  expect(researchBonus(s, capped, 'north', 'building.workshop.efficiency')).toBe(percent(50))
  expect(researchBonus(s, capped, null, 'building.workshop.efficiency')).toBe(0)
})

test('Shipwright Guilds shorten a ship: a 90-day caravel at +10% takes 82', () => {
  const s = withResearchBonuses(start(), 'north', { 'shipyard.speed': percent(10) })
  expect(shipDays(s, rules, 'north', 'caravel')).toBe(82)
  expect(shipDays(start(), rules, 'north', 'caravel')).toBe(90)
})

test('Academies raise each university before the falloff', () => {
  const s = withResearchBonuses(twoUniversities(), 'north', {
    'building.university.efficiency': percent(10),
  })
  expect(researchPoints(s, rules, 'north').universities).toEqual([
    { province: 'b', amount: fixed(5.5) },
    { province: 'e', amount: fixed(4.4) },
  ])
})

test('Royal Administration raises the palace', () => {
  const s = withResearchBonuses(start(), 'north', {
    'building.royal_palace.efficiency': percent(20),
  })
  expect(researchPoints(s, rules, 'north').palace).toBe(fixed(2.4))
})

test('fortress efficiency scales its defense', () => {
  expect(withEfficiency(buildingOf('fortress').effects, percent(15)).fortress).toEqual({
    defense: percent(23),
  })
  // fortressIn: the province's fortress with its controller's efficiency.
  const s = withResearchBonuses(withBuildings(start(), 'a', ['fortress']), 'north', {
    'building.fortress.efficiency': percent(15),
  })
  expect(fortressIn(s, rules, 'a')).toEqual({
    defense: percent(23),
    efficiency: percent(15),
    staffing: ONE,
  })
  expect(fortressIn(start(), rules, 'a')).toBeNull()
})

test("a research bonus raises the points, the player's only", () => {
  const bonus = (s: GameState): GameState => ({
    ...s,
    factions: {
      ...s.factions,
      north: { ...s.factions.north!, bonuses: { research: percent(10) } },
    },
  })
  const points = researchPoints(bonus(start()), rules, 'north')
  expect(points.faction).toBe(fixed(0.2))
  expect(points.total).toBe(fixed(2.2))
  // The computer's bonus counts as the player's does.
  const other = bonus(newGame(rules, 1, 'south'))
  expect(researchPoints(other, rules, 'north').total).toBe(fixed(2.2))
})
