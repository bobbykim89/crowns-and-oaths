import type { ProvinceState } from './economy-state'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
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

/**
 * `province` with `people` more slaves (negative: fewer; never below none), its population changed with them:
 * recruits drawn from them, a cancelled order's returned, the slaves suppression kills.
 */
export function addSlaves(state: GameState, province: string, people: number): GameState {
  const here = state.provinces[province]
  if (!here || people === 0) return state
  const change = Math.max(-here.slaves, people)
  return {
    ...state,
    provinces: {
      ...state.provinces,
      [province]: {
        ...here,
        population: here.population + change,
        slaves: here.slaves + change,
      },
    },
  }
}

/** `share` of the province's free people made slaves; its population stays. */
export function enslave(state: GameState, province: string, share: Fixed): GameState {
  const here = state.provinces[province]
  if (!here || share <= 0) return state
  const taken = Math.min(
    Math.max(0, here.population - 1 - here.slaves),
    roundDiv(freePeople(here) * share, ONE),
  )
  if (taken === 0) return state
  return {
    ...state,
    provinces: { ...state.provinces, [province]: { ...here, slaves: here.slaves + taken } },
  }
}

/** `share` of the province's slaves freed (ONE: every one); its population stays. */
export function freeSlaves(state: GameState, province: string, share: Fixed): GameState {
  const here = state.provinces[province]
  if (!here || here.slaves === 0 || share <= 0) return state
  const freed = share >= ONE ? here.slaves : roundDiv(here.slaves * share, ONE)
  if (freed === 0) return state
  return {
    ...state,
    provinces: { ...state.provinces, [province]: { ...here, slaves: here.slaves - freed } },
  }
}

/**
 * The share of a conquered province's free people `country` enslaves: its faction's conquest share, or its
 * meter's points (frozen or not) × the share per point; 0 for a faction that takes none.
 */
export function conquestShare(state: GameState, rules: GameRules, country: string): Fixed {
  const faction = rules.factions.of[country]
  if (faction === undefined || !keepsSlaves(rules, country)) return 0
  const rule = rules.factions.slaves.conquest.find((c) => c.faction === faction)
  if (!rule) return 0
  if ('share' in rule) return rule.share
  const points = state.factions[country]?.meters[rule.meter]?.value ?? 0
  return Math.min(ONE, mul(points, rule.perPoint))
}

/**
 * What `country`'s slave share takes from its stability target: −points for each whole step its national
 * share stands above its faction's line; 0 for a faction with no line.
 */
export function slaveStability(state: GameState, rules: GameRules, country: string): Fixed {
  const faction = rules.factions.of[country]
  const rule = rules.factions.slaves.stability.find((r) => r.faction === faction)
  if (!rule) return 0
  const over = countrySlaveShare(state, rules, country) - rule.above
  if (over < rule.step) return 0
  return rule.points * Math.floor(over / rule.step)
}
