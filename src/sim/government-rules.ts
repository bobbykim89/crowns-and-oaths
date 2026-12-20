import type { Fixed } from './fixed'

// How the country is run: the tax level's steps, what moves stability and what it does, and when provinces
// revolt. Points of stability are Fixed (50 is 50_000_000); shares and changes are ratios (0.4% is 4_000).

/** One step of the tax level. */
export interface TaxLevel {
  id: string
  /** Its change to tax, as a ratio: +40% is 400_000. */
  tax: Fixed
  /** Its change to stability's target, in points. */
  stability: Fixed
}

export interface GovernmentRules {
  /** Lowest to highest. */
  taxLevels: readonly TaxLevel[]
  /** The level every country starts at; it changes neither tax nor stability. */
  startTaxLevel: string
  stability: {
    /** The target with no causes, and where the modifier is 0. */
    base: Fixed
    /** The most stability moves toward its target on a 1st. */
    movePerMonth: Fixed
    /** Points to the target at full luxury demand met. */
    luxuries: Fixed
    /** Points to the target while gold is below 0. */
    negativeTreasury: Fixed
    /** The push at a month with all food demand unmet. */
    foodShortage: Fixed
    /** Harvest ID → points on 1 January; absent means 0. */
    harvests: Readonly<Record<string, Fixed>>
    /** Tax, production and corruption change per point away from base (0.4% is 4_000). */
    effectPerPoint: Fixed
  }
  local: {
    /** Points at a month when a province's farming fed none of its people. */
    foodShortfall: Fixed
  }
  revolt: {
    /** Below this local stability a province may revolt; at or above it, it recovers. */
    threshold: Fixed
    /** The monthly chance per point below the threshold (0.5% is 5_000). */
    riskPerPoint: Fixed
  }
  /** Tax bonus at full luxury demand met, added to the buildings' tax bonus. */
  luxuriesTax: Fixed
  /**
   * Stability points at every person who can be happy happy, and at every person unhappy; a happy class's
   * tax bonus, as a ratio.
   */
  contentment: { happy: Fixed; unhappy: Fixed; happyTax: Fixed }
  /**
   * The share of the people a country could draft, as ratios: base at base stability, changing by perPoint
   * for each point of stability away from it, kept within min and max.
   */
  manpower: { base: Fixed; perPoint: Fixed; min: Fixed; max: Fixed; refillMonths: number }
}

/** The tax level with `id`. Throws for an unknown level: callers check first. */
export function taxLevelOf(rules: GovernmentRules, id: string): TaxLevel {
  const level = rules.taxLevels.find((l) => l.id === id)
  if (!level) throw new Error(`no tax level "${id}"`)
  return level
}
