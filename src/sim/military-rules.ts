import type { Fixed } from './fixed'

// The military's rules: unit types and their rosters, movement, supply, upkeep, food and refill, commanders
// and mercenaries. Read from common/units.json, common/rosters.json and common/military.json.

export const UNIT_CLASSES = [
  'base',
  'lightInfantry',
  'auxiliary',
  'heavyInfantry',
  'lightCavalry',
  'heavyCavalry',
] as const
export type UnitClass = (typeof UNIT_CLASSES)[number]

/** Classes a stable speeds up; the rest are infantry, which a barrack speeds up. */
export const CAVALRY_CLASSES: readonly UnitClass[] = ['lightCavalry', 'heavyCavalry']

export interface TerrainEffect {
  attack: Fixed
  defense: Fixed
  mobility: Fixed
}

export interface UnitRules {
  id: string
  class: UnitClass
  /** Matchup tags: infantry, light_infantry, heavy_infantry, cavalry, light_cavalry, heavy_cavalry, shock, artillery, base, armored. */
  tags: readonly string[]
  attack: Fixed
  defense: Fixed
  mobility: Fixed
  morale: Fixed
  gold: Fixed
  equipment: Fixed
  upkeepPerMonth: Fixed
  trainDays: number
  elite: boolean
  strongAgainst: readonly string[]
  weakAgainst: readonly string[]
  /** Terrain or feature ID → ratios; absent is 0. */
  terrain: Readonly<Record<string, TerrainEffect>>
  /** Archers' attack, engineers' mobility and food saving, per regiment (ratios); 0 for others. */
  auxiliary: { attack: Fixed; mobility: Fixed; food: Fixed }
  /** Null unless hired as a mercenary: its contract in days, and the most days it may run in total. */
  mercenary: { days: number; maxDays: number } | null
  /** Recruitable only with an active international route with a country of this roster (Siege Artillery: 'kush'). */
  needsRouteWithRoster: string | null
}

/** How battles are fought: the dice, power, losses and morale. */
export interface BattleRules {
  /** Multipliers for a die of 1..6, in order. */
  dice: readonly Fixed[]
  /** A side's daily loss at an even ratio, as a share of its soldiers (1.5% is 15_000). */
  loss: Fixed
  /** The power ratio for losses is held within 1/ratioLimit..ratioLimit. */
  ratioLimit: Fixed
  /** Elite regiments lose this share fewer soldiers. */
  eliteLossCut: Fixed
  /** Commander bonus per point of offense (attacking) or defense (defending). */
  commanderPerPoint: Fixed
  /** Morale penalty = −moralePenalty × (1 − morale ÷ max). */
  moralePenalty: Fixed
  matchup: { strong: Fixed; weak: Fixed }
  /** Morale points a side loses a day × enemy power ÷ own power. */
  moraleDrain: Fixed
  /** Extra morale points per enemy regiment with the tag; `days` null for every day, else only the first days. */
  moraleDamage: Readonly<Record<string, { points: Fixed; days: number | null }>>
  /** Elite and base regiments' multipliers on the extra morale damage, by their share of the side. */
  extraDamage: { elite: Fixed; base: Fixed }
  annihilate: { withinDays: number; below: Fixed }
  /** Below this share of its maximum morale an army can't attack. */
  attackMorale: Fixed
}

/** Rebels: the roster they raise, their size, and what beating them gives the province. */
export interface RebelRules {
  roster: string
  peoplePerRegiment: number
  beaten: { localStability: Fixed; months: number }
}

export interface MilitaryRules {
  /** In data order. */
  units: readonly UnitRules[]
  /** Roster ID → unit IDs in data order. */
  rosters: Readonly<Record<string, readonly string[]>>
  /** Country ID → roster ID. */
  countryRoster: Readonly<Record<string, string>>
  /** Soldiers in a full regiment. */
  regimentSize: Fixed
  movement: {
    daysBase: number
    terrainCost: Readonly<Record<string, Fixed>>
    infrastructurePerLevel: Fixed
  }
  supply: {
    base: number
    perInfrastructure: number
    ownLand: Fixed
    desert: Fixed
    coldWinter: Fixed
    winterMonths: readonly number[]
  }
  attrition: { perTenPercentOver: Fixed; desert: Fixed; perTenPercentShort: Fixed }
  /** Food an army eats a day: perDay for every perSoldiers soldiers. */
  food: { perSoldiers: number; perDay: Fixed }
  /** Attack, defense and mobility lost for each 10% of the food an army lacked. */
  shortage: { perTenPercent: Fixed }
  /** Each month a regiment refills by this share of full strength. */
  refillPerMonth: Fixed
  /** Morale regained a day, as shares of the army's maximum. */
  moraleRecovery: { friendly: Fixed; elsewhere: Fixed }
  /** Maximum morale = the regiments' weighted morale × this. */
  moraleScale: Fixed
  /** The most the auxiliaries add to an army's attack and mobility and cut from its food, as ratios. */
  auxiliaryCaps: { attack: Fixed; mobility: Fixed; food: Fixed }
  commanders: {
    candidates: number
    /** Weights of rolling 0, 1, 2… points in each stat. */
    statChances: readonly number[]
    ageMin: number
    ageMax: number
    salaryPerPoint: Fixed
    death: { base: Fixed; fromAge: number; perYear: Fixed }
    retire: { fromAge: number; chance: Fixed }
  }
  mercenaries: { costMultiplier: Fixed; upkeepMultiplier: Fixed; noticeDays: number }
  /** The roster of the countries that aren't playable. */
  minorRoster: string
  battle: BattleRules
  rebels: RebelRules
}
