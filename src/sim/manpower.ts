import type { CountryState } from './economy-state'
import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'

// Manpower: the people a country could draft, a share of the free population in its provinces not in
// revolt, set by national stability. Recruiting spends it from Phase 9; until then it is always its maximum.

/** base + (stability − stability's base) x perPoint, kept within min..max, as a ratio. */
export function draftableShare(rules: GameRules, stability: Fixed): Fixed {
  const { manpower, stability: rule } = rules.government
  const share = manpower.base + mul(stability - rule.base, manpower.perPoint)
  return Math.min(manpower.max, Math.max(manpower.min, share))
}

/** Whole people: the draftable share of the people in `country`'s provinces not in revolt, rounded down. */
export function manpowerOf(state: GameState, rules: GameRules, country: string): number {
  let people = 0
  for (const p of rules.provinces) {
    if (p.owner !== country) continue
    const here = state.provinces[p.key]!
    if (!here.revolt) people += here.population
  }
  const share = draftableShare(rules, state.countries[country]!.stability)
  return Math.floor((people * share) / ONE)
}

/** Every country's manpower, from today's stability and provinces. */
export function withManpower(state: GameState, rules: GameRules): GameState {
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    countries[id] = { ...countries[id]!, manpower: manpowerOf(state, rules, id) }
  }
  return { ...state, countries }
}
