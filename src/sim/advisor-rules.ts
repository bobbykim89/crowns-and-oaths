import type { Fixed } from './fixed'

// The advisors a country may hire: their posts, what each point of skill does, what they cost, and the
// names candidates are drawn from.

/** One advisor post. Every effect is per point of the advisor's stat; 0 where the post has none. */
export interface AdvisorType {
  id: string
  /** Points to stability's target. */
  stabilityPerStat: Fixed
  /** Added to the tax bonus, as a ratio: +2% is 20_000. */
  taxPerStat: Fixed
  /** Cuts the corruption rate, as a ratio: 4% is 40_000. */
  corruptionCutPerStat: Fixed
  /** Added to the diplomatic power refill, as a ratio: +4% is 40_000. */
  powerPerStat: Fixed
  /** Added to the trade bonus, as a ratio: +4% is 40_000. */
  tradePerStat: Fixed
}

export interface AdvisorRules {
  /** In data order: the order candidates are rolled and posts are shown. */
  types: readonly AdvisorType[]
  candidatesPerType: number
  /** The chance of stat 1, 2, … in percent, adding up to 100: a stat is its index + 1. */
  statChances: readonly number[]
  /** Gold a month per point of stat. */
  salaryPerStat: Fixed
  /** Name IDs; their text is `advisorName.given.<id>` and `advisorName.family.<id>`. */
  names: { given: readonly string[]; family: readonly string[] }
}
