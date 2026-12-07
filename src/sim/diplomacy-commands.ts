import type { Refusal } from './commands'
import { relationOf } from './diplomacy'
import type { GameRules, GameState } from './game'

// The player's diplomatic actions as commands: checked, then applied at once, even while paused.

export type DiplomacyCommand = {
  type: 'relationAction'
  target: string
  action: 'improve' | 'damage' | 'stop'
}

const HUNDRED = 100_000_000

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `country` can't act toward `target`: an unknown country, or itself. */
export function targetProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): Refusal | null {
  if (!rules.countries.includes(target) || !state.countries[target]) {
    return refuse('ui.diplomacy.unknownCountry')
  }
  if (target === country) return refuse('ui.diplomacy.self')
  return null
}

/** Why `country` can't give a diplomacy command now, or null when it can. */
export function diplomacyRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: DiplomacyCommand,
): Refusal | null {
  if (!state.countries[country]) return refuse('ui.build.notYours')
  const target = targetProblem(state, rules, country, command.target)
  if (target !== null) return target
  const running = state.diplomacy.actions.find((a) => a.from === country && a.to === command.target)
  if (command.action === 'stop') return running ? null : refuse('ui.diplomacy.notRunning')
  if (running?.kind === command.action) return refuse('ui.diplomacy.alreadyRunning')
  const relation = relationOf(state, country, command.target)
  if (command.action === 'improve' && relation >= HUNDRED) return refuse('ui.diplomacy.atLimit')
  if (command.action === 'damage' && relation <= 0) return refuse('ui.diplomacy.atLimit')
  return null
}

/** `command` applied; `diplomacyRefusal` has already passed it. */
export function applyDiplomacyCommand(
  state: GameState,
  country: string,
  command: DiplomacyCommand,
): GameState {
  const others = state.diplomacy.actions.filter(
    (a) => !(a.from === country && a.to === command.target),
  )
  const actions =
    command.action === 'stop'
      ? others
      : [...others, { from: country, to: command.target, kind: command.action }]
  return { ...state, diplomacy: { ...state.diplomacy, actions } }
}
