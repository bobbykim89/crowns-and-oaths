import type { CountryState } from './economy-state'
import { nextFloat, type DiceState } from './dice'
import { roundDiv, type Fixed } from './fixed'
import { isDormant } from './faction-rules'
import type { GameRules, GameState } from './game'

// Advisors: each country may fill one post of each type from that type's candidates, rolled with the game's
// dice on the start date and every 1 January.

/** A candidate or a hired advisor. Its ID names the roll it came from, so it's never reused. */
export interface Advisor {
  id: string
  /** Its post's type ID. */
  type: string
  /** Name IDs, from the rules' name lists. */
  given: string
  family: string
  /** Skill, 1 to the length of the stat chances. */
  stat: number
}

/** A stat from the chances table: stat = index + 1. */
function rollStat(dice: DiceState, chances: readonly number[]): [number, DiceState] {
  const [roll, next] = nextFloat(dice)
  const target = roll * 100
  let running = 0
  for (let i = 0; i < chances.length; i++) {
    running += chances[i]!
    if (target < running) return [i + 1, next]
  }
  return [chances.length, next]
}

/** One of `list`, picked with the dice. */
function rollPick(dice: DiceState, list: readonly string[]): [string, DiceState] {
  const [roll, next] = nextFloat(dice)
  return [list[Math.floor(roll * list.length)]!, next]
}

/**
 * Every country's candidates replaced with new ones: countries in rules order, types in data order, each
 * candidate's stat, given name and family name in that order. Hired advisors stay; dormant countries roll none.
 */
export function rollCandidates(state: GameState, rules: GameRules): GameState {
  const { advisors } = rules
  let dice = state.dice
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    // A sleeping country has no court to fill: it rolls at the first new year after it wakes.
    if (isDormant(state, rules, id)) continue
    const candidates: Record<string, Advisor[]> = {}
    for (const type of advisors.types) {
      const list: Advisor[] = []
      for (let i = 1; i <= advisors.candidatesPerType; i++) {
        let stat: number, given: string, family: string
        ;[stat, dice] = rollStat(dice, advisors.statChances)
        ;[given, dice] = rollPick(dice, advisors.names.given)
        ;[family, dice] = rollPick(dice, advisors.names.family)
        list.push({ id: `${type.id}-${state.day}-${i}`, type: type.id, given, family, stat })
      }
      candidates[type.id] = list
    }
    countries[id] = { ...countries[id]!, candidates }
  }
  return { ...state, dice, countries }
}

/** The country's candidate with `id`, or undefined. */
export function findCandidate(country: CountryState, id: string): Advisor | undefined {
  for (const list of Object.values(country.candidates)) {
    const found = list.find((a) => a.id === id)
    if (found) return found
  }
  return undefined
}

/** What a country's hired advisors add, summed: each type's effects per stat x its advisor's stat. */
export function advisorEffects(
  rules: GameRules,
  country: CountryState,
): { stability: Fixed; tax: Fixed; corruptionCut: Fixed; power: Fixed; trade: Fixed } {
  const sum = { stability: 0, tax: 0, corruptionCut: 0, power: 0, trade: 0 }
  for (const type of rules.advisors.types) {
    const advisor = country.advisors[type.id]
    if (!advisor) continue
    sum.stability += type.stabilityPerStat * advisor.stat
    sum.tax += type.taxPerStat * advisor.stat
    sum.corruptionCut += type.corruptionCutPerStat * advisor.stat
    sum.power += type.powerPerStat * advisor.stat
    sum.trade += type.tradePerStat * advisor.stat
  }
  return sum
}

/** Gold a day for every hired advisor (≥ 0): each one's monthly salary over 30 days. */
export function dailySalaries(rules: GameRules, country: CountryState): Fixed {
  let total = 0
  for (const advisor of Object.values(country.advisors)) {
    total += roundDiv(rules.advisors.salaryPerStat * advisor.stat, 30)
  }
  return total
}
