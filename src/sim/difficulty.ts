import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'

/** The difficulty levels, easiest first, and the one a new game starts at. */
export interface DifficultyRules {
  /** Each level's change to the player's production, as a ratio (Novice +0.2, Master -0.2). */
  levels: readonly { id: string; production: Fixed }[]
  default: string
}

/** The game's difficulty change to `country`'s production: the player's level, and 0 for every other country. */
export function difficultyProduction(
  state: GameState,
  rules: GameRules,
  country: string | null,
): Fixed {
  if (country === null || country !== state.player) return 0
  return rules.difficulty.levels.find((l) => l.id === state.difficulty)?.production ?? 0
}
