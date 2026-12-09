import type { GameRules, GameState } from './game'
import { placeRegiment, type Training } from './military'

// The military's day, after construction: regiments in training count down, and each one done joins an
// idle army in its province or forms a new one.

/** One day of training: each regiment done (its last day counted) takes the field at full strength. */
function trainingDay(state: GameState, rules: GameRules): GameState {
  if (state.military.training.length === 0) return state
  const done: Training[] = []
  const training: Training[] = []
  for (const t of state.military.training) {
    const left = t.daysLeft - 1
    if (left <= 0) done.push(t)
    else training.push({ ...t, daysLeft: left })
  }
  let next: GameState = { ...state, military: { ...state.military, training } }
  for (const t of done) {
    const id = `regiment-${next.military.nextId}`
    next = { ...next, military: { ...next.military, nextId: next.military.nextId + 1 } }
    next = placeRegiment(next, rules, t.country, t.province, {
      id,
      unit: t.unit,
      soldiers: rules.military.regimentSize,
      mercenary: null,
    })
  }
  return next
}

/** The military's day. */
export function militaryDay(state: GameState, rules: GameRules): GameState {
  return trainingDay(state, rules)
}
