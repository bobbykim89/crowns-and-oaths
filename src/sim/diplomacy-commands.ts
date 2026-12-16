import type { Refusal } from './commands'
import { relationOf } from './diplomacy'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { askPlayer, atWar } from './war'
import {
  breakProblem,
  breakTreaty,
  embargoProblem,
  proposalProblem,
  setEmbargo,
  signTreaty,
  targetProblem,
  type ProposedTreaty,
} from './treaties'

// The player's diplomatic actions as commands: checked, then applied at once, even while paused.

export type DiplomacyCommand =
  | { type: 'relationAction'; target: string; action: 'improve' | 'damage' | 'stop' }
  /** Offer a treaty; the target answers at once by the acceptance rule. */
  | { type: 'propose'; target: string; treaty: ProposedTreaty }
  /** Break a treaty; breaking an embassy closes it, free. */
  | { type: 'breakTreaty'; target: string; treaty: ProposedTreaty }
  | { type: 'embargo'; target: string; on: boolean }

export const DIPLOMACY_COMMANDS: readonly DiplomacyCommand['type'][] = [
  'relationAction',
  'propose',
  'breakTreaty',
  'embargo',
]

export function isDiplomacyCommand(command: { type: string }): command is DiplomacyCommand {
  return (DIPLOMACY_COMMANDS as readonly string[]).includes(command.type)
}

const HUNDRED = 100_000_000

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `country` can't give a diplomacy command now, or null when it can. */
export function diplomacyRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: DiplomacyCommand,
): Refusal | null {
  if (!state.countries[country]) return refuse('ui.build.notYours')
  if (command.type === 'propose') {
    const problem = proposalProblem(state, rules, country, command.target, command.treaty)
    if (problem !== null || command.target !== state.player) return problem
    const last = state.diplomacy.proposedToPlayer[`${country}:${command.treaty}`]
    const wait = monthsToDays(rules, rules.ai.economy.proposeToPlayerMonths)
    return last !== undefined && state.day < last + wait
      ? refuse('ui.diplomacy.askedRecently')
      : null
  }
  if (command.type === 'breakTreaty') {
    return breakProblem(state, rules, country, command.target, command.treaty)
  }
  if (command.type === 'embargo') {
    return embargoProblem(state, rules, country, command.target, command.on)
  }
  const target = targetProblem(state, rules, country, command.target)
  if (target !== null) return target
  const running = state.diplomacy.actions.find((a) => a.from === country && a.to === command.target)
  if (command.action === 'stop') return running ? null : refuse('ui.diplomacy.notRunning')
  if (atWar(state, country, command.target)) return refuse('ui.diplomacy.atWar')
  if (running?.kind === command.action) return refuse('ui.diplomacy.alreadyRunning')
  const relation = relationOf(state, country, command.target)
  if (command.action === 'improve' && relation >= HUNDRED) return refuse('ui.diplomacy.atLimit')
  if (command.action === 'damage' && relation <= 0) return refuse('ui.diplomacy.atLimit')
  return null
}

/** `command` applied; `diplomacyRefusal` has already passed it. */
export function applyDiplomacyCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: DiplomacyCommand,
): GameState {
  if (command.type === 'propose') {
    if (command.target !== state.player) {
      return signTreaty(state, rules, country, command.target, command.treaty)
    }
    // The player decides: the proposal waits as a question, and nothing is paid until it is signed.
    const proposedToPlayer = {
      ...state.diplomacy.proposedToPlayer,
      [`${country}:${command.treaty}`]: state.day,
    }
    const recorded = { ...state, diplomacy: { ...state.diplomacy, proposedToPlayer } }
    return askPlayer(recorded, { kind: 'treaty', from: country, treaty: command.treaty })
  }
  if (command.type === 'breakTreaty') {
    return breakTreaty(state, rules, country, command.target, command.treaty)
  }
  if (command.type === 'embargo') {
    return setEmbargo(state, rules, country, command.target, command.on)
  }
  const others = state.diplomacy.actions.filter(
    (a) => !(a.from === country && a.to === command.target),
  )
  const actions =
    command.action === 'stop'
      ? others
      : [...others, { from: country, to: command.target, kind: command.action }]
  return { ...state, diplomacy: { ...state.diplomacy, actions } }
}
