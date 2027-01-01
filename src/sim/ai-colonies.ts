import { expensesOf } from './economy-state'
import { profileOf } from './ai-rules'
import { exploreProblem, nativeLand, settleProblem, siteCost } from './colonization'
import { colonyCommandCost, colonyCommandRefusal, type ColonyCommand } from './colony-commands'
import type { Command } from './commands'
import type { GameRules, GameState } from './game'

// The AI's colonization (Leon's `colonizes` habit): settle what it has explored, else explore the cheapest
// native land next to its colonies, keeping its gold reserve. Any AI country settles land beside it that broke
// away, one at a time, keeping its reserve too.

/** The refusals that mean only that it can't pay yet. */
const SHORT_OF = new Set(['ui.event.needGold', 'ui.event.needFood', 'ui.colony.needManpower'])

/**
 * `country`'s colonization this think, or null: for a profile with the `colonizes` habit, settling an explored
 * site of its own (in map order) it may settle, else, with fewer than `sites` sites, exploring the native
 * province next to its colonies whose exploring costs least (ties to map order); each only when its gold covers
 * `reserveMonths` of last month's expenses plus the cost. An explored site it can settle but can't yet afford
 * is saved for, not passed over; one it can't settle for another reason (natives hold it) is passed over and
 * doesn't count toward `sites`.
 */
export function colonyMove(state: GameState, rules: GameRules, country: string): Command | null {
  const sites = profileOf(state, rules, country).habits.colonizes?.sites
  const here = state.countries[country]
  if (sites === undefined || !here || !rules.factions.colonization) return null
  const floor = rules.ai.reserveMonths * expensesOf(state, country)
  const covered = (command: ColonyCommand) =>
    here.stock.gold >= floor + colonyCommandCost(state, rules, command).gold
  let mine = 0
  for (const p of rules.provinces) {
    const site = state.colonization[p.key]
    // Only native land counts toward `sites`: land that broke away is settled one at a time, apart.
    if (site?.country !== country || !nativeLand(rules, p.key)) continue
    if (site.stage !== 'explored') {
      mine++
      continue
    }
    const settle: ColonyCommand = { type: 'settle', province: p.key }
    const refusal = colonyCommandRefusal(state, rules, country, settle)
    // Only what it lacks the means for is waited on; a site it can't settle otherwise (natives hold it) is
    // neither waited on nor counted toward `sites`, so resisting natives can't stop its colonization.
    if (refusal !== null && !SHORT_OF.has(refusal.reason)) continue
    return refusal === null && covered(settle) ? settle : null
  }
  if (mine >= sites) return null
  let cheapest: { province: string; gold: number } | null = null
  for (const p of rules.provinces) {
    if (exploreProblem(state, rules, country, p.key) !== null) continue
    const gold = siteCost(rules, p.key, 'explore', null).gold
    if (cheapest === null || gold < cheapest.gold) cheapest = { province: p.key, gold }
  }
  if (cheapest === null) return null
  const explore: ColonyCommand = { type: 'explore', province: cheapest.province }
  if (colonyCommandRefusal(state, rules, country, explore) !== null || !covered(explore))
    return null
  return explore
}

/**
 * `country`'s settling of land that broke away this think, or null: with no such site of its own under way, the
 * unowned province outside the native regions bordering its land whose settling costs least (ties to map order),
 * only when its gold covers `reserveMonths` of last month's expenses plus the cost.
 */
export function settleMove(state: GameState, rules: GameRules, country: string): Command | null {
  const here = state.countries[country]
  if (!here || !rules.factions.colonization) return null
  for (const [province, site] of Object.entries(state.colonization)) {
    if (site.country === country && !nativeLand(rules, province)) return null
  }
  let cheapest: { province: string; gold: number } | null = null
  for (const p of rules.provinces) {
    // Owned land is most of the map: it is passed over before the fuller check.
    if (state.provinces[p.key]?.owner !== null) continue
    if (settleProblem(state, rules, country, p.key) !== null) continue
    const gold = siteCost(rules, p.key, 'settle', null).gold
    if (cheapest === null || gold < cheapest.gold) cheapest = { province: p.key, gold }
  }
  if (cheapest === null) return null
  const settle: ColonyCommand = { type: 'settle', province: cheapest.province }
  if (colonyCommandRefusal(state, rules, country, settle) !== null) return null
  const floor = rules.ai.reserveMonths * expensesOf(state, country)
  return here.stock.gold >= floor + colonyCommandCost(state, rules, settle).gold ? settle : null
}
