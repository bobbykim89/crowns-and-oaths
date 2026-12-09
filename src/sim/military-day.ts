import { mayEnter, nearestOwnProvince, stepDays } from './army-paths'
import type { GameRules, GameState } from './game'
import { placeRegiment, type Army, type Training } from './military'

// The military's day, after construction: armies left where they may no longer stand go home, armies on
// the move march a day, then regiments in training count down, and each one done joins an idle army in
// its province or forms a new one.

/**
 * Each army a day further: an army on land it may no longer enter goes at once to its nearest own
 * province; an army on the move spends a day toward the next province and enters it when its days are
 * done, or stops if that province has closed.
 */
function marchDay(state: GameState, rules: GameRules): GameState {
  let changed = false
  const armies: Record<string, Army> = {}
  for (const [id, army] of Object.entries(state.military.armies)) {
    let next = army
    if (!mayEnter(state, rules, army.country, army.province)) {
      const home = nearestOwnProvince(rules, army.country, army.province)
      if (home !== null) next = { ...army, province: home, path: [], progress: 0 }
    } else if (army.path.length > 0) {
      const to = army.path[0]!
      const progress = army.progress + 1
      if (!mayEnter(state, rules, army.country, to)) next = { ...army, path: [], progress: 0 }
      else if (progress >= stepDays(state, rules, army, to)) {
        next = { ...army, province: to, path: army.path.slice(1), progress: 0 }
      } else next = { ...army, progress }
    }
    if (next !== army) changed = true
    armies[id] = next
  }
  return changed ? { ...state, military: { ...state.military, armies } } : state
}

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
  return trainingDay(marchDay(state, rules), rules)
}
