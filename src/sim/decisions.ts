import { daysInYear } from './calendar'
import type { Refusal } from './commands'
import type { EventTargets } from './economy-state'
import { conditionHolds } from './event-effects'
import type { Decision } from './event-rules'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { optionProblem } from './plots'
import { whoMatches } from './faction-rules'

// Decisions: one-off actions the player takes when their conditions are met, then waits out a cooldown.

/** For effects that name no province, building or advisor. */
export const NO_TARGETS: EventTargets = {
  province: null,
  building: null,
  advisorType: null,
  advisor: null,
  person: null,
  subject: null,
  matches: [],
}

/**
 * Whole months until `day` from today, rounded up: the fewest months whose days (as `monthsToDays` counts
 * them) reach it, so a modifier set for 6 months reads 6 months left.
 */
export function monthsUntil(rules: GameRules, today: number, day: number): number {
  const days = day - today
  if (days <= 0) return 0
  let months = Math.floor((days * 12) / daysInYear(rules.calendar))
  while (monthsToDays(rules, months) < days) months++
  return months
}

/** Why `country` can't take `decision` now, each unmet reason in order, or [] when it can. */
export function decisionProblems(
  state: GameState,
  rules: GameRules,
  country: string,
  decision: Decision,
): Refusal[] {
  const here = state.countries[country]
  if (!here) return [{ reason: 'ui.build.notYours', params: {} }]
  if (!whoMatches(rules, decision.who, country)) {
    return [{ reason: 'ui.decision.notYours', params: {} }]
  }
  if (decision.once && Object.hasOwn(here.decisions, decision.id)) {
    return [{ reason: 'ui.decision.taken', params: {} }]
  }
  const problems: Refusal[] = []
  const until = here.decisions[decision.id] ?? 0
  if (until > state.day) {
    problems.push({
      reason: 'ui.decision.cooldown',
      params: { months: String(monthsUntil(rules, state.day, until)) },
    })
  }
  if (!decision.conditions.every((c) => conditionHolds(state, rules, country, null, c))) {
    problems.push({ reason: 'ui.decision.conditions', params: {} })
  }
  const payment = optionProblem(state, rules, country, NO_TARGETS, decision.effects)
  if (payment !== null) problems.push(payment)
  return problems
}
