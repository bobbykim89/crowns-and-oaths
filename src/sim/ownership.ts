import type { ProvinceRules } from './economy-rules'
import type { GameRules, GameState } from './game'

// Who owns each province and where each country's capital is: game state, starting from the scenario, so
// a peace or a breakaway can move them. Every rule asks here rather than the scenario.

/** The province's owner in the state; null for unowned land or an unknown key. */
export function ownerOf(state: GameState, province: string): string | null {
  return state.provinces[province]?.owner ?? null
}

/** `country`'s land provinces in the state, in map order. */
export function ownedBy(
  state: GameState,
  rules: GameRules,
  country: string,
): readonly ProvinceRules[] {
  return rules.provinces.filter((p) => state.provinces[p.key]?.owner === country)
}

/** The country's capital in the state, or null. */
export function capitalOf(state: GameState, country: string): string | null {
  return state.countries[country]?.capital ?? null
}

/** Whether `province` is its owner's capital. */
export function isCapital(state: GameState, province: string): boolean {
  const owner = ownerOf(state, province)
  return owner !== null && capitalOf(state, owner) === province
}
