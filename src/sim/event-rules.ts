import type { Fixed } from './fixed'

// Events and decisions as data: what must hold for one to happen, and what each choice does. The kinds are a
// fixed set the rules know; new events are new data, not new code. Points are Fixed (5 is 5_000_000); shares
// and chances are ratios (3% is 30_000).

export type Condition =
  | { kind: 'stabilityBelow'; points: Fixed }
  | { kind: 'stabilityAtLeast'; points: Fixed }
  | { kind: 'taxLevelAtLeast'; level: string }
  | { kind: 'taxLevelAtMost'; level: string }
  | { kind: 'harvest'; in: readonly string[] }
  /** Last month's corruption as a share of last month's tax. */
  | { kind: 'corruptionAtLeast'; share: Fixed }
  | { kind: 'hasAdvisor' }
  /** Today's month number, 1-12. */
  | { kind: 'months'; in: readonly number[] }
  | { kind: 'localStabilityBelow'; points: Fixed }
  /** Null: any building. */
  | { kind: 'hasBuilding'; in: readonly string[] | null }
  | { kind: 'foodShortfall' }
  /** The country is the player's. */
  | { kind: 'isPlayer' }
  /** The event's province has the shore feature. */
  | { kind: 'shore' }
  | { kind: 'anyOf'; conditions: readonly Condition[] }

export const MODIFIER_KINDS = [
  'stabilityTarget',
  'localStability',
  'tax',
  'farming',
  'corruption',
] as const
export type ModifierKind = (typeof MODIFIER_KINDS)[number]

/** The effects a gamble's outcome may have: anything but another gamble. */
export type PlainEffect =
  /** Months of tax (negative takes). */
  | { kind: 'gold'; months: Fixed }
  /** A share of the event's building's gold price (negative takes). */
  | { kind: 'gold'; buildingShare: Fixed }
  | { kind: 'food'; days: number; of: 'province' | 'country' }
  | { kind: 'stability'; points: Fixed }
  | { kind: 'population'; share: Fixed }
  /** Amount in points for stabilityTarget, localStability and corruption; a ratio for tax and farming. */
  | {
      kind: 'modifier'
      modifier: ModifierKind
      amount: Fixed
      months: number
      on: 'country' | 'province'
    }
  | { kind: 'taxLevel'; steps: number }
  | { kind: 'revolt' }
  | { kind: 'loseBuilding' }
  /** Chance plus perInfrastructure per level above 1, halved by `halvedBy`, never below min. */
  | { kind: 'spread'; chance: Fixed; perInfrastructure: Fixed; halvedBy: string | null; min: Fixed }
  | { kind: 'advisorLeaves' }
  /** The targeted person leaves the family for good; the ruler leaving abdicates. */
  | { kind: 'leaveFamily' }
  /** The targeted person dies. */
  | { kind: 'dies' }
  /** Weds the ruler named in the targets' person to the targets' match at this index. */
  | { kind: 'marry'; match: number }

export type Effect =
  | PlainEffect
  | { kind: 'gamble'; outcomes: readonly GambleOutcome[] }
  /** Runs a plot on the targeted person: never inside a gamble or another plot. */
  | { kind: 'plot'; plot: string }
  /**
   * Pirates land on the event's province: `repelled` happens with chance `perProtection` for each protection
   * (a fortress there, an army of the country there, its dominance at `dominance` or more in a zone the
   * province touches), otherwise `raided`.
   */
  | {
      kind: 'repel'
      perProtection: Fixed
      dominance: Fixed
      repelled: RepelOutcome
      raided: RepelOutcome
    }

export interface RepelOutcome {
  id: string
  effects: readonly PlainEffect[]
}

export interface GambleOutcome {
  id: string
  chance: Fixed
  effects: readonly PlainEffect[]
}

export interface EventOption {
  id: string
  effects: readonly Effect[]
}

export interface GameEvent {
  id: string
  scope: 'country' | 'province'
  /** Null: every country. */
  who: readonly string[] | null
  conditions: readonly Condition[]
  weight: number
  cooldownMonths: number
  options: readonly EventOption[]
  /** The option other countries take. */
  defaultOption: string
}

export interface Decision {
  id: string
  /** Null: every country. */
  who: readonly string[] | null
  conditions: readonly Condition[]
  effects: readonly Effect[]
  cooldownMonths: number
}

export interface EventRules {
  /** Each country's daily chance of an event is 1 in this. */
  oneInDays: number
  /** A month of tax is never less than this. */
  minMonthOfTax: Fixed
  /** What a `revolt` effect adds to the province's local stability, and for how long. */
  revolt: { localStability: Fixed; months: number }
  spreadDelayDays: number
  events: readonly GameEvent[]
}
