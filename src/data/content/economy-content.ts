import {
  CLASS_IDS,
  fixed,
  percent,
  placementProblem,
  slotsAt,
  type BuildingEffects,
  type BuildingRules,
  type ClassId,
  type ConstructionRules,
  type EconomyRules,
  type Fixed,
  type GovernmentRules,
  type AdvisorRules,
  type InfrastructureRules,
  type ProvinceRules,
} from '../../sim'
import type { z } from '../zod'
import type { TerrainFile } from './load-map'
import type {
  buildingsSchema,
  economySchema,
  EffectsFile,
  governmentSchema,
  advisorsSchema,
  provincesSchema,
  scenarioSchema,
} from './schemas'

// The economy's data files, turned into the rules' millionths, and the checks that span them and the map.

type EconomyFile = z.infer<typeof economySchema>
type BuildingsFile = z.infer<typeof buildingsSchema>
type GovernmentFile = z.infer<typeof governmentSchema>
type AdvisorsFile = z.infer<typeof advisorsSchema>
type ScenarioFile = z.infer<typeof scenarioSchema>
type ProvinceEntry = z.infer<typeof provincesSchema>['provinces'][number]
type Report = (file: string, field: string | null, message: string) => void

export const ECONOMY_FILES = {
  economy: 'common/economy.json',
  buildings: 'common/buildings.json',
  government: 'common/government.json',
  advisors: 'common/advisors.json',
} as const

export function toEconomyRules(file: EconomyFile): EconomyRules {
  return {
    corruption: {
      base: percent(file.corruption.basePercent),
      cutPerInfrastructure: percent(file.corruption.cutPercentPerInfrastructure),
      max: percent(file.corruption.maxPercent),
    },
    food: {
      base: fixed(file.food.base),
      perInfrastructure: fixed(file.food.perInfrastructure),
      eatenPerPopulation: file.food.eatenPerPopulation,
      storeDays: file.food.storeDays,
    },
    harvests: file.harvests.map((h) => ({ id: h.id, bonus: percent(h.percent), chance: h.chance })),
    minerals: { perInfrastructure: fixed(file.minerals.perInfrastructure) },
    goods: { perInfrastructure: fixed(file.goods.perInfrastructure) },
    luxuries: {
      wanted: fixed(file.luxuries.wantedPerDay),
      perPopulation: file.luxuries.perPopulation,
    },
    population: {
      growth: percent(file.population.growthPercent),
      surplusBonus: percent(file.population.surplusBonusPercent),
      moveAway: percent(file.population.moveAwayPercent),
      deaths: percent(file.population.deathsPercent),
    },
    classes: {
      noblesShare: percent(file.classes.noblesPercent),
      perPopulation: file.classes.perPopulation,
      tax: {
        slaves: fixed(file.classes.taxPerMonth.slaves),
        serfs: fixed(file.classes.taxPerMonth.serfs),
        lowWage: fixed(file.classes.taxPerMonth.lowWage),
        middle: fixed(file.classes.taxPerMonth.middle),
        elites: fixed(file.classes.taxPerMonth.elites),
        nobles: fixed(file.classes.taxPerMonth.nobles),
      },
      hiring: {
        lowWage: percent(file.classes.hiringPercent.lowWage),
        middle: percent(file.classes.hiringPercent.middle),
        elites: percent(file.classes.hiringPercent.elites),
      },
      needs: {
        goods: classAmounts(file.classes.needsPerDay.goods),
        luxuries: classAmounts(file.classes.needsPerDay.luxuries),
      },
    },
    market: {
      goldShare: percent(file.market.goldPercent),
      goodsValue: fixed(file.market.goodsValue),
      luxuriesValue: fixed(file.market.luxuriesValue),
    },
    start: {
      gold: fixed(file.start.gold),
      goods: fixed(file.start.goods),
      minerals: fixed(file.start.minerals),
      equipment: fixed(file.start.equipment),
      foodDays: file.start.foodDays,
    },
  }
}

/** Each class's amount, 0 for a class the file leaves out. */
function classAmounts(file: Partial<Record<ClassId, number>>): Record<ClassId, Fixed> {
  return Object.fromEntries(CLASS_IDS.map((id) => [id, fixed(file[id] ?? 0)])) as Record<
    ClassId,
    Fixed
  >
}

/** Only the effects the file names, so `inTerrain` replaces just those. */
function toPartialEffects(file: EffectsFile): Partial<BuildingEffects> {
  const out: Partial<BuildingEffects> = {}
  if (file.taxPercent !== undefined) out.taxBonus = percent(file.taxPercent)
  if (file.corruptionCutPercent !== undefined) {
    out.corruptionCut = percent(file.corruptionCutPercent)
  }
  if (file.foodPercent !== undefined) out.foodBonus = percent(file.foodPercent)
  if (file.foodPerDay !== undefined) out.foodPerDay = fixed(file.foodPerDay)
  if (file.mineralsPercent !== undefined) out.mineralsBonus = percent(file.mineralsPercent)
  if (file.mineralsPerDay !== undefined) out.mineralsPerDay = fixed(file.mineralsPerDay)
  if (file.coalPerDay !== undefined) out.coalPerDay = fixed(file.coalPerDay)
  if (file.luxuriesPerDay !== undefined) out.luxuriesPerDay = fixed(file.luxuriesPerDay)
  if (file.localStability !== undefined) out.localStability = fixed(file.localStability)
  if (file.researchPerDay !== undefined) out.researchPerDay = fixed(file.researchPerDay)
  if (file.merchants !== undefined) out.merchants = file.merchants
  if (file.tariffPercent !== undefined) out.tariffBonus = percent(file.tariffPercent)
  if (file.tradeGrowthPercent !== undefined) out.growthBonus = percent(file.tradeGrowthPercent)
  if (file.port !== undefined) out.port = file.port
  if (file.shipyard !== undefined) out.shipyard = file.shipyard
  if (file.militaryPort !== undefined) out.militaryPort = file.militaryPort
  if (file.trainingCutPercent !== undefined) {
    out.trainingCut = {
      infantry: percent(file.trainingCutPercent.infantry ?? 0),
      cavalry: percent(file.trainingCutPercent.cavalry ?? 0),
    }
  }
  if (file.fortress !== undefined) out.fortress = { defense: percent(file.fortress.defensePercent) }
  if (file.hiringPercent !== undefined) out.hiringBonus = percent(file.hiringPercent)
  if (file.marketSharePercent !== undefined) out.marketShare = percent(file.marketSharePercent)
  if (file.plagueCutPercent !== undefined) out.plagueCut = percent(file.plagueCutPercent)
  if (file.growthPercentPerYear !== undefined) out.growth = percent(file.growthPercentPerYear)
  if (file.workshop !== undefined) {
    out.workshop = {
      mineralsPerDay: fixed(file.workshop.mineralsPerDay),
      goodsPerDay: fixed(file.workshop.goodsPerDay),
      equipmentPerDay: fixed(file.workshop.equipmentPerDay),
    }
  }
  return out
}

const NO_EFFECTS: BuildingEffects = {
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

export function toBuildingRules(file: BuildingsFile): {
  buildings: BuildingRules[]
  infrastructure: InfrastructureRules
  construction: ConstructionRules
} {
  const { infrastructure } = file
  return {
    construction: { goodsPerSpeed: fixed(file.construction.goodsPerSpeed) },
    infrastructure: {
      baseSlots: infrastructure.baseSlots,
      maxLevel: infrastructure.maxLevel,
      goldPerLevel: fixed(infrastructure.goldPerLevel),
      goodsPerLevel: fixed(infrastructure.goodsPerLevel),
      days: infrastructure.days,
    },
    buildings: file.buildings.map((b) => ({
      id: b.id,
      where: {
        capital: b.where?.capital ?? false,
        features: b.where?.features ?? [],
        anyFeatures: b.where?.anyFeatures ?? [],
        notTerrains: b.where?.notTerrains ?? [],
        notFeatures: b.where?.notFeatures ?? [],
      },
      stackable: b.stackable ?? false,
      jobs: {
        lowWage: b.jobs?.lowWage ?? 0,
        middle: b.jobs?.middle ?? 0,
        elites: b.jobs?.elites ?? 0,
      },
      effects: { ...NO_EFFECTS, ...toPartialEffects(b.effects) },
      inTerrain: Object.fromEntries(
        Object.entries(b.inTerrain ?? {}).map(([terrain, e]) => [terrain, toPartialEffects(e)]),
      ),
      cost: { gold: fixed(b.cost.gold), goods: fixed(b.cost.goods), days: b.cost.days },
      upkeepPerMonth: fixed(b.upkeepGoldPerMonth ?? 0),
    })),
  }
}

export function toGovernmentRules(file: GovernmentFile): GovernmentRules {
  const { stability } = file
  return {
    taxLevels: file.taxLevels.map((l) => ({
      id: l.id,
      tax: percent(l.taxPercent),
      stability: fixed(l.stability),
    })),
    startTaxLevel: file.startTaxLevel,
    stability: {
      base: fixed(stability.base),
      movePerMonth: fixed(stability.movePerMonth),
      luxuries: fixed(stability.luxuries),
      negativeTreasury: fixed(stability.negativeTreasury),
      foodShortage: fixed(stability.foodShortage),
      harvests: Object.fromEntries(
        Object.entries(stability.harvests).map(([id, points]) => [id, fixed(points)]),
      ),
      effectPerPoint: percent(stability.effectPercentPerPoint),
    },
    local: { foodShortfall: fixed(file.localStability.foodShortfall) },
    revolt: {
      threshold: fixed(file.revolt.threshold),
      riskPerPoint: percent(file.revolt.riskPercentPerPoint),
    },
    luxuriesTax: percent(file.luxuries.taxPercent),
    contentment: {
      happy: fixed(file.contentment.happy),
      unhappy: fixed(file.contentment.unhappy),
      happyTax: percent(file.contentment.happyTaxPercent),
    },
    manpower: {
      base: percent(file.manpower.basePercent),
      perPoint: percent(file.manpower.percentPerPoint),
      min: percent(file.manpower.minPercent),
      max: percent(file.manpower.maxPercent),
      refillMonths: file.manpower.refillMonths,
    },
  }
}

export function toAdvisorRules(file: AdvisorsFile): AdvisorRules {
  return {
    types: file.types.map((t) => ({
      id: t.id,
      stabilityPerStat: fixed(t.stabilityPerStat ?? 0),
      taxPerStat: percent(t.taxPercentPerStat ?? 0),
      corruptionCutPerStat: percent(t.corruptionCutPercentPerStat ?? 0),
      powerPerStat: percent(t.powerPercentPerStat ?? 0),
      tradePerStat: percent(t.tradePercentPerStat ?? 0),
    })),
    candidatesPerType: file.candidatesPerType,
    statChances: file.statChances,
    salaryPerStat: fixed(file.salaryPerStat),
    names: { given: file.names.given, family: file.names.family },
  }
}

/** The government may only name harvests economy.json defines. */
export function checkGovernmentFile(
  file: GovernmentFile,
  economy: EconomyFile,
  report: Report,
): void {
  const harvests = new Set(economy.harvests.map((h) => h.id))
  for (const id of Object.keys(file.stability.harvests)) {
    if (!harvests.has(id)) {
      report(ECONOMY_FILES.government, 'stability.harvests', `unknown harvest "${id}"`)
    }
  }
}

/** Each terrain's and feature's farming modifier, as a ratio. */
export function toFarming(terrain: TerrainFile): Record<string, Fixed> {
  return Object.fromEntries(
    [...terrain.terrains, ...terrain.features].map((t) => [t.id, percent(t.farming)]),
  )
}

/** Buildings may only name terrains and features terrain.json defines. */
export function checkBuildingsFile(
  file: BuildingsFile,
  terrain: TerrainFile,
  report: Report,
): void {
  const terrains = new Set(terrain.terrains.map((t) => t.id))
  const features = new Set(terrain.features.map((f) => f.id))
  file.buildings.forEach((b, i) => {
    const at = `buildings.${i}`
    for (const f of [...(b.where?.features ?? []), ...(b.where?.anyFeatures ?? [])]) {
      if (!features.has(f))
        report(ECONOMY_FILES.buildings, `${at}.where.features`, `unknown feature "${f}"`)
    }
    for (const f of b.where?.notFeatures ?? []) {
      if (!features.has(f)) {
        report(ECONOMY_FILES.buildings, `${at}.where.notFeatures`, `unknown feature "${f}"`)
      }
    }
    for (const t of b.where?.notTerrains ?? []) {
      if (!terrains.has(t)) {
        report(ECONOMY_FILES.buildings, `${at}.where.notTerrains`, `unknown terrain "${t}"`)
      }
    }
    for (const t of Object.keys(b.inTerrain ?? {})) {
      if (!terrains.has(t))
        report(ECONOMY_FILES.buildings, `${at}.inTerrain`, `unknown terrain "${t}"`)
    }
  })
}

/**
 * The scenario's population, infrastructure and buildings against the map and the building rules.
 * `land` is every land province as the rules see it (with shore), or undefined when the map couldn't be
 * traced, in which case building placement isn't checked.
 */
export function checkScenarioEconomy(
  file: string,
  scenario: ScenarioFile,
  provinces: readonly ProvinceEntry[],
  land: readonly ProvinceRules[] | undefined,
  rules: { buildings: readonly BuildingRules[]; infrastructure: InfrastructureRules } | undefined,
  report: Report,
): void {
  const kind = new Map(provinces.map((p) => [p.id, p.kind]))
  const notLand = (field: string, key: string) => {
    if (kind.get(key) === 'land') return false
    report(file, field, `"${key}" is not a land province`)
    return true
  }
  for (const key of Object.keys(scenario.population)) notLand(`population.${key}`, key)
  for (const p of provinces) {
    if (p.kind === 'land' && !Object.hasOwn(scenario.population, p.id)) {
      report(file, 'population', `land province "${p.id}" has no population`)
    }
  }
  for (const [key, level] of Object.entries(scenario.infrastructure)) {
    if (notLand(`infrastructure.${key}`, key) || !rules) continue
    if (level < 1 || level > rules.infrastructure.maxLevel) {
      report(
        file,
        `infrastructure.${key}`,
        `level ${level} is not 1 to ${rules.infrastructure.maxLevel}`,
      )
    }
  }
  if (!rules) return
  const byId = new Map(rules.buildings.map((b) => [b.id, b]))
  const landByKey = new Map(land?.map((p) => [p.key, p]))
  for (const [key, list] of Object.entries(scenario.buildings)) {
    const field = `buildings.${key}`
    if (notLand(field, key)) continue
    const seen = new Set<string>()
    for (const id of list) {
      const building = byId.get(id)
      if (!building) {
        report(file, field, `unknown building "${id}"`)
        continue
      }
      const province = landByKey.get(key)
      const capital = Object.values(scenario.capitals).includes(key)
      if (province && placementProblem(building, province, capital) !== null) {
        report(file, field, `${id} can't stand in "${key}"`)
      }
      if (!building.stackable && seen.has(id)) report(file, field, `only one ${id}`)
      seen.add(id)
    }
    const level = scenario.infrastructure[key] ?? 1
    const slots = slotsAt(rules.infrastructure, level)
    if (list.length > slots) report(file, field, `${list.length} buildings in ${slots} slots`)
  }
}
