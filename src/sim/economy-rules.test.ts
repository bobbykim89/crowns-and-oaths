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
  coalPerDay: 0,
  luxuriesPerDay: 0,
  localStability: 0,
  researchPerDay: 0,
  workshop: null,
  guild: null,
  merchants: 0,
  tariffBonus: 0,
  growthBonus: 0,
  port: false,
  shipyard: false,
  militaryPort: false,
  trainingCut: { infantry: 0, cavalry: 0 },
  fortress: null,
  hiringBonus: 0,
  marketShare: 0,
  plagueCut: 0,
  growth: 0,
}

const building = (id: string, where: Partial<BuildingRules['where']>): BuildingRules => ({
  id,
  where: {
    capital: false,
    features: [],
    anyFeatures: [],
    notTerrains: [],
    notFeatures: [],
    ...where,
  },
  stackable: false,
  jobs: { lowWage: 0, middle: 0, elites: 0 },
  effects,
  inTerrain: {},
  cost: { gold: 0, goods: 0, days: 1 },
  upkeepPerMonth: 0,
})

const province = (p: Partial<ProvinceRules>): ProvinceRules => ({
  key: 'p',
  terrain: 'plains',
  features: [],
  region: 'west',
  neighbors: [],
  waters: [],
  seaZones: [],
  luxury: null,
  ...p,
})

const farm = building('farm', { notTerrains: ['desert'], notFeatures: ['shore'] })
const palace = building('royal_palace', { capital: true })
const mine = building('mine', { anyFeatures: ['minerals', 'coal'] })

test('a farm stands on plains', () => {
  expect(placementProblem(farm, province({}), false)).toBeNull()
})

test('a farm is not on a shore, and says which feature stops it', () => {
  const shore = province({ features: ['river', 'shore'] })
  expect(placementProblem(farm, shore, false)).toBe('ui.build.notFeature')
  expect(placementParams(farm, shore, false)).toEqual({ feature: 'shore' })
})

test('a farm is not in the desert', () => {
  const desert = province({ terrain: 'desert' })
  expect(placementProblem(farm, desert, false)).toBe('ui.build.notTerrain')
  expect(placementParams(farm, desert, false)).toEqual({ terrain: 'desert' })
})

test('a palace only stands in a capital', () => {
  expect(placementProblem(palace, province({}), false)).toBe('ui.build.needsCapital')
  expect(placementParams(palace, province({}), false)).toEqual({})
  expect(placementProblem(palace, province({}), true)).toBeNull()
})

test('a mine needs minerals or coal', () => {
  expect(placementProblem(mine, province({}), false)).toBe('ui.build.needsFeature')
  expect(placementParams(mine, province({}), false)).toEqual({ feature: 'minerals' })
  expect(placementProblem(mine, province({ features: ['minerals'] }), false)).toBeNull()
  expect(placementProblem(mine, province({ features: ['coal'] }), false)).toBeNull()
})
