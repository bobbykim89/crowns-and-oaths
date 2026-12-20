import { outsideEconomy } from './economy-state'
import { factionOf, isColony } from './faction-rules'
import { ONE, roundDiv } from './fixed'
import type { GameRules, GameState } from './game'
import { shareOut } from './month'
import { ownedBy } from './ownership'
import { withPopulation } from './slaves'
import { notify } from './succession'

// Emigration: each 1 January the player's mainland, when its faction emigrates (Leon), loses a share of its
// people to its colonies, twice as many while stability is low, spread over the colonies by population.

/**
 * The year's emigration for every country of the emigrating faction: each mainland province not outside the
 * economy loses round(people × share) (× times below `belowStability`); the total is shared over its colonies
 * not outside the economy by population. Slaves and the free move by their shares. People are never lost or
 * made up. Only the player hears how many left.
 */
export function emigrationYear(state: GameState, rules: GameRules): GameState {
  const rule = rules.factions.emigration
  if (!rule) return state
  let s = state
  for (const country of rules.countries) {
    if (factionOf(rules, country) === rule.faction) s = countryEmigration(s, rules, country)
  }
  return s
}

function countryEmigration(state: GameState, rules: GameRules, country: string): GameState {
  const rule = rules.factions.emigration!
  const here = state.countries[country]
  if (!here) return state
  const working = ownedBy(state, rules, country)
    .map((p) => p.key)
    .filter((key) => !outsideEconomy(state.provinces[key]!))
  const colonies = working.filter((key) => isColony(state, rules, key))
  const mainland = working.filter((key) => !isColony(state, rules, key))
  if (colonies.length === 0 || mainland.length === 0) return state
  const share = here.stability < rule.belowStability ? rule.share * rule.times : rule.share
  const leaving = mainland.map((key) =>
    Math.min(
      state.provinces[key]!.population - 1,
      roundDiv(state.provinces[key]!.population * share, ONE),
    ),
  )
  const total = leaving.reduce((sum, n) => sum + Math.max(0, n), 0)
  if (total === 0) return state
  const arriving = shareOut(
    total,
    colonies.map((key) => state.provinces[key]!.population),
  )
  const provinces = { ...state.provinces }
  mainland.forEach((key, i) => {
    const p = provinces[key]!
    provinces[key] = withPopulation(rules, p, p.population - Math.max(0, leaving[i]!))
  })
  colonies.forEach((key, i) => {
    const p = provinces[key]!
    provinces[key] = withPopulation(rules, p, p.population + arriving[i]!)
  })
  const moved = { ...state, provinces }
  return country === moved.player
    ? notify(moved, { notice: 'emigrated', country, people: total })
    : moved
}
