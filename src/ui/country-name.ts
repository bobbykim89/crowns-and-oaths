import type { Text } from '../data/localization'
import type { GameRules, GameState } from '../sim'

// A country's name and its ruler's titles: its own, or the style a decision gave it (the Kush Empire).

/** The country's name: its style's when it has one, else its own. */
export function countryName(game: GameState, text: Text, id: string): string {
  return text.t(`country.${game.countries[id]?.style?.name ?? id}.name`)
}

/** Which titles its people bear: its style's, else its government's ('none' for no ruler). */
export function rulerTitles(game: GameState, rules: GameRules, id: string): string {
  return game.countries[id]?.style?.titles ?? rules.dynasty.realms[id]?.government ?? 'none'
}
