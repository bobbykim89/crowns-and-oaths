import type { GameRules, GameState } from './game'
import { armiesAtSea } from './landings'
import {
  atMoraleShare,
  inBattle,
  mobilized,
  moraleShare,
  REBELS,
  unitOf,
  type Army,
} from './military'
import { applyMilitaryCommand, returnToPool, withArmies } from './military-commands'
import { notify } from './succession'

// Mobilization: base units (militia, levies and the like) are raised only while their country fights a war or
// faces a great revolt. Each day a country so called up is listed; once it is neither, its base regiments go
// home and its base training is cancelled. A regiment whose army is in a battle or at sea waits for it to be
// free, and the country stays listed until none is left.

/** Whether `unit` is a base unit (class base). */
const isBase = (rules: GameRules, unit: string) => unitOf(rules, unit).class === 'base'

/** The day's call-ups and sending home, for every country (not the rebels). */
export function demobilizeDay(state: GameState, rules: GameRules): GameState {
  let s = state
  const listed = new Set(state.military.mobilized)
  for (const country of Object.keys(state.countries)) {
    if (country === REBELS) continue
    if (mobilized(state, country)) {
      listed.add(country)
      continue
    }
    if (!listed.has(country)) continue
    const sent = sendHome(s, rules, country)
    s = sent.state
    if (sent.left === 0) listed.delete(country)
    if (sent.regiments > 0 && country === s.player) {
      s = notify(s, { notice: 'wentHome', country, regiments: sent.regiments })
    }
  }
  const mobilizedNow = [...listed]
  const same =
    mobilizedNow.length === state.military.mobilized.length &&
    mobilizedNow.every((c, i) => c === state.military.mobilized[i])
  return same && s === state
    ? state
    : { ...s, military: { ...s.military, mobilized: mobilizedNow } }
}

/**
 * `country`'s base regiments in training cancelled (Cancel's refund) and those in armies free to go (not in a
 * battle, not at sea) disbanded; how many went, and how many base regiments are left waiting.
 */
function sendHome(
  state: GameState,
  rules: GameRules,
  country: string,
): { state: GameState; regiments: number; left: number } {
  let s = state
  let regiments = 0
  for (const t of state.military.training) {
    if (t.country !== country || !isBase(rules, t.unit)) continue
    s = applyMilitaryCommand(s, rules, country, { type: 'cancelTraining', training: t.id })
    regiments++
  }
  const atSea = armiesAtSea(s)
  let left = 0
  for (const army of Object.values(s.military.armies)) {
    if (army.country !== country) continue
    const home = army.regiments.filter((r) => !r.mercenary && isBase(rules, r.unit))
    if (home.length === 0) continue
    if (inBattle(s, army.id) || atSea.has(army.id)) {
      left += home.length
      continue
    }
    const kept = army.regiments.filter((r) => !home.includes(r))
    // Slave Infantry's soldiers never came from the pool and don't go back to it.
    const soldiers = home
      .filter((r) => !unitOf(rules, r.unit).fromSlaves)
      .reduce((sum, r) => sum + r.soldiers, 0)
    const next: Army | null =
      kept.length === 0
        ? null
        : atMoraleShare(rules, { ...army, regiments: kept }, moraleShare(rules, army))
    s = returnToPool(withArmies(s, { [army.id]: next }), country, soldiers)
    regiments += home.length
  }
  return { state: s, regiments, left }
}
