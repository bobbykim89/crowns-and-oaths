import type { Effect } from './event-rules'
import type { Fixed } from './fixed'

// The royal families as data: who has a ruler, the names each culture gives, the traits and their odds, and
// the chances of death and birth. Points are Fixed (5 is 5_000_000); shares and chances are ratios (2% is
// 20_000). Ages are whole years.

export type GovernmentKind = 'kingdom' | 'empire' | 'duchy' | 'chiefdom' | 'order' | 'none'
export const GOVERNMENT_KINDS: readonly GovernmentKind[] = [
  'kingdom',
  'empire',
  'duchy',
  'chiefdom',
  'order',
  'none',
]

export type Sex = 'male' | 'female'

/** Trait effects whose systems arrive in later phases: shown, greyed, but not applied. */
export const LATER_TRAIT_EFFECTS = ['research'] as const
export type LaterTraitEffect = (typeof LATER_TRAIT_EFFECTS)[number]

export interface Trait {
  id: string
  /** Its odds at birth, as a ratio: 1 in 11 is 90_909. */
  chance: Fixed
  /** Points to the stability target. */
  stability: Fixed
  /** Points added to the corruption rate before the clamp, as a ratio: +5 points is 50_000. */
  corruption: Fixed
  /** Added to production beside stability's modifier, as a ratio: +10% is 100_000. */
  production: Fixed
  /** Added to the diplomatic power refill, as a ratio: +20% is 200_000. */
  diplomacy: Fixed
  /** Added to the trade bonus, as a ratio: +15% is 150_000. */
  trade: Fixed
  /** Added to a side's power in battle when attacking, and when defending, as ratios: +10% is 100_000. */
  attack: Fixed
  defense: Fixed
  /** Effects whose systems arrive later, as ratios; shown greyed. Absent means none. */
  later: Readonly<Partial<Record<LaterTraitEffect, Fixed>>>
}

export interface Realm {
  government: GovernmentKind
  /** Null only for a country with no ruler. */
  culture: string | null
}

export interface StartPerson {
  given: string
  sex: Sex
  age: number
}

export interface StartDynasty {
  house: string | null
  successionLaw: boolean
  /** A null trait is rolled each new game. */
  ruler: StartPerson & { regnal: number; trait: string | null }
  /** The spouse is the ruler's opposite sex; null for a widowed ruler or an order. */
  spouse: { given: string; age: number } | null
  /** Eldest first. */
  children: readonly StartPerson[]
}

/** A dark option against a child or the ruler: its effects act on that person. */
export interface Plot {
  id: string
  target: 'child' | 'ruler'
  /** Years before the same person can be targeted again, counted from the try; 0 for none. */
  cooldownYears: number
  /** Never another plot. */
  effects: readonly Effect[]
}

export interface DynastyRules {
  /** Every country's government and culture. */
  realms: Readonly<Record<string, Realm>>
  /** Culture → given-name IDs by sex; their text is `name.given.<id>`. */
  cultures: Readonly<Record<string, Readonly<Record<Sex, readonly string[]>>>>
  /** In data order: the order a roll walks them. */
  traits: readonly Trait[]
  /** Yearly death chance from each age on, ascending, the first from 0. */
  death: readonly { from: number; chance: Fixed }[]
  /** Yearly death chance under adulthood, in place of `death`. */
  childDeath: Fixed
  /** A ruler with a spouse has a child with this yearly chance while the mother is within the ages. */
  birth: { chance: Fixed; motherFrom: number; motherTo: number }
  /** The age a child's trait shows. */
  revealAge: number
  adultAge: number
  /** Points to the target while the ruler is under adultAge, in place of the trait's effects. */
  regencyStability: Fixed
  /** No heir: a relative aged within `age` takes the throne, and the target takes this for some months. */
  crisis: { stabilityTarget: Fixed; months: number; age: readonly [number, number] }
  /** An order's new Grand Master is elected within these ages. */
  electionAge: readonly [number, number]
  /** Stability pushes for naming an heir out of primogeniture. */
  heirCost: { passOver: Fixed; daughter: Fixed }
  /** Countries whose coronations pop up for every player. */
  announced: readonly string[]
  /** The most entries the chronicle keeps. */
  chronicleLength: number
  /** The player's dark options, in the order the family section shows them. */
  plots: readonly Plot[]
  /**
   * A single ruler of adult age gets `event` (a country event of weight 0) `delayMonths` after a spouse's
   * death, and again `retryMonths` after declining; it names `matches` candidates aged within `age`.
   */
  marriage: {
    event: string
    delayMonths: number
    retryMonths: number
    age: readonly [number, number]
    matches: number
  }
  /** The heir turning revealAge with one of `traits` fires `event` (a country event of weight 0). */
  natureShows: { event: string; traits: readonly string[] }
}
