import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { REBELS, unitOf, type Regiment } from './military'

// Equipment upkeep: each regiment in an army uses its unit's equipment upkeep a month, taken from the stock a
// thirtieth a day after the workshops. Last month's share met sets how strongly equipped regiments fight.

/** The equipment `regiment` uses a month: its unit's upkeep; 0 for a mercenary, who brings its own gear. */
export function regimentEquipmentUpkeep(rules: GameRules, regiment: Regiment): Fixed {
  if (regiment.mercenary) return 0
  return unitOf(rules, regiment.unit).equipmentUpkeepPerMonth
}

/** The equipment `country`'s regiments in armies use a month (training regiments and rebels use none). */
export function equipmentUpkeepOf(state: GameState, rules: GameRules, country: string): Fixed {
  if (country === REBELS) return 0
  let total = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== country) continue
    for (const r of army.regiments) total += regimentEquipmentUpkeep(rules, r)
  }
  return total
}

/** Each country's equipment upkeep wanted today, a thirtieth of its month's, in one pass over the armies. */
export function equipmentWantedToday(
  state: GameState,
  rules: GameRules,
): ReadonlyMap<string, Fixed> {
  const monthly = new Map<string, Fixed>()
  for (const army of Object.values(state.military.armies)) {
    if (army.country === REBELS) continue
    let sum = 0
    for (const r of army.regiments) sum += regimentEquipmentUpkeep(rules, r)
    if (sum > 0) monthly.set(army.country, (monthly.get(army.country) ?? 0) + sum)
  }
  const today = new Map<string, Fixed>()
  for (const [country, sum] of monthly) today.set(country, roundDiv(sum, 30))
  return today
}

/** The share of last month's equipment upkeep that was taken; ONE before a month ends or with none wanted. */
export function equipmentMetShare(state: GameState, country: string): Fixed {
  const last = state.countries[country]?.lastMonth
  if (!last || !(last.equipmentWanted > 0)) return ONE
  return Math.min(ONE, Math.max(0, ratio(-(last.equipment.upkeep ?? 0), last.equipmentWanted)))
}

/**
 * How strongly `country`'s equipped regiments fight: ONE less the shortage's loss at none met, scaled by the
 * share unmet: ONE when met, 80% at 60% met, 50% at none (with the base game's 50%).
 */
export function equipmentStrength(state: GameState, rules: GameRules, country: string): Fixed {
  const unmet = ONE - equipmentMetShare(state, country)
  return ONE - mul(rules.military.equipmentShortage.strengthAtNone, unmet)
}

/**
 * `state` with `country`'s stock given `start.equipmentUpkeepMonths` of its armies' equipment upkeep, beyond the
 * upkeep a month `already` provided for (armies it had before these joined).
 */
export function withUpkeepStock(
  state: GameState,
  rules: GameRules,
  country: string,
  already: Fixed = 0,
): GameState {
  const here = state.countries[country]
  const months = rules.economy.start.equipmentUpkeepMonths
  if (!here || months === 0) return state
  const added = (equipmentUpkeepOf(state, rules, country) - already) * months
  if (added === 0) return state
  return {
    ...state,
    countries: {
      ...state.countries,
      [country]: { ...here, stock: { ...here.stock, equipment: here.stock.equipment + added } },
    },
  }
}
