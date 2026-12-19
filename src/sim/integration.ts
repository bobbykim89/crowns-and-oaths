import type { GameRules, GameState } from './game'

// Integration: a non-core made a core of its owner for gold and months, some years after it changed hands.

/** What integrating `province` costs now: gold paid at the start, and the months it takes. */
export function integrationCost(
  state: GameState,
  rules: GameRules,
  province: string,
): { gold: number; months: number } {
  const rule = rules.military.war.cores.integration
  const people = state.provinces[province]?.population ?? 0
  return {
    gold: Math.max(rule.minGold, Math.floor(people / rule.peoplePerGold)),
    months: rule.baseMonths + Math.floor(people / rule.peoplePerMonth),
  }
}
