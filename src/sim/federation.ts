import type { GameRules, GameState } from './game'

// The federation's membership: world state, read through `isFederation`. Leaving drops a member's implied
// pact, customs union, access and docking with every other member at once; its embassies stay.

/** The game with `country` out of the federation; nothing when it isn't a member. */
export function leaveFederation(state: GameState, _rules: GameRules, country: string): GameState {
  const federation = state.diplomacy.federation
  if (!federation.includes(country)) return state
  return {
    ...state,
    diplomacy: { ...state.diplomacy, federation: federation.filter((c) => c !== country) },
  }
}
