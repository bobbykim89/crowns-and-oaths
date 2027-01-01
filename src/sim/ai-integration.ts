import { expensesOf } from './economy-state'
import type { Command } from './commands'
import { fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { integrationCost, integrationRefusal, type IntegrationCommand } from './integration'

// The AI's integration: one a think, its most populous non-core it may start, keeping its gold reserve.

/**
 * `country`'s integration this think, or null: its most populous non-core it may start (ties to map order),
 * only when its gold covers `reserveMonths` of last month's expenses plus the cost. A non-core it may start
 * but can't yet afford is saved for, not passed over for a smaller one.
 */
export function integrationMove(
  state: GameState,
  rules: GameRules,
  country: string,
): Command | null {
  const here = state.countries[country]
  if (!here) return null
  let best: { province: string; people: number } | null = null
  for (const p of rules.provinces) {
    const province = state.provinces[p.key]
    if (province?.owner !== country || !province.conquest || province.conquest.integration) continue
    const command: IntegrationCommand = { type: 'integrateProvince', province: p.key }
    const refusal = integrationRefusal(state, rules, country, command)
    if (refusal !== null && refusal.reason !== 'ui.event.needGold') continue
    if (best === null || province.population > best.people) {
      best = { province: p.key, people: province.population }
    }
  }
  if (best === null) return null
  const floor = rules.ai.reserveMonths * expensesOf(state, country)
  const cost = fixed(integrationCost(state, rules, best.province).gold)
  if (here.stock.gold < floor + cost) return null
  return { type: 'integrateProvince', province: best.province }
}
