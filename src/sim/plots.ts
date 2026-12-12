import { daysInYear } from './calendar'
import type { Refusal } from './commands'
import { heirOf } from './dynasty'
import type { Plot } from './dynasty-rules'
import type { EventTargets } from './economy-state'
import { applyEffects, canMarry, conditionHolds, paymentProblem } from './event-effects'
import type { Effect, EventOption } from './event-rules'
import type { GameRules, GameState } from './game'
import { notify, snapshot } from './succession'

// The dark options: plots against a child or the ruler, run by the player's command or an event's option.
// A plot's effects act on its person; its gamble's result pops up for the player before what it caused.

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `plot` can't target `person` now, payment aside; or null. A cooldown holds back only plots with one. */
export function plotProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  plot: Plot,
  person: string,
): Refusal | null {
  const dynasty = state.countries[country]?.dynasty
  if (!dynasty) return refuse('ui.family.noDynasty')
  const found =
    plot.target === 'ruler'
      ? dynasty.ruler.id === person
      : dynasty.children.some((c) => c.id === person)
  if (!found) return refuse('ui.family.notFound')
  if (plot.target === 'ruler' && heirOf(dynasty) === null) return refuse('ui.family.noHeir')
  // Only a plot with a cooldown of its own is held back by one: the sure plots stay open.
  const until = plot.cooldownYears > 0 ? (dynasty.plotCooldowns[person] ?? 0) : 0
  if (until > state.day) {
    const years = Math.ceil((until - state.day) / daysInYear(rules.calendar))
    return refuse('ui.family.plotCooldown', { years: String(years) })
  }
  return null
}

/**
 * Payment first, then each plot effect's plotProblem, then a match offered to a ruler who no longer reigns
 * unwed: what greys an event option or a decision.
 */
export function optionProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effects: readonly Effect[],
): Refusal | null {
  const payment = paymentProblem(state, rules, country, targets, effects)
  if (payment !== null) return refuse(payment)
  for (const e of effects) {
    if (e.kind === 'marry' && !canMarry(state, country, targets))
      return refuse('ui.family.notFound')
    if (e.kind !== 'plot') continue
    const plot = rules.dynasty.plots.find((p) => p.id === e.plot)
    if (!plot) return refuse('ui.family.unknownPlot')
    const problem = plotProblem(state, rules, country, plot, targets.person ?? '')
    if (problem !== null) return problem
  }
  return null
}

/** An event option's conditions first (greyed with its `blocked` reason), then `optionProblem`. */
export function eventOptionProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  option: EventOption,
): Refusal | null {
  const held = (option.conditions ?? []).every((c) =>
    conditionHolds(state, rules, country, targets.province, c),
  )
  if (!held) return refuse(option.blocked ?? 'ui.event.blocked')
  return optionProblem(state, rules, country, targets, option.effects)
}

/**
 * Starts the cooldown, applies the effects on the person, and for the player queues a gamble's result before
 * anything it caused (a coronation after an illness). Doesn't check plotProblem.
 */
export function runPlot(
  state: GameState,
  rules: GameRules,
  country: string,
  plot: Plot,
  person: string,
): GameState {
  const here = state.countries[country]
  const dynasty = here?.dynasty
  if (!here || !dynasty) return state
  const target =
    dynasty.ruler.id === person ? dynasty.ruler : dynasty.children.find((c) => c.id === person)
  if (!target) return state
  const who = snapshot(rules, dynasty, target, state.day)
  let s = state
  if (plot.cooldownYears > 0) {
    const until = s.day + plot.cooldownYears * daysInYear(rules.calendar)
    const cooled = { ...dynasty, plotCooldowns: { ...dynasty.plotCooldowns, [person]: until } }
    s = { ...s, countries: { ...s.countries, [country]: { ...here, dynasty: cooled } } }
  }
  const at = s.player === null ? 0 : (s.countries[s.player]?.pending.length ?? 0)
  const targets: EventTargets = {
    province: null,
    building: null,
    advisorType: null,
    advisor: null,
    person,
    subject: null,
    matches: [],
  }
  const { state: after, outcome } = applyEffects(s, rules, country, targets, plot.effects, {
    from: 'dynasty',
    id: plot.id,
  })
  if (outcome === null || country !== after.player) return after
  return notify(after, { notice: 'plot', country, plot: plot.id, outcome, person: who }, at)
}
