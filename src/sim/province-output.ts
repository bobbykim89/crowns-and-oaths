import type { BuildingEffects } from './economy-rules'
import { eatenBy } from './economy-state'
import { mul, ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'

// One province's day: the single source of every economy number, for the daily step and the UI alike.
// Each step rounds as it goes, in the order the spec writes the formulas.

export interface ProvinceOutput {
  /** Tax before corruption, and what corruption takes (≤ 0): the treasury gets tax + corruption. */
  tax: Fixed
  corruption: Fixed
  corruptionRate: Fixed
  farming: Fixed
  /** What its own people eat (≥ 0). */
  eaten: Fixed
  minerals: Fixed
  /** Goods from infrastructure; workshops are counted nationally. */
  goods: Fixed
  /** Workshop buildings here. */
  workshops: number
  /** What its workshops need and make in a day at full share, each by its own (terrain) recipe. */
  workshop: { minerals: Fixed; goods: Fixed; equipment: Fixed }
  luxuries: Fixed
  luxuriesWanted: Fixed
  /** What its buildings cost to keep in a day (≥ 0): their monthly upkeep, summed, over 30 days. */
  upkeep: Fixed
  /** Farming, step by step: each later part is the change that step made, so they add up to `farming`. */
  farmingParts: { base: Fixed; terrain: Fixed; buildings: Fixed; harvest: Fixed; flat: Fixed }
}

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

/** What a province makes and eats in a day, at today's state. */
export function provinceOutput(state: GameState, rules: GameRules, key: string): ProvinceOutput {
  const province = rules.provinces.find((p) => p.key === key)
  const here = state.provinces[key]
  if (!province || !here) throw new Error(`no land province "${key}"`)
  const { economy } = rules
  const level = here.infrastructure

  // Building effects, each overlaid with its terrain's replacements, summed by kind.
  let taxBonus = 0
  let foodBonus = 0
  let foodPerDay = 0
  let mineralsBonus = 0
  let mineralsPerDay = 0
  let luxuries = 0
  let workshops = 0
  let upkeepPerMonth = 0
  const workshop = { minerals: 0, goods: 0, equipment: 0 }
  const cuts: Fixed[] = []
  for (const id of here.buildings) {
    const building = rules.buildings.find((b) => b.id === id)
    if (!building) continue
    const e: BuildingEffects = { ...building.effects, ...building.inTerrain[province.terrain] }
    taxBonus += e.taxBonus
    foodBonus += e.foodBonus
    foodPerDay += e.foodPerDay
    mineralsBonus += e.mineralsBonus
    mineralsPerDay += e.mineralsPerDay
    luxuries += e.luxuriesPerDay
    if (e.workshop) {
      workshops++
      workshop.minerals += e.workshop.mineralsPerDay
      workshop.goods += e.workshop.goodsPerDay
      workshop.equipment += e.workshop.equipmentPerDay
    }
    if (e.corruptionCut !== 0) cuts.push(e.corruptionCut)
    upkeepPerMonth += building.upkeepPerMonth
  }

  const monthlyTax = roundDiv(here.population * economy.tax.gold, economy.tax.perPopulation)
  const tax = mul(roundDiv(monthlyTax, 30), ONE + taxBonus)

  let rate = economy.corruption.base
  for (const cut of cuts) rate = mul(rate, ONE - cut)
  rate = mul(rate, Math.max(0, ONE - economy.corruption.cutPerInfrastructure * (level - 1)))
  const corruptionRate = clamp(rate, 0, economy.corruption.max)
  const corruption = -mul(tax, corruptionRate)

  const terrainMod = clamp(
    [province.terrain, ...province.features].reduce((sum, id) => sum + (rules.farming[id] ?? 0), 0),
    -ONE,
    ONE,
  )
  const harvestId = province.owner === null ? null : state.countries[province.owner]?.harvest
  const harvestBonus = economy.harvests.find((h) => h.id === harvestId)?.bonus ?? 0
  const base = economy.food.base + economy.food.perInfrastructure * level
  const afterTerrain = mul(base, ONE + terrainMod)
  const afterBuildings = mul(afterTerrain, ONE + foodBonus)
  const afterHarvest = mul(afterBuildings, ONE + harvestBonus)
  const farming = afterHarvest + foodPerDay

  const minerals = province.features.includes('minerals')
    ? mul(economy.minerals.perInfrastructure * level, ONE + mineralsBonus) + mineralsPerDay
    : 0

  return {
    tax,
    corruption,
    corruptionRate,
    farming,
    eaten: eatenBy(here.population, rules),
    minerals,
    goods: economy.goods.perInfrastructure * level,
    workshops,
    workshop,
    luxuries,
    luxuriesWanted: roundDiv(
      here.population * economy.luxuries.wanted,
      economy.luxuries.perPopulation,
    ),
    upkeep: roundDiv(upkeepPerMonth, 30),
    farmingParts: {
      base,
      terrain: afterTerrain - base,
      buildings: afterBuildings - afterTerrain,
      harvest: afterHarvest - afterBuildings,
      flat: foodPerDay,
    },
  }
}
