import { rivalThreat } from './ai-armies'
import { profileOf } from './ai-rules'
import { strengthOf } from './ai-strength'
import type { Command } from './commands'
import type { GameRules, GameState } from './game'
import { isDormant } from './faction-rules'
import { ownedBy } from './ownership'
import { projectState } from './research-commands'
import { RESEARCH_CATEGORIES, type ResearchCategory } from './research-rules'

// The AI's economy: the settings it keeps (tax level, research) and, one a think, what it builds, hires and
// trades.

/** The tax level `country` wants: high from `highFrom` stability with none of its land in revolt, low below `lowBelow`, else moderate. */
export function wantedTaxLevel(state: GameState, rules: GameRules, country: string): string {
  const tax = rules.ai.economy.tax
  const stability = state.countries[country]!.stability
  if (stability < tax.lowBelow) return tax.low
  const inRevolt = ownedBy(state, rules, country).some((p) => state.provinces[p.key]!.revolt)
  return stability >= tax.highFrom && !inRevolt ? tax.high : tax.moderate
}

/** The categories `country` researches: its profile's, and military while a reachable rival is stronger. */
function researchCategories(
  state: GameState,
  rules: GameRules,
  country: string,
): ResearchCategory[] {
  const wanted = new Set(profileOf(rules, country).research)
  if (rivalThreat(state, rules, country) > strengthOf(state, rules, [country]))
    wanted.add('military')
  return RESEARCH_CATEGORIES.filter((c) => wanted.has(c))
}

/** The cheapest open project in `category` for `country` (ties in data order), or null. */
function cheapestOpen(
  state: GameState,
  rules: GameRules,
  country: string,
  category: ResearchCategory,
): string | null {
  let best: { id: string; cost: number } | null = null
  for (const p of rules.research.projects) {
    if (p.category !== category || projectState(state, rules, country, p.id) !== 'open') continue
    if (best === null || p.cost < best.cost) best = { id: p.id, cost: p.cost }
  }
  return best?.id ?? null
}

/**
 * The settings a think keeps, outside its actions: the tax level when it differs from the wanted one, and a
 * pick in each research category it works in that has no active project. None for a country without land.
 */
export function settingMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const here = state.countries[country]
  if (!here || isDormant(state, rules, country) || ownedBy(state, rules, country).length === 0)
    return []
  const moves: Command[] = []
  const level = wantedTaxLevel(state, rules, country)
  if (level !== here.taxLevel) moves.push({ type: 'setTaxLevel', level })
  const research = state.research[country]
  if (research) {
    for (const category of researchCategories(state, rules, country)) {
      if (research.active[category]) continue
      const project = cheapestOpen(state, rules, country, category)
      if (project !== null) moves.push({ type: 'pickResearch', project })
    }
  }
  return moves
}
