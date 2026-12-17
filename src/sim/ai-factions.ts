import { profileOf, type AiProfile, type MeterTarget, type Temperament } from './ai-rules'
import { nextFloat, seedDice } from './dice'
import { ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { inAnyWar } from './war'

// The AI's faction character: the temperament each country is given at the start, and the band it steers its
// faction meter to.

/** Mixed into the game's seed for the temperaments' own dice, so rolling them moves none of the game's. */
const TEMPERAMENT_DICE = 0x5eed7e3a

/**
 * `state` with a temperament for every country but the player whose profile has them, in country order, each
 * picked by its chances from dice of their own seeded from `seed`. With the AI off, `state` as it was.
 */
export function rollTemperaments(state: GameState, rules: GameRules, seed: number): GameState {
  if (!state.ai) return state
  let dice = seedDice(seed ^ TEMPERAMENT_DICE)
  const factions = { ...state.factions }
  for (const country of rules.countries) {
    if (country === state.player || factions[country] === undefined) continue
    const kinds = profileOf(rules, country).habits.temperament?.kinds
    if (!kinds || kinds.length === 0) continue
    const [roll, next] = nextFloat(dice)
    dice = next
    let running = 0
    let chosen = kinds[kinds.length - 1]!
    for (const kind of kinds) {
      running += kind.chance
      if (roll * ONE < running) {
        chosen = kind
        break
      }
    }
    factions[country] = { ...factions[country], temperament: chosen.id }
  }
  return { ...state, factions }
}

/** `country`'s temperament, or null: the player's, or one whose profile has none. */
export function temperamentOf(
  state: GameState,
  rules: GameRules,
  country: string,
): Temperament | null {
  const id = state.factions[country]?.temperament
  if (id === undefined) return null
  return profileOf(rules, country).habits.temperament?.kinds.find((k) => k.id === id) ?? null
}

/** Whom `country` declares war on: its temperament's rule, else its profile's. */
export function attacksOf(
  state: GameState,
  rules: GameRules,
  country: string,
): AiProfile['attacks'] {
  return temperamentOf(state, rules, country)?.attacks ?? profileOf(rules, country).attacks
}

/** The band `country` steers `target`'s meter to now: its war band while it fights a war, if it has one. */
export function meterTargetOf(
  state: GameState,
  country: string,
  target: MeterTarget,
): { min: Fixed; max: Fixed } {
  if (target.war && inAnyWar(state, country)) return { min: target.war.min, max: target.war.max }
  return { min: target.min, max: target.max }
}
