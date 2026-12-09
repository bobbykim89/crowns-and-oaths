import { expect, test } from 'vitest'
import {
  placementParams,
  placementProblem,
  type BuildingRules,
  type ProvinceRules,
} from './economy-rules'

const effects = {
  taxBonus: 0,
  corruptionCut: 0,
  foodBonus: 0,
  foodPerDay: 0,
  mineralsBonus: 0,
  mineralsPerDay: 0,
  luxuriesPerDay: 0,
  localStability: 0,
  workshop: null,
  merchants: 0,
  tariffBonus: 0,
  growthBonus: 0,
  port: false,
  trainingCut: { infantry: 0, cavalry: 0 },
}

const building = (id: string, where: Partial<BuildingRules['where']>): BuildingRules => ({
  id,
  where: { capital: false, features: [], notTerrains: [], notFeatures: [], ...where },
  stackable: false,
  effects,
  inTerrain: {},
  cost: { gold: 0, goods: 0, days: 1 },
  upkeepPerMonth: 0,
})

const province = (p: Partial<ProvinceRules>): ProvinceRules => ({
  key: 'p',
  terrain: 'plains',
  features: [],
  owner: 'north',
  region: 'west',
  capital: false,
  neighbors: [],
  waters: [],
  ...p,
})

const farm = building('farm', { notTerrains: ['desert'], notFeatures: ['shore'] })
const palace = building('royal_palace', { capital: true })
const mine = building('mine', { features: ['minerals'] })

test('a farm stands on plains', () => {
  expect(placementProblem(farm, province({}))).toBeNull()
})

test('a farm is not on a shore, and says which feature stops it', () => {
  const shore = province({ features: ['river', 'shore'] })
  expect(placementProblem(farm, shore)).toBe('ui.build.notFeature')
  expect(placementParams(farm, shore)).toEqual({ feature: 'shore' })
})

test('a farm is not in the desert', () => {
  const desert = province({ terrain: 'desert' })
  expect(placementProblem(farm, desert)).toBe('ui.build.notTerrain')
  expect(placementParams(farm, desert)).toEqual({ terrain: 'desert' })
})

test('a palace only stands in a capital', () => {
  expect(placementProblem(palace, province({}))).toBe('ui.build.needsCapital')
  expect(placementParams(palace, province({}))).toEqual({})
  expect(placementProblem(palace, province({ capital: true }))).toBeNull()
})

test('a mine needs minerals', () => {
  expect(placementProblem(mine, province({}))).toBe('ui.build.needsFeature')
  expect(placementParams(mine, province({}))).toEqual({ feature: 'minerals' })
  expect(placementProblem(mine, province({ features: ['minerals'] }))).toBeNull()
})
