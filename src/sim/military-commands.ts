import type { Refusal } from './commands'
import type { CountryState } from './economy-state'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { recruitCost, recruitProblem, trainingDays } from './military'

// The player's military as commands: recruit a regiment, cancel its training. Checked, then applied at
// once, even while paused.

export type MilitaryCommand =
  { type: 'recruit'; province: string; unit: string } | { type: 'cancelTraining'; training: string }

export const MILITARY_COMMANDS: readonly MilitaryCommand['type'][] = ['recruit', 'cancelTraining']

export function isMilitaryCommand(command: { type: string }): command is MilitaryCommand {
  return (MILITARY_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `country` can't give `command` now, or null when it can. */
export function militaryCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: MilitaryCommand,
): Refusal | null {
  switch (command.type) {
    case 'recruit':
      return recruitProblem(state, rules, country, command.province, command.unit)
    case 'cancelTraining': {
      const training = state.military.training.find((t) => t.id === command.training)
      return training?.country === country ? null : refuse('ui.military.refusal.noTraining')
    }
  }
}

/** `country` paying (sign 1) or refunded (sign −1) a regiment of `unit`, on the recruiting lines. */
function payRecruit(here: CountryState, cost: ReturnType<typeof recruitCost>, sign: 1 | -1) {
  const pay = (v: Fixed) => sign * v
  return {
    ...here,
    stock: {
      ...here.stock,
      gold: here.stock.gold - pay(cost.gold),
      equipment: here.stock.equipment - pay(cost.equipment),
    },
    manpowerPool: here.manpowerPool - pay(cost.manpower),
    month: {
      ...here.month,
      gold: { ...here.month.gold, recruiting: here.month.gold.recruiting - pay(cost.gold) },
      equipment: {
        ...here.month.equipment,
        recruiting: here.month.equipment.recruiting - pay(cost.equipment),
      },
      manpower: {
        ...here.month.manpower,
        recruiting: here.month.manpower.recruiting - pay(cost.manpower),
      },
    },
  }
}

/** `command` applied for `country`; `militaryCommandRefusal` has already passed it. */
export function applyMilitaryCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: MilitaryCommand,
): GameState {
  const here = state.countries[country]!
  switch (command.type) {
    case 'recruit': {
      const id = `training-${state.military.nextId}`
      return {
        ...state,
        countries: {
          ...state.countries,
          [country]: payRecruit(here, recruitCost(rules, command.unit), 1),
        },
        military: {
          ...state.military,
          training: [
            ...state.military.training,
            {
              id,
              country,
              province: command.province,
              unit: command.unit,
              daysLeft: trainingDays(state, rules, command.province, command.unit),
            },
          ],
          nextId: state.military.nextId + 1,
        },
      }
    }
    case 'cancelTraining': {
      const training = state.military.training.find((t) => t.id === command.training)!
      return {
        ...state,
        countries: {
          ...state.countries,
          [country]: payRecruit(here, recruitCost(rules, training.unit), -1),
        },
        military: {
          ...state.military,
          training: state.military.training.filter((t) => t.id !== command.training),
        },
      }
    }
  }
}
