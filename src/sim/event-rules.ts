import type { FreeTreaty } from './diplomacy-rules'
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
  /**
   * The country's meter in [atLeast, below): either end may be left open. A regional meter's in `region`, or
   * else the province event's region, or else its lowest; false where it has no value.
   */
  | { kind: 'meter'; meter: string; atLeast?: Fixed; below?: Fixed; region?: string }
  /** The slave share in [atLeast, below): the province event's province's, or else the country's. */
  | { kind: 'slaveShare'; atLeast?: Fixed; below?: Fixed }
  /** The event's province lies in one of the regions. */
  | { kind: 'inRegion'; in: readonly string[] }
  /** Whether the country fights in the war. */
  | { kind: 'atWar'; is: boolean }
  /** The decision was taken at least once. */
  | { kind: 'hasDecision'; decision: string }
  /** A running route to the partner: a country, every country of a faction, or null for any. */
  | { kind: 'hasRoute'; partner: string | null }
  /** Whether `country` (null: the event's own) is a member of the federation now. */
  | { kind: 'federation'; country: string | null; is: boolean }
  /** Whether the country has the flag set. */
  | { kind: 'flag'; id: string; is: boolean }
  /** The country owns every province of every listed region (`every`), or of at least one of them. */
  | { kind: 'ownsRegions'; regions: readonly string[]; every: boolean }
  /** `country` owns at least one province of `region`. */
  | { kind: 'holdsIn'; country: string; region: string }
  /** The event's province is a colony of its owner; with no province, the country holds a colony. */
  | { kind: 'colony' }
  /** The event's province's infrastructure is below the highest level. */
  | { kind: 'infrastructureBelowMax' }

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
  /** Gold itself (negative takes). */
  | { kind: 'gold'; amount: Fixed }
  | { kind: 'food'; days: number; of: 'province' | 'country' }
  /** Goods given, or taken (negative) up front. */
  | { kind: 'goods'; amount: Fixed }
  /** Equipment given, or taken (negative) up front. */
  | { kind: 'equipment'; amount: Fixed }
  | { kind: 'stability'; points: Fixed }
  | { kind: 'population'; share: Fixed }
  /**
   * A share of the slaves: negative frees them (population unchanged), positive brings that many more
   * (population grows with them). The province event's province, or else each of the country's provinces.
   */
  | { kind: 'slaves'; share: Fixed }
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
  /**
   * Moves the country's meter, held to its range; a lean replaces any running one. A regional meter moves in
   * `region`, or else the province event's region (nothing where it has no value).
   */
  | {
      kind: 'meter'
      meter: string
      amount: Fixed
      lean?: { perMonth: Fixed; months: number }
      region?: string
    }
  /** Relation with a country, or with every country of a faction. */
  | { kind: 'relation'; with: string; amount: Fixed }
  /** Relation between every pair of the federation's members. */
  | { kind: 'relation'; among: 'federation'; amount: Fixed }
  /** A treaty signed at no cost between every pair of the federation's members that lacks one. */
  | { kind: 'treaty'; treaty: FreeTreaty; among: 'federation' }
  /**
   * A war claim on a country, or on each country of a faction bordering ours (with `every`, on each one of
   * it, bordering or not), lasting as a justified one does.
   */
  | { kind: 'claim'; on: string; every?: true }
  /** A permanent faction bonus to a stat, read by `factionBonus`. */
  | { kind: 'bonus'; stat: string; amount: Fixed }
  /** The country's routes with a partner (a country, a faction, or null for any), held to 0-100. */
  | { kind: 'routeRelationship'; partner: string | null; amount: Fixed }
  /** An embargo on a country, at no power. */
  | { kind: 'embargo'; on: string }
  /** The country's flag set or cleared: a mark other conditions read, shown nowhere. */
  | { kind: 'flag'; id: string; set: boolean }
  /** Starts a task for the player, due in its months; one already open runs on unchanged. */
  | { kind: 'task'; task: string }
  /** A modifier on each province `country` owns in `region`, for `months`. */
  | {
      kind: 'regionModifier'
      country: string
      region: string
      modifier: ModifierKind
      amount: Fixed
      months: number
    }
  /** From now on the country's conquests in `region` may start integrating `years` after they are taken (0: at once). */
  | { kind: 'coreTime'; region: string; years: number }
  /** The country's provinces in `region` become cores at once. */
  | { kind: 'cores'; region: string }
  /** A notice to the player: `notice.<id>.title` and `.text`. */
  | { kind: 'notice'; id: string }
  /** The country's `meter` drifts at `percent` of its rule from now on. */
  | { kind: 'meterDrift'; meter: string; percent: Fixed }
  /** The country leaves the federation, and the meters that measured its hold there go. */
  | { kind: 'leaveFederation' }
  /** The coalition forms against the country now, if it hasn't already. */
  | { kind: 'coalition' }
  /** The country takes a new name and ruler's titles, for good. */
  | { kind: 'style'; name: string; titles: string }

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
  /**
   * War on a country at once, with a claim the effect grants and no power or relation needed; a treaty in
   * the way is broken at the breaker's cost. During a war it does nothing: the outcome `atWar`.
   */
  | { kind: 'declareWar'; on: string }
  /** The current war ends as a white peace. With no war it does nothing: the outcome `noWar`. */
  | { kind: 'forcedPeace' }
  /**
   * Raiders disguised as merchants hit a random shore province of one of `targets` (countries or factions):
   * `chance` to succeed, a third less for each of a fortress there, an army of the owner's there and a fleet
   * of the owner's in a zone the province touches. Success takes `taxMonths` of that province's tax from its
   * owner (never more than it holds), then `success`; failure moves the relationship with the owner by
   * `relation`, gives the owner a claim on the country when it falls below `claimBelow`, then `failure`.
   * The result names the province raided.
   */
  | {
      kind: 'raiders'
      targets: readonly string[]
      chance: Fixed
      taxMonths: number
      relation: Fixed
      success: RepelOutcome
      failure: RepelOutcome
      claimBelow: Fixed
    }
  /**
   * Pirates dressed as one of `targets` (countries or factions) strike the sea trade of another: the victim
   * drawn among those with a moving sea route, the disguise among the rest holding land. `chance` to succeed,
   * `convoyChance` while a convoy guards one of the victim's routes. Success moves the victim's relationship
   * with the disguise by `relation`, then `success`; failure moves the sender's with both by `exposed`, gives
   * each left below `claimBelow` a claim on the sender, then `failure`. With no victim, or no one to disguise
   * the pirates as, nothing happens.
   */
  | {
      kind: 'estrangement'
      targets: readonly string[]
      chance: Fixed
      convoyChance: Fixed
      relation: Fixed
      exposed: Fixed
      claimBelow: Fixed
      success: RepelOutcome
      failure: RepelOutcome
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
  /** While any fails the option is greyed, with `blocked` (a text key) as its reason. */
  conditions?: readonly Condition[]
  blocked?: string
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
  /** Fired once a year on a day rolled for the player, when its conditions hold that day (weight 0). */
  yearly?: true
  /**
   * What the campaign record counts it as: a plague's population losses are plague deaths; piracy's are
   * people taken by pirates, and its repels are piracy stopped.
   */
  records?: 'plague' | 'piracy'
  /** The named roll it rolls on, apart from the shared roll. */
  roll?: string
}

/**
 * What a task asks before its deadline: the player's naval dominance at `atLeast` in a sea zone touching
 * `touching`'s land; an army of the player's in `country`'s land; a level of infrastructure built in the
 * province of the event that set it; or only to wait out the months.
 */
export type TaskCondition =
  | { kind: 'dominance'; touching: string; atLeast: Fixed }
  | { kind: 'armyIn'; country: string }
  | { kind: 'wait' }
  /** A level of infrastructure built in the task's province, still the player's (lost: failed at once). */
  | { kind: 'infrastructure' }

/** A task an event or decision sets the player: met in time, `success`; at the deadline unmet, `failure`. */
export interface TaskRules {
  id: string
  months: number
  condition: TaskCondition
  success: readonly Effect[]
  failure: readonly Effect[]
}

export interface Decision {
  id: string
  /** Null: every country. */
  who: readonly string[] | null
  conditions: readonly Condition[]
  effects: readonly Effect[]
  cooldownMonths: number
  /** A committing decision: taken once, never again. */
  once?: true
}

export interface EventRules {
  /** Each country's daily chance of an event is 1 in this. */
  oneInDays: number
  /** Rolls of their own, by name: each country an event of one names rolls it daily, 1 in its `oneInDays`. */
  rolls: Readonly<Record<string, { oneInDays: number }>>
  /** A month of tax is never less than this. */
  minMonthOfTax: Fixed
  /** What a `revolt` effect adds to the province's local stability, and for how long. */
  revolt: { localStability: Fixed; months: number }
  spreadDelayDays: number
  events: readonly GameEvent[]
  tasks: readonly TaskRules[]
}
