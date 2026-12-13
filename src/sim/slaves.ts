import type { ProvinceState } from './economy-state'
import { ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'

// Slaves: part of a province's people in the countries whose faction keeps them (Aidmir, the Kush
// kingdoms). They eat, give no manpower and want no luxuries; their masters pay a share of their tax; their
// labor raises the province's production. Every country's formulas read them: they are a fact of the
// province, not a meter.

/** Whether `country`'s faction keeps slaves; no country keeps none. */
export function keepsSlaves(rules: GameRules, country: string | null): boolean {
  if (country === null) return false
  const faction = rules.factions.of[country]
  return faction !== undefined && rules.factions.slaves.factions.includes(faction)
}

/** The province's free people. */
export function freePeople(here: ProvinceState): number {
  return here.population - here.slaves
}

/** The share of the province's people who are slaves, 0..ONE. */
export function slaveShare(here: ProvinceState): Fixed {
  return here.population > 0 ? ratio(here.slaves, here.population) : 0
}

/** The share of the people in `country`'s provinces who are slaves, 0..ONE. */
export function countrySlaveShare(state: GameState, rules: GameRules, country: string): Fixed {
  let people = 0
  let slaves = 0
  for (const p of ownedBy(state, rules, country)) {
    const here = state.provinces[p.key]!
    people += here.population
    slaves += here.slaves
  }
  return people > 0 ? ratio(slaves, people) : 0
}

/** The people tax counts: the free, and each slave at the masters' share. */
export function taxPeople(rules: GameRules, here: ProvinceState): number {
  return freePeople(here) + roundDiv(here.slaves * rules.factions.slaves.mastersTax, ONE)
}

/** The province at `population` people, its slaves kept at their share (rounded), always fewer than its people. */
export function withPopulation(here: ProvinceState, population: number): ProvinceState {
  if (here.slaves === 0 || here.population <= 0) return { ...here, population }
  const slaves = Math.min(
    Math.max(0, population - 1),
    roundDiv(here.slaves * population, here.population),
  )
  return { ...here, population, slaves }
}
