import type { Refusal } from './commands'
import { hasTreaty, isFederation, relationOf, wholePoints } from './diplomacy'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'
import { declareWar } from './war-sides'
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
  if (command.type === 'declareWar') return declareProblem(state, rules, country, command.target)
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

/** Why `country` can't declare war on `target` now, or null when it can. */
function declareProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): Refusal | null {
  const problem = targetProblem(state, rules, country, target)
  if (problem !== null) return problem
  if (state.war.current !== null) return refuse('ui.war.refusal.alreadyAtWar')
  if (ownedBy(state, rules, target).length === 0) return refuse('ui.war.refusal.noLand')
  if (isFederation(rules, country, target)) return refuse('ui.war.refusal.federation')
  for (const treaty of BLOCKING_TREATIES) {
    if (hasTreaty(state, rules, treaty, country, target)) {
      return refuse('ui.war.refusal.treaty', { treaty })
    }
  }
  const { below, power } = rules.military.war.declare
  if (wholePoints(relationOf(state, country, target)) >= below) {
    return refuse('ui.war.refusal.relationship', { below: String(below) })
  }
  if (state.countries[country]!.diplomaticPower < power) return refuse('ui.war.refusal.power')
  return null
}

/** The treaties that must be broken before war. */
const BLOCKING_TREATIES = ['nonAggression', 'defensivePact', 'alliance'] as const

/** `command` applied; `warCommandRefusal` has already passed it. */
export function applyWarCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: WarCommand,
): GameState {
  if (command.type === 'declareWar') return declareWar(state, rules, country, command.target)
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
