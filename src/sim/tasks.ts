import { applyEffects } from './event-effects'
import { NO_TARGETS } from './decisions'
import type { TaskCondition, TaskRules } from './event-rules'
import type { GameRules, GameState } from './game'
import { notify } from './succession'

// Tasks: what an event or decision sets the player to do by a deadline. Each day every open task is checked:
// met, its success effects and a notice; at its deadline unmet, its failure effects and a notice.

/** Whether the player has met `condition` today; `wait` is met only at the deadline. */
function taskMet(
  state: GameState,
  rules: GameRules,
  country: string,
  condition: TaskCondition,
  due: boolean,
): boolean {
  switch (condition.kind) {
    case 'wait':
      return due
    case 'armyIn':
      return Object.values(state.military.armies).some(
        (a) => a.country === country && state.provinces[a.province]?.owner === condition.country,
      )
    case 'dominance': {
      // The player's dominance, in any sea zone a province of the named country's touches.
      if (state.player !== country) return false
      return rules.provinces.some(
        (p) =>
          state.provinces[p.key]?.owner === condition.touching &&
          p.seaZones.some((z) => (state.navy.dominance[z] ?? 0) >= condition.atLeast),
      )
    }
  }
}

/** The task's rules; a task the rules no longer have is dropped. */
const taskRules = (rules: GameRules, id: string): TaskRules | undefined =>
  rules.events.tasks.find((t) => t.id === id)

/** The day's check of the player's open tasks, in the order started. */
export function tasksDay(state: GameState, rules: GameRules): GameState {
  const country = state.player
  if (country === null) return state
  const open = state.countries[country]?.tasks ?? []
  if (open.length === 0) return state
  let s = state
  for (const task of open) {
    const rule = taskRules(rules, task.task)
    const due = s.day >= task.until
    const met = rule !== undefined && taskMet(s, rules, country, rule.condition, due)
    if (!met && !due && rule !== undefined) continue
    const here = s.countries[country]!
    s = {
      ...s,
      countries: {
        ...s.countries,
        [country]: { ...here, tasks: here.tasks.filter((t) => t !== task) },
      },
    }
    if (rule === undefined) continue
    const effects = met ? rule.success : rule.failure
    s = applyEffects(s, rules, country, NO_TARGETS, effects, { from: 'event', id: rule.id }).state
    s = notify(s, { notice: met ? 'taskDone' : 'taskFailed', country, task: rule.id })
  }
  return s
}
