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
/** What a unit's stats lean toward: a label for its tooltip and the wiki, changing no rule. */
export const UNIT_SHAPES = ['aggressive', 'defensive', 'balanced'] as const
export type UnitShape = (typeof UNIT_SHAPES)[number]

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
  /** The equipment a regiment of it uses a month (not a mercenary). */
  equipmentUpkeepPerMonth: Fixed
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
  /** Takes no landing penalty (Pirate Mercenaries). */
  landsFreely: boolean
  /** Recruited from a regiment of the province's slaves, not the manpower pool (Slave Infantry). */
  fromSlaves: boolean
  /** Countries it is ordinary for: recruited there with no mercenary contract and no gate. */
  home: readonly string[]
  /** Its stats' lean, a label only; null for none. */
  shape: UnitShape | null
  /** Hired or recruited only while the country's meter (in `region`, for a regional one) is at least `atLeast`. */
  gate: { meter: string; region: string | null; atLeast: Fixed } | null
  /** The country's meter moves by `amount` at the order, a regional one in the recruiting province's region. */
  onRecruit: { meter: string; amount: Fixed } | null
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
  /** The share of equipped regiments' attack and defense lost with none of their equipment upkeep met. */
  equipmentShortage: { strengthAtNone: Fixed }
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
  war: WarRules
}

/** War: claims, declaring, who joins, sieges, war points, peace and the cores of ceded land. */
export interface WarRules {
  /** Justifying a claim: below this relationship, for gold and diplomatic power a day, over months. */
  claims: {
    below: number
    gold: Fixed
    goldPerPoint: Fixed
    powerPerDay: Fixed
    months: number
    pointsPerMonth: number
    years: number
  }
  declare: { below: number; power: Fixed; noClaimStability: Fixed }
  joining: {
    relationshipOffset: number
    defensivePact: number
    otherSide: number
    refusedRelationship: Fixed
  }
  siege: {
    occupyDays: number
    fortressDays: number
    minDays: number
    /** By unit: the share each regiment cuts from a siege's days. */
    cut: Readonly<Record<string, Fixed>>
  }
  /**
   * A province's war-point weight: people ÷ `perPeople` × (1 + `infrastructure` × its infrastructure), plus
   * `perBuilding` for each building, × `capitalTimes` for its owner's capital, never under `min`.
   */
  weights: {
    perPeople: number
    infrastructure: Fixed
    perBuilding: Fixed
    capitalTimes: number
    min: Fixed
  }
  /**
   * War support: a country's will to fight, 0 to `start`. Each 1st at war it loses `timeLoss`,
   * `casualtyLossPerPercent` per 1% of its maximum manpower lost, and `occupationLossPerPercent` per 1% of its
   * war weight occupied (twice that above `occupationDoubleAbove`), each loss × `winningLoss` while its side
   * holds `winningAt` points or more in every war; `battle` per war battle won, minus per one lost. When its
   * last war ends it is back at `start`, and what it had lost becomes war fatigue (at most 100): −`stability`
   * stability target and −`tax` tax (a ratio) per point, fading `fade` each 1st. Peace terms open when the
   * enemy leader's support is `termsAt` or lower.
   */
  support: {
    start: Fixed
    fatigue: { stability: Fixed; tax: Fixed; fade: Fixed }
    timeLoss: Fixed
    casualtyLossPerPercent: Fixed
    occupationLossPerPercent: Fixed
    occupationDoubleAbove: Fixed
    winningAt: Fixed
    winningLoss: Fixed
    battle: Fixed
    termsAt: Fixed
  }
  battlePoints: { won: Fixed; annihilated: Fixed }
  peace: {
    opensAt: Fixed
    stalemateYears: number
    stalemateBand: Fixed
    capitulateAt: Fixed
    termYears: number
    /** After the player turns down a peace or a separate peace, the asker waits this long to ask again. */
    askAgainMonths: number
    /** Taking a province in a peace costs this many times the war points it is worth. */
    provinceCostTimes: number
  }
  terms: {
    reparations: { cost: Fixed; tax: Fixed }
    guaranteedTrade: { cost: Fixed }
    humiliation: { cost: Fixed; stability: Fixed }
    ransomPerPoint: Fixed
  }
  acceptance: { armiesStand: Fixed; armiesStandShare: Fixed; capitalHeld: Fixed }
  /** The chance a beaten army's commander is captured rather than killed. */
  capture: Fixed
  cores: {
    /**
     * Integrating a non-core: it may start `afterYears` after the province changed hands (a country's region
     * wait, `coreTimes`, replacing it there); it costs a gold per `peoplePerGold` people, at least `minGold`, and
     * takes `baseMonths` plus a month per `peoplePerMonth` people.
     */
    integration: {
      afterYears: number
      peoplePerGold: number
      minGold: number
      baseMonths: number
      peoplePerMonth: number
    }
    tax: Fixed
    manpower: Fixed
    localStability: Fixed
    /** Regions taken whole: their land becomes a core at once. */
    wholeRegions: readonly string[]
  }
  breakawayMonths: number
  /** Years of truce after a peace between the countries across its sides. */
  truceYears: number
}
