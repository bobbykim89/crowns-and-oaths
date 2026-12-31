import type { GameRules, GameState } from './game'

/**
 * `work`, done once for each state, rules and country: a state never changes, so neither does the answer. For
 * figures many forecasts ask for again while no day or month has closed to read them from.
 */
export function perState<T>(
  work: (state: GameState, rules: GameRules, country: string) => T,
): (state: GameState, rules: GameRules, country: string) => T {
  const known = new WeakMap<GameState, WeakMap<GameRules, Map<string, T>>>()
  return (state, rules, country) => {
    let byRules = known.get(state)
    if (!byRules) known.set(state, (byRules = new WeakMap()))
    let byCountry = byRules.get(rules)
    if (!byCountry) byRules.set(rules, (byCountry = new Map()))
    if (!byCountry.has(country)) byCountry.set(country, work(state, rules, country))
    return byCountry.get(country)!
  }
}
