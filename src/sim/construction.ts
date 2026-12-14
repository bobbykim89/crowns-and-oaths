import type { Construction, ProvinceState } from './economy-state'
import { outsideEconomy } from './economy-state'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { isColony } from './faction-rules'
import { countColonyWork } from './meters'
import { provinceOutput } from './province-output'
import { domesticGoods } from './trade-day'

// One construction at a time per province. Its speed is set by the goods the province makes: every
// `goodsPerSpeed` goods a day adds the base speed once more.

/**
 * 1 + the province's goods a day / goodsPerSpeed, as a ratio (1.1x is 1_100_000). Its goods include its
 * workshops' at the owner's workshop share and an active domestic trade route's capacity (for speed only).
 */
export function constructionSpeed(state: GameState, rules: GameRules, key: string): Fixed {
  const o = provinceOutput(state, rules, key)
  const owner = state.provinces[key]?.owner
  const share = owner ? (state.countries[owner]?.workshopShare ?? ONE) : ONE
  const goods = o.goods + mul(o.workshop.goods, share) + domesticGoods(state, rules, key)
  return ONE + ratio(goods, rules.construction.goodsPerSpeed)
}

/** Progress a day toward ONE, at today's speed. */
export function progressPerDay(
  state: GameState,
  rules: GameRules,
  key: string,
  baseDays: number,
): Fixed {
  return roundDiv(constructionSpeed(state, rules, key), baseDays)
}

/** Whole days until `progress` reaches ONE at today's speed (rounded up). */
export function daysToFinish(
  state: GameState,
  rules: GameRules,
  key: string,
  baseDays: number,
  progress: Fixed = 0,
): number {
  return Math.ceil((ONE - progress) / progressPerDay(state, rules, key, baseDays))
}

/** The base days of a construction already started. */
export function baseDaysOf(rules: GameRules, construction: Construction): number {
  if (construction.kind === 'infrastructure') return rules.infrastructure.days
  const building = rules.buildings.find((b) => b.id === construction.building)
  if (!building) throw new Error(`no building "${construction.building}"`)
  return building.cost.days
}

/** Every owned province's construction moves one day; one that reaches ONE finishes. */
export function advanceConstruction(state: GameState, rules: GameRules): GameState {
  let provinces: Record<string, ProvinceState> | null = null
  /** The provinces where something finished today: a colony's counts toward its owner's bond. */
  const finished: { owner: string; province: string }[] = []
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    const construction = here?.construction
    // A province in revolt is outside its owner's economy: its construction waits.
    if (!here || !construction || here.owner === null || outsideEconomy(here)) continue
    const progress =
      construction.progress + progressPerDay(state, rules, p.key, baseDaysOf(rules, construction))
    provinces ??= { ...state.provinces }
    if (progress < ONE) {
      provinces[p.key] = { ...here, construction: { ...construction, progress } }
      continue
    }
    finished.push({ owner: here.owner, province: p.key })
    if (construction.kind === 'building') {
      provinces[p.key] = {
        ...here,
        buildings: [...here.buildings, construction.building],
        construction: null,
      }
    } else {
      provinces[p.key] = { ...here, infrastructure: here.infrastructure + 1, construction: null }
    }
  }
  let s = provinces === null ? state : { ...state, provinces }
  for (const { owner, province } of finished) {
    if (isColony(s, rules, province)) s = countColonyWork(s, rules, owner, 'built')
  }
  return s
}
