import { daysInYear } from './calendar'
import type { Refusal } from './commands'
import type { EventTargets } from './economy-state'
import { conditionHolds, paymentProblem } from './event-effects'
import type { Decision } from './event-rules'
import type { GameRules, GameState } from './game'

// Decisions: one-off actions the player takes when their conditions are met, then waits out a cooldown.

/** For effects that name no province, building or advisor. */
export const NO_TARGETS: EventTargets = { province: null, building: null, advisorType: null }

/** Whole months, rounded up, until `day` from today. */
export function monthsUntil(rules: GameRules, today: number, day: number): number {
  return Math.ceil(((day - today) * 12) / daysInYear(rules.calendar))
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
  if (decision.who !== null && !decision.who.includes(country)) {
    return [{ reason: 'ui.decision.notYours', params: {} }]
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
  const payment = paymentProblem(state, rules, country, NO_TARGETS, decision.effects)
  if (payment !== null) problems.push({ reason: payment, params: {} })
  return problems
}

