import type { Fixed } from './fixed'

// The economy's rules as plain data. The content loader builds them from common/economy.json,
// common/buildings.json, common/terrain.json and the scenario; tests hand in small ones.

export type StockId = 'gold' | 'food' | 'minerals' | 'equipment' | 'goods' | 'coal'

export const STOCK_IDS: readonly StockId[] = [
  'gold',
  'food',
  'minerals',
  'equipment',
  'goods',
  'coal',
]

/** The jobs a building offers: low-wage, middle-class and elite. */
export type JobClass = 'lowWage' | 'middle' | 'elites'

export const JOB_CLASSES: readonly JobClass[] = ['lowWage', 'middle', 'elites']

/** A province's classes, lowest tax first: slaves exist only where the owner's faction keeps them. */
export type ClassId = 'slaves' | 'serfs' | 'lowWage' | 'middle' | 'elites' | 'nobles'

export const CLASS_IDS: readonly ClassId[] = [
  'slaves',
  'serfs',
  'lowWage',
  'middle',
  'elites',
  'nobles',
]

export interface Harvest {
  id: string
  /** Added to farming for the year: bountiful +20% is 200_000. */
  bonus: Fixed
  /** Whole percent; every harvest's chances add up to 100. */
  chance: number
}

export interface EconomyRules {
  corruption: { base: Fixed; cutPerInfrastructure: Fixed; max: Fixed }
  /** Farming makes `base + perInfrastructure × level` a day; every `eatenPerPopulation` people eat 1 a day. */
  food: { base: Fixed; perInfrastructure: Fixed; eatenPerPopulation: number; storeDays: number }
  /** In the order the roll checks them. */
  harvests: readonly Harvest[]
  minerals: { perInfrastructure: Fixed }
  goods: { perInfrastructure: Fixed }
  /** Yearly rates. */
  population: { growth: Fixed; surplusBonus: Fixed; moveAway: Fixed; deaths: Fixed }
  /** `equipmentUpkeepMonths`: months of its armies' equipment upkeep a country starts, or wakes, with. */
  start: {
    gold: Fixed
    goods: Fixed
    minerals: Fixed
    equipment: Fixed
    equipmentUpkeepMonths: number
    foodDays: number
  }
  /**
   * Classes: nobles are `noblesShare` of the free people; each class pays `tax[class]` gold a month for every
   * `perPopulation` people; each building fills `hiring[job]` of its jobs a month.
   */
  classes: {
    noblesShare: Fixed
    perPopulation: number
    tax: Readonly<Record<ClassId, Fixed>>
    hiring: Readonly<Record<JobClass, Fixed>>
    /** What each class wants a day per `perPopulation` people. */
    needs: { goods: Readonly<Record<ClassId, Fixed>>; luxuries: Readonly<Record<ClassId, Fixed>> }
  }
  /** A market earns `goldShare` of the value of what its province consumed, at these values a unit. */
  market: { goldShare: Fixed; goodsValue: Fixed; luxuriesValue: Fixed }
}

export interface BuildingEffects {
  taxBonus: Fixed
  corruptionCut: Fixed
  foodBonus: Fixed
  foodPerDay: Fixed
  mineralsBonus: Fixed
  mineralsPerDay: Fixed
  /** Coal a day, in a province with coal. */
  coalPerDay: Fixed
  luxuriesPerDay: Fixed
  /** Points added to the province's local stability. */
  localStability: Fixed
  /** Research points it gives its country a day. */
  researchPerDay: Fixed
  workshop: { mineralsPerDay: Fixed; goodsPerDay: Fixed; equipmentPerDay: Fixed } | null
  /** An artisan guild's minerals a day, for these luxuries on top of its own. */
  guild: { mineralsPerDay: Fixed; luxuriesPerDay: Fixed } | null
  /** Merchants it gives its country. */
  merchants: number
  /** Added to its country's tariff bonus and to its routes' growth, as ratios: +20% is 200_000. */
  tariffBonus: Fixed
  growthBonus: Fixed
  /** A trading port: sea routes may start here. */
  port: boolean
  /** Ships may be built here. */
  shipyard: boolean
  /** Warships call it home and dock here. */
  militaryPort: boolean
  /** Training days cut for infantry (base, light and heavy infantry, auxiliaries) and for cavalry, as ratios. */
  trainingCut: { infantry: Fixed; cavalry: Fixed }
  /** A fortress: the defense its province's controller gets in battle there, and slower sieges. */
  fortress: { defense: Fixed } | null
  /** Its province's buildings hire × (1 + this) a month: a school's is ONE. */
  hiringBonus: Fixed
  /** The share of its province's needs served first from the national stocks: a market's is ONE. */
  marketShare: Fixed
  /** The share of plague deaths it spares in its province. */
  plagueCut: Fixed
  /** A yearly rate added to its province's population growth. */
  growth: Fixed
}

export interface BuildingRules {
  id: string
  where: {
    capital: boolean
    /** Features the province must have, every one. */
    features: readonly string[]
    /** Features of which the province must have at least one (none listed: no such need). */
    anyFeatures: readonly string[]
    notTerrains: readonly string[]
    notFeatures: readonly string[]
  }
  stackable: boolean
  /** The people it hires for each kind of job; zero for none (a building with no jobs needs no staff). */
  jobs: Readonly<Record<JobClass, number>>
  effects: BuildingEffects
  /** Effects that replace the base ones in a province of that terrain (farm and mine in mountains). */
  inTerrain: Readonly<Record<string, Partial<BuildingEffects>>>
  cost: { gold: Fixed; goods: Fixed; days: number }
  upkeepPerMonth: Fixed
}

export interface InfrastructureRules {
  /** Slots at level 1; each level above 1 adds one. */
  baseSlots: number
  maxLevel: number
  goldPerLevel: Fixed
  goodsPerLevel: Fixed
  days: number
}

export interface ConstructionRules {
  /** Every this many goods a day a province makes adds its base building speed once more. */
  goodsPerSpeed: Fixed
}

/** A land province as the rules see it. */
export interface ProvinceRules {
  key: string
  terrain: string
  /** Including "shore" when it touches a sea zone. */
  features: readonly string[]
  region: string
  /** Its land neighbours' keys: land provinces only, so sea zones and wasteland are left out. */
  neighbors: readonly string[]
  /** The bodies of water it touches, each named by its first sea zone's key in map order. */
  waters: readonly string[]
  /** The sea zones it touches, in map order. */
  seaZones: readonly string[]
  /** The luxury it has of its own: a kind's ID, or null. Its first guild makes that kind. */
  luxury: string | null
}

/** The luxuries a province may have of its own. */
export interface LuxuryRules {
  /** What the first guild in such a province makes a day of its kind, instead of a guild's plain luxuries. */
  guildPerDay: Fixed
  /** Every kind's ID, in file order. */
  kinds: readonly string[]
}

/** The building slots a province has at an infrastructure level. */
export function slotsAt(infrastructure: InfrastructureRules, level: number): number {
  return infrastructure.baseSlots + level - 1
}

/**
 * Where a building may stand, ignoring slots and limits: null, or the reason's localization key. Checked in
 * order: capital (`capital`: whether the province is its owner's capital), required features, excluded
 * terrains, excluded features.
 */
export function placementProblem(
  building: BuildingRules,
  province: ProvinceRules,
  capital: boolean,
): string | null {
  return placementCheck(building, province, capital)?.key ?? null
}

/** The parameter `placementProblem`'s reason needs: the feature or terrain that stops the building. */
export function placementParams(
  building: BuildingRules,
  province: ProvinceRules,
  capital: boolean,
): Record<string, string> {
  return placementCheck(building, province, capital)?.params ?? {}
}

function placementCheck(
  building: BuildingRules,
  province: ProvinceRules,
  capital: boolean,
): { key: string; params: Record<string, string> } | null {
  const { where } = building
  if (where.capital && !capital) return { key: 'ui.build.needsCapital', params: {} }
  const missing = where.features.find((f) => !province.features.includes(f))
  if (missing !== undefined) return { key: 'ui.build.needsFeature', params: { feature: missing } }
  if (
    where.anyFeatures.length > 0 &&
    !where.anyFeatures.some((f) => province.features.includes(f))
  ) {
    return { key: 'ui.build.needsFeature', params: { feature: where.anyFeatures[0]! } }
  }
  if (where.notTerrains.includes(province.terrain)) {
    return { key: 'ui.build.notTerrain', params: { terrain: province.terrain } }
  }
  const excluded = where.notFeatures.find((f) => province.features.includes(f))
  if (excluded !== undefined) return { key: 'ui.build.notFeature', params: { feature: excluded } }
  return null
}
