import {
  bordersColony,
  colonizes,
  exploreProblem,
  nativeLand,
  nativesIn,
  settleProblem,
  siteCost,
  type SiteCost,
} from './colonization'
import type { Refusal } from './commands'
import type { CountryState } from './economy-state'
import { fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'

// The player's colonization orders: explore native land next to a colony, then settle it once explored; land
// that broke away is settled straight away by a neighbour. Each is paid at once and runs by the days.

export type ColonyCommand =
  { type: 'explore'; province: string } | { type: 'settle'; province: string }

const COLONY_COMMANDS = ['explore', 'settle'] as const

export function isColonyCommand(command: { type: string }): command is ColonyCommand {
  return (COLONY_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string): Refusal => ({ reason, params: {} })

/** What `command` costs in `province` now. */
export function colonyCommandCost(
  state: GameState,
  rules: GameRules,
  command: ColonyCommand,
): SiteCost {
  if (command.type === 'explore') return siteCost(rules, command.province, 'explore', null)
  const response = state.colonization[command.province]?.response ?? null
  return siteCost(rules, command.province, 'settle', response)
}

/** Why `country` can't give `command` now, or null when it can. */
export function colonyCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: ColonyCommand,
): Refusal | null {
  const here = state.countries[country]
  if (!here) return refuse('ui.build.notYours')
  if (command.type === 'explore') {
    const problem = exploreProblem(state, rules, country, command.province)
    if (problem !== null) return refuse(problem)
  } else if (rules.factions.colonization && !nativeLand(rules, command.province)) {
    const problem = settleProblem(state, rules, country, command.province)
    if (problem !== null) return refuse(problem)
  } else {
    const site = state.colonization[command.province]
    if (!rules.factions.colonization) return refuse('ui.colony.notLeon')
    // Native land is Leon's alone to settle, after exploring it.
    if (!colonizes(rules, country)) return refuse('ui.colony.native')
    if (!site || site.country !== country || site.stage !== 'explored') {
      return refuse('ui.colony.notExplored')
    }
    // A site no colony borders is lost tomorrow: nothing is paid for it.
    if (!bordersColony(state, rules, country, command.province)) return refuse('ui.colony.notNext')
    if (nativesIn(state, command.province)) return refuse('ui.colony.natives')
  }
  const cost = colonyCommandCost(state, rules, command)
  if (here.stock.gold < cost.gold) return refuse('ui.event.needGold')
  if (here.stock.food < cost.food) return refuse('ui.event.needFood')
  if (here.manpowerPool < fixed(cost.manpower)) return refuse('ui.colony.needManpower')
  return null
}

/** `command` applied; `colonyCommandRefusal` has already passed it. */
export function applyColonyCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: ColonyCommand,
): GameState {
  const cost = colonyCommandCost(state, rules, command)
  const here = state.countries[country]!
  const men = fixed(cost.manpower)
  const paid: CountryState = {
    ...here,
    stock: { ...here.stock, gold: here.stock.gold - cost.gold, food: here.stock.food - cost.food },
    manpowerPool: here.manpowerPool - men,
    month: {
      ...here.month,
      gold: { ...here.month.gold, colonies: here.month.gold.colonies - cost.gold },
      food: { ...here.month.food, colonies: here.month.food.colonies - cost.food },
      manpower: { ...here.month.manpower, colonies: here.month.manpower.colonies - men },
    },
  }
  const site = state.colonization[command.province]
  return {
    ...state,
    countries: { ...state.countries, [country]: paid },
    colonization: {
      ...state.colonization,
      [command.province]: {
        country,
        stage: command.type === 'explore' ? 'exploring' : 'settling',
        until: state.day + monthsToDays(rules, cost.months),
        response: site?.response ?? null,
      },
    },
  }
}
