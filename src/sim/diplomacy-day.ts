import { fromDayNumber } from './calendar'
import {
  baselineOf,
  powerGain,
  relationOf,
  withRelationChange,
  type DiplomacyState,
  type RelationAction,
} from './diplomacy'
import { pairKey } from './diplomacy-rules'
import type { CountryState } from './economy-state'
import type { GameRules, GameState } from './game'

// A day of diplomacy: every country's power refills, then the improve and damage actions run, then on the
// 1st each relationship drifts back toward its baseline. Draws no dice.

/** The day's diplomacy for every country: the refill, the actions, then on the 1st the drift. */
export function diplomacyDay(state: GameState, rules: GameRules): GameState {
  let s = runActions(refill(state, rules), rules)
  if (fromDayNumber(rules.calendar, s.day).day === 1) s = drift(s, rules)
  return s
}

function refill(state: GameState, rules: GameRules): GameState {
  const { cap } = rules.diplomacy.power
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    const here = countries[id]
    if (!here) continue
    const gained = here.diplomaticPower + powerGain(state, rules, id).total
    countries[id] = { ...here, diplomaticPower: Math.max(0, Math.min(cap, gained)) }
  }
  return { ...state, countries }
}

/**
 * Each running action, in list order, pays its day of power and moves its relationship; one that can't pay,
 * or that reached 100 (improve) or 0 (damage), stops.
 */
function runActions(state: GameState, rules: GameRules): GameState {
  const { powerPerDay, pointsPerDay } = rules.diplomacy.action
  let s = state
  const kept: RelationAction[] = []
  for (const action of state.diplomacy.actions) {
    const here = s.countries[action.from]
    if (!here || here.diplomaticPower < powerPerDay) continue
    s = {
      ...s,
      countries: {
        ...s.countries,
        [action.from]: { ...here, diplomaticPower: here.diplomaticPower - powerPerDay },
      },
    }
    const change = action.kind === 'improve' ? pointsPerDay : -pointsPerDay
    s = withRelationChange(s, action.from, action.to, change)
    const now = relationOf(s, action.from, action.to)
    const done = action.kind === 'improve' ? now >= 100_000_000 : now <= 0
    if (!done) kept.push(action)
  }
  return { ...s, diplomacy: { ...s.diplomacy, actions: kept } }
}

/** Each pair with no improve or damage running either way moves `driftPerMonth` toward its baseline. */
function drift(state: GameState, rules: GameRules): GameState {
  const step = rules.diplomacy.driftPerMonth
  const busy = new Set(
    state.diplomacy.actions.flatMap((a) => [`${a.from}|${a.to}`, `${a.to}|${a.from}`]),
  )
  const relations: Record<string, number> = { ...state.diplomacy.relations }
  rules.countries.forEach((a, i) => {
    for (const b of rules.countries.slice(i + 1)) {
      if (busy.has(`${a}|${b}`)) continue
      const key = pairKey(a, b)
      const now = relations[key] ?? 0
      const baseline = baselineOf(state, rules, a, b)
      relations[key] =
        now > baseline ? Math.max(baseline, now - step) : Math.min(baseline, now + step)
    }
  })
  const diplomacy: DiplomacyState = { ...state.diplomacy, relations }
  return { ...state, diplomacy }
}
