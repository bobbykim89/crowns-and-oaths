import type { Fixed } from './fixed'

// Diplomacy's tuning values: diplomatic power, the relationship's drift and actions, the treaties, the
// acceptance rule's factors and the price of breaking a treaty. Plus every pair's starting relationship.

export const TREATY_KINDS = [
  'embassy',
  'nonAggression',
  'defensivePact',
  'customsUnion',
  'alliance',
  'royalMarriage',
] as const
export type TreatyKind = (typeof TREATY_KINDS)[number]

/** The two-way treaties an effect can sign for free. */
export const FREE_TREATIES = ['nonAggression', 'defensivePact', 'customsUnion', 'alliance'] as const
export type FreeTreaty = (typeof FREE_TREATIES)[number]

export type Attitude = 'friendly' | 'neutral' | 'hostile'

export interface TreatyRules {
  /** Diplomatic power, paid when accepted. */
  cost: Fixed
  /** Whole points the relationship is measured against in the acceptance total. */
  threshold: number
  needsEmbassy: boolean
  /** How long it lasts; null for until broken. */
  years: number | null
}

export interface DiplomacyRules {
  /** `perEmbassy` is a ratio of `perDay`: 5% is 50_000. */
  power: { cap: Fixed; start: Fixed; perDay: Fixed; perEmbassy: Fixed }
  /** Points a month a relationship moves back toward its baseline. */
  driftPerMonth: Fixed
  /** Improve and damage: the power they take and the points they move, each day. */
  action: { powerPerDay: Fixed; pointsPerDay: Fixed }
  /** One-time actions with a country one has an embassy with cost this much less, as a ratio. */
  embassyDiscount: Fixed
  treaties: Readonly<Record<TreatyKind, TreatyRules>>
  /** A customs union breaks on the 1st when the relationship's whole points are below this. */
  customsUnionBreaksBelow: number
  /** Points added to a pair's baseline while a royal marriage stands. */
  royalMarriageBaseline: Fixed
  /** An embargo needs the relationship's whole points below `below`. */
  embargo: { cost: Fixed; below: number }
  /**
   * An insult: `cost` power for `points` off the relationship at once; the insulted country can't improve
   * with the insulter for `blockMonths`, and the insulter can't insult it again for `againMonths`.
   */
  insult: { cost: Fixed; points: Fixed; blockMonths: number; againMonths: number }
  /**
   * Relationship changes for breaking a treaty: with the partner, and with every other country; a country in
   * `byCountry` pays its own price with the partner.
   */
  breaking: {
    partner: Fixed
    others: Fixed
    byCountry: Readonly<Record<string, { partner: Fixed }>>
  }
  /** The acceptance rule's factors, in whole points. */
  acceptance: {
    attitude: Readonly<Record<Attitude, number>>
    proposerEmbassy: number
    targetEmbassy: number
    federation: number
    empireAlliance: number
    perAlliance: number
    embargoed: number
  }
}

/** Two country IDs sorted, joined by "|": the same from either side. */
export type PairKey = string

export function pairKey(a: string, b: string): PairKey {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

export interface StartRelations {
  /** Every pair of different countries. */
  value: Readonly<Record<PairKey, Fixed>>
  attitude: Readonly<Record<PairKey, Attitude>>
  /** The Northern Federation's members, in rules order; empty for none. */
  federation: readonly string[]
}
