import type { Refusal } from './commands'
import { relationOf, wholePoints } from './diplomacy'
import type { GameRules, GameState } from './game'
import { targetProblem } from './treaties'
import { atWar, claimCost, hasClaim, type PeaceTermId } from './war'

// The player's war actions as commands: checked, then applied at once, even while paused.

export type WarCommand =
  | { type: 'justifyClaim'; target: string }
  | { type: 'declareWar'; target: string }
  | { type: 'offerPeace'; provinces: readonly string[]; terms: readonly PeaceTermId[] }

export const WAR_COMMANDS: readonly WarCommand['type'][] = [
  'justifyClaim',
  'declareWar',
  'offerPeace',
]

export function isWarCommand(command: { type: string }): command is WarCommand {
  return (WAR_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `country` can't give a war command now, or null when it can. */
export function warCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: WarCommand,
): Refusal | null {
  if (!state.countries[country]) return refuse('ui.build.notYours')
  if (command.type !== 'justifyClaim') return refuse('ui.war.refusal.notYet')
  const target = targetProblem(state, rules, country, command.target)
  if (target !== null) return target
  if (atWar(state, country, command.target)) return refuse('ui.war.refusal.atWarWith')
  if (hasClaim(state, rules, country, command.target)) return refuse('ui.war.refusal.claimed')
  if (state.war.justifying !== null) return refuse('ui.war.refusal.justifying')
  const { below } = rules.military.war.claims
  if (wholePoints(relationOf(state, country, command.target)) >= below) {
    return refuse('ui.war.refusal.relationship', { below: String(below) })
  }
  const { gold } = claimCost(state, rules, country, command.target)
  if (state.countries[country]!.stock.gold < gold) return refuse('ui.war.refusal.gold')
  return null
}

/** `command` applied; `warCommandRefusal` has already passed it. */
export function applyWarCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: WarCommand,
): GameState {
  if (command.type !== 'justifyClaim') return state
  const cost = claimCost(state, rules, country, command.target)
  const here = state.countries[country]!
  return {
    ...state,
    countries: {
      ...state.countries,
      [country]: {
        ...here,
        stock: { ...here.stock, gold: here.stock.gold - cost.gold },
        month: {
          ...here.month,
          gold: { ...here.month.gold, claims: here.month.gold.claims - cost.gold },
        },
      },
    },
    war: {
      ...state.war,
      justifying: { country, on: command.target, daysLeft: cost.days },
    },
  }
}
