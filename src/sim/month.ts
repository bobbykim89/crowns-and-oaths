import { nextFloat } from './dice'
import type { GameRules, GameState } from './game'

// What happens when the calendar turns: the harvest roll each 1 January.

/** Rolls every country's harvest for the year, in country order, with the game's dice. */
export function rollHarvests(state: GameState, rules: GameRules): GameState {
  let dice = state.dice
  const countries = { ...state.countries }
  for (const id of rules.countries) {
    const [roll, next] = nextFloat(dice)
    dice = next
    const target = roll * 100
    let running = 0
    const harvests = rules.economy.harvests
    let chosen = harvests[harvests.length - 1]!
    for (const h of harvests) {
      running += h.chance
      if (target < running) {
        chosen = h
        break
      }
    }
    countries[id] = { ...countries[id]!, harvest: chosen.id }
  }
  return { ...state, dice, countries }
}
