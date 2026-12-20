import type { Refusal } from './commands'
import type { Integration } from './economy-state'
import { addGold } from './economy-state'
import { fixed, ONE } from './fixed'
import { heritageBonus } from './heritage-rules'
import type { GameRules, GameState } from './game'
import { daysInYear } from './calendar'
import { monthsToDays } from './modifiers'
import { notify } from './succession'

// Integration: a non-core made a core of its owner for gold and months, some years after it changed hands.
// The gold is paid at the start and never refunded; each day the province is neither occupied nor in
// revolt counts towards the months.

export type IntegrationCommand =
  { type: 'integrateProvince'; province: string } | { type: 'cancelIntegration'; province: string }

const INTEGRATION_COMMANDS = ['integrateProvince', 'cancelIntegration'] as const

export function isIntegrationCommand(command: { type: string }): command is IntegrationCommand {
  return (INTEGRATION_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason: `ui.integration.refusal.${reason}`,
  params,
})

/**
 * What integrating `province` costs its owner now: gold paid at the start, and the months it takes, each ×
 * (1 + the owner's heritage on it), the gold rounded down and the months up.
 */
export function integrationCost(
  state: GameState,
  rules: GameRules,
  province: string,
): { gold: number; months: number } {
  const rule = rules.military.war.cores.integration
  const here = state.provinces[province]
  const people = here?.population ?? 0
  const owner = here?.owner ?? null
  const gold = Math.max(rule.minGold, Math.floor(people / rule.peoplePerGold))
  const months = rule.baseMonths + Math.floor(people / rule.peoplePerMonth)
  const factor = (stat: string) => ONE + heritageBonus(rules, owner, stat)
  return {
    gold: Math.floor((gold * factor('integration.gold')) / ONE),
    months: Math.ceil((months * factor('integration.months')) / ONE),
  }
}

/** Why an integration in `province` makes no progress today, or null when it counts. */
export function integrationPaused(
  state: GameState,
  province: string,
): 'occupied' | 'revolt' | null {
  const here = state.provinces[province]
  if (!here) return null
  if (here.occupier !== null) return 'occupied'
  if (here.revolt) return 'revolt'
  return null
}

/** The whole months of progress an integration has made, at most its total. */
export function integrationMonthsDone(rules: GameRules, integration: Integration): number {
  const done = Math.floor((integration.days * 12) / daysInYear(rules.calendar))
  return Math.min(integration.months, done)
}

/** Why `country` can't give `command` now, or null when it can. */
export function integrationRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: IntegrationCommand,
): Refusal | null {
  const here = state.provinces[command.province]
  const owner = state.countries[country]
  if (!here || !owner || here.owner !== country) return refuse('notYours')
  const conquest = here.conquest
  if (command.type === 'cancelIntegration') {
    return conquest?.integration ? null : refuse('notRunning')
  }
  if (conquest === null) return refuse('core')
  // `?? null`: a save from before integration holds no `integration` at all.
  if ((conquest.integration ?? null) !== null) return refuse('running')
  if (state.day < conquest.integrateOn) {
    return refuse('tooSoon', { days: String(conquest.integrateOn - state.day) })
  }
  const paused = integrationPaused(state, command.province)
  if (paused === 'occupied') return refuse('occupied')
  if (paused === 'revolt') return refuse('inRevolt')
  const cost = integrationCost(state, rules, command.province)
  if (owner.stock.gold < fixed(cost.gold)) return { reason: 'ui.event.needGold', params: {} }
  return null
}

/** `command` applied; `integrationRefusal` has already passed it. */
export function applyIntegrationCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: IntegrationCommand,
): GameState {
  const here = state.provinces[command.province]!
  const conquest = here.conquest!
  if (command.type === 'cancelIntegration') {
    return {
      ...state,
      provinces: {
        ...state.provinces,
        [command.province]: { ...here, conquest: { ...conquest, integration: null } },
      },
    }
  }
  const cost = integrationCost(state, rules, command.province)
  const owner = state.countries[country]!
  const gold = fixed(cost.gold)
  return {
    ...state,
    countries: {
      ...state.countries,
      [country]: {
        ...owner,
        stock: { ...owner.stock, gold: owner.stock.gold - gold },
        month: addGold(owner.month, 'integration', -gold),
      },
    },
    provinces: {
      ...state.provinces,
      [command.province]: {
        ...here,
        conquest: { ...conquest, integration: { gold: cost.gold, months: cost.months, days: 0 } },
      },
    },
  }
}

/**
 * A day of integration: each running integration in a province neither occupied nor in revolt counts the
 * day, and one whose days reach its months makes the province a core, with a notice to the player.
 */
export function integrationDay(state: GameState, rules: GameRules): GameState {
  let provinces: Record<string, GameState['provinces'][string]> | null = null
  const done: { country: string; province: string }[] = []
  for (const [key, here] of Object.entries(state.provinces)) {
    const integration = here.conquest?.integration
    if (!integration || here.owner === null) continue
    if (integrationPaused(state, key) !== null) continue
    const days = integration.days + 1
    provinces ??= { ...state.provinces }
    if (days >= monthsToDays(rules, integration.months)) {
      provinces[key] = { ...here, conquest: null }
      done.push({ country: here.owner, province: key })
    } else {
      provinces[key] = {
        ...here,
        conquest: { ...here.conquest!, integration: { ...integration, days } },
      }
    }
  }
  if (provinces === null) return state
  let s: GameState = { ...state, provinces }
  for (const { country, province } of done) {
    if (country === s.player) s = notify(s, { notice: 'integrated', country, province })
  }
  return s
}
