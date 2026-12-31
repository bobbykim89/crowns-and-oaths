import type { BuildingEffects, BuildingRules } from './economy-rules'
import type { Fixed } from './fixed'
import { SHIP_TYPES } from './navy-rules'

// Research: projects in four categories whose effects name a stat and an amount, or an unlock. The stat
// registry below is every stat a formula asks research for; a stat in data that isn't here is a load error,
// so no project can change something nothing reads. A new kind of effect is a registry entry and its hook.

/** The research categories, in the panel's tab order. */
export const RESEARCH_CATEGORIES = ['production', 'military', 'government', 'commerce'] as const
export type ResearchCategory = (typeof RESEARCH_CATEGORIES)[number]

/** A percent stat's amounts are ratios (+10% is 100_000); an add stat's are amounts. */
export type StatKind = 'percent' | 'add'

/** Every stat research can change, besides building efficiency (see `statKind`). */
export const RESEARCH_STATS: Readonly<Record<string, StatKind>> = {
  /** A shipyard's speed: a new ship order takes its days ÷ (1 + this). */
  'shipyard.speed': 'percent',
  /** An army's attack and defense, in a battle's bracket beside its ruler's trait. */
  'army.attack': 'percent',
  'army.defense': 'percent',
  /** A recruit's training days, beside its barrack's or stable's cut (research's is negative). */
  'army.trainingTime': 'percent',
  /** The regiments a province supplies: the limit × (1 + this), before the floor. */
  'army.supplyLimit': 'percent',
  /** Warships a military port holds: the rules' capacity + this, in whole ships. */
  'militaryPort.capacity': 'add',
  /** A warship's monthly gold × (1 + this). */
  'warship.upkeep': 'percent',
  /** A refit's equipment × (1 + this). */
  'refit.equipment': 'percent',
  /** A route abroad's gold's worth a month, for its owner: × (1 + this). */
  'trade.capacity': 'percent',
  /** The same for a domestic route. */
  'trade.domesticCapacity': 'percent',
  /** A country's tariffs on every route: beside the guild in its trade bonus. */
  'trade.tariffs': 'percent',
  /** Its tariffs again on a route that sails today. */
  'seaTrade.tariffs': 'percent',
  /** A sea route's relationship growth, for its owner: beside the guild's growth. */
  'seaTrade.growth': 'percent',
}

/** Everything research can unlock. */
export const RESEARCH_UNLOCKS = ['heir.daughter', 'ship.galleon'] as const
export type ResearchUnlock = (typeof RESEARCH_UNLOCKS)[number]

/**
 * The building effects a formula scales by the building's efficiency: a building takes efficiency only when
 * every number it has is one of these (the workshop's goods and equipment, never its minerals; a fortress's
 * defense, and with it the days its siege takes).
 */
export const EFFICIENCY_EFFECTS = [
  'taxBonus',
  'corruptionCut',
  'foodBonus',
  'foodPerDay',
  'mineralsBonus',
  'mineralsPerDay',
  'coalPerDay',
  'luxuriesPerDay',
  'localStability',
  'researchPerDay',
  'workshop',
  'guild',
  'fortress',
] as const satisfies readonly (keyof BuildingEffects)[]

/** The stat of a building's efficiency. */
export function efficiencyStat(building: string): string {
  return `building.${building}.efficiency`
}

/** Whether one set of effects has a number no formula scales by efficiency (so it may take none). */
function unhooked(effects: Partial<BuildingEffects>): boolean {
  const hooked: readonly string[] = EFFICIENCY_EFFECTS
  return Object.entries(effects).some(([kind, value]) => {
    if (hooked.includes(kind)) return false
    if (typeof value === 'number') return value !== 0
    if (value !== null && typeof value === 'object') {
      return Object.values(value).some((v) => typeof v === 'number' && v !== 0)
    }
    return false
  })
}

/** Whether one set of effects has a number efficiency scales. */
function hasHooked(effects: Partial<BuildingEffects>): boolean {
  return EFFICIENCY_EFFECTS.some((kind) => {
    const value = effects[kind]
    if (typeof value === 'number') return value !== 0
    return value !== null && value !== undefined
  })
}

/** Whether `building` takes efficiency: it has a number, and every number it has is hooked. */
export function takesEfficiency(building: BuildingRules): boolean {
  const all = [building.effects, ...Object.values(building.inTerrain)]
  return all.some(hasHooked) && !all.some(unhooked)
}

/** What a stat's kind is checked against: the pack's buildings and unit ids. */
export interface StatContext {
  buildings: readonly BuildingRules[]
  units: readonly string[]
}

/** The stat of the share a unit cuts from a siege's days. */
export function siegeCutStat(unit: string): string {
  return `siege.cut.${unit}`
}

/** The stat of a ship type's attack. */
export function shipAttackStat(type: string): string {
  return `ship.${type}.attack`
}

/** The stat of the merchants a building gives. */
export function merchantsStat(building: string): string {
  return `building.${building}.merchants`
}

/** Whether a building gives merchants, in its effects or a terrain's. */
function givesMerchants(building: BuildingRules): boolean {
  return [building.effects, ...Object.values(building.inTerrain)].some(
    (e) => (e.merchants ?? 0) !== 0,
  )
}

/** A stat's kind, or null when no formula reads it. */
export function statKind(stat: string, known: StatContext): StatKind | null {
  if (Object.hasOwn(RESEARCH_STATS, stat)) return RESEARCH_STATS[stat]!
  if (known.units.some((u) => siegeCutStat(u) === stat)) return 'percent'
  if (SHIP_TYPES.some((t) => shipAttackStat(t) === stat)) return 'percent'
  const building = known.buildings.find((b) => efficiencyStat(b.id) === stat)
  if (building) return takesEfficiency(building) ? 'percent' : null
  const merchants = known.buildings.find((b) => merchantsStat(b.id) === stat)
  return merchants && givesMerchants(merchants) ? 'add' : null
}

export type ResearchEffect =
  { kind: 'stat'; stat: string; amount: Fixed } | { kind: 'unlock'; unlock: ResearchUnlock }

export interface ResearchProject {
  id: string
  category: ResearchCategory
  /** Its line (`crop_rotation` for `crop_rotation_2`); null for a single project. */
  line: string | null
  /** Its level in its line, from 1; 1 for a single project. */
  level: number
  cost: Fixed
  effects: readonly ResearchEffect[]
  /** Every project that must be finished first. */
  requires: readonly string[]
  /** The only countries that see it; null for everyone. */
  countries: readonly string[] | null
}

export interface ResearchRules {
  /** Every project, lines' levels first in data order, then the singles. */
  projects: readonly ResearchProject[]
  /** A stat's total is clamped to its cap, when it has one. */
  caps: Readonly<Record<string, Fixed>>
  /** Research the boost adds, as a ratio. */
  boost: Fixed
  /** Gold each extra point the boost adds costs. */
  goldPerBoostedPoint: Fixed
  /** Each further research building gives this share of the one before, as a ratio. */
  furtherUniversity: Fixed
}
