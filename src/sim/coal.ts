import { factionOf } from './faction-rules'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'

/** Whether `country` burns coal: the player, its faction a burner. */
export function burnsCoal(state: GameState, rules: GameRules, country: string): boolean {
  if (state.player !== country) return false
  const faction = factionOf(rules, country)
  return faction !== null && rules.factions.coal.burners.includes(faction)
}

/** The coal `country`'s armies want today: each regiment's unit's burn, or the regiment's; 0 for a non-burner. */
export function coalWanted(state: GameState, rules: GameRules, country: string): Fixed {
  if (!burnsCoal(state, rules, country)) return 0
  const { perRegiment, perUnit } = rules.factions.coal
  let want = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== country) continue
    for (const r of army.regiments) want += perUnit[r.unit] ?? perRegiment
  }
  return want
}

/** The share of last month's coal want that was burned; ONE for a non-burner, before a month ends, or with none wanted. */
export function coalMetShare(state: GameState, rules: GameRules, country: string): Fixed {
  if (!burnsCoal(state, rules, country)) return ONE
  const last = state.countries[country]?.lastMonth
  if (!last || last.coalWanted <= 0) return ONE
  return Math.min(ONE, Math.max(0, ratio(-last.coal.burned, last.coalWanted)))
}

/** Whether last month's coal fell short: under `shortBelow` met. */
export function coalShort(state: GameState, rules: GameRules, country: string): boolean {
  return (
    burnsCoal(state, rules, country) &&
    coalMetShare(state, rules, country) < rules.factions.coal.shortBelow
  )
}

/** The production coal adds: `production` × the share met, or `shortProduction` in a shortage; 0 for a non-burner. */
export function coalProduction(state: GameState, rules: GameRules, country: string | null): Fixed {
  if (country === null || !burnsCoal(state, rules, country)) return 0
  const { production, shortProduction } = rules.factions.coal
  if (coalShort(state, rules, country)) return shortProduction
  return mul(production, coalMetShare(state, rules, country))
}

/** The mobility coal adds: `mobility` × the share met; 0 for a non-burner. */
export function coalMobility(state: GameState, rules: GameRules, country: string): Fixed {
  if (!burnsCoal(state, rules, country)) return 0
  return mul(rules.factions.coal.mobility, coalMetShare(state, rules, country))
}
