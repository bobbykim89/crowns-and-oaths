import { nextFloat } from './dice'
import { recordAdd } from './records'
import { factionOf, isColony, type ColonyResponse } from './faction-rules'
import { ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { countColonyWork } from './meters'
import { REBELS } from './military'
import { cedeProvince } from './ownership'
import { raiseRebels } from './rebels'
import { withPopulation } from './slaves'
import { localStability } from './stability'
import { notify } from './succession'
import { withLog, withNews } from './world-log'

// Colonization: Leon explores unowned native land next to one of its colonies, the natives answer by the
// dice, and Leon settles it as a new colony. Each stage is paid at its order and runs by the days.

/** A colony in the making on one province: explored or being explored, or being settled. */
export interface ColonySite {
  country: string
  stage: 'exploring' | 'explored' | 'settling'
  /** The day the running stage finishes; null once explored. */
  until: number | null
  /** The natives' answer, once explored. */
  response: ColonyResponse | null
}

/** What a stage costs and takes: gold and food (Fixed), manpower (soldiers) and months. */
export interface SiteCost {
  gold: Fixed
  food: Fixed
  manpower: number
  months: number
}

/**
 * What `stage` costs in `province`: a harder terrain's percent more of everything, rounded up; a welcome
 * scales the settling time, rounded up.
 */
export function siteCost(
  rules: GameRules,
  province: string,
  stage: 'explore' | 'settle',
  response: ColonyResponse | null,
): SiteCost {
  const rule = rules.factions.colonization
  if (!rule) throw new Error('no colonization rules')
  const terrain = rules.provinces.find((p) => p.key === province)?.terrain
  const scale = rule.harder.terrains.includes(terrain ?? '') ? ONE + rule.harder.percent : ONE
  const up = (n: number, by: Fixed) => Math.ceil((n * by) / ONE)
  const base = stage === 'explore' ? { ...rule.explore, manpower: 0 } : { ...rule.settle }
  let months = up(base.months, scale)
  const welcome = rule.responses.find((r) => r.id === response)?.settleTime
  if (stage === 'settle' && welcome !== undefined) months = up(months, welcome)
  return {
    gold: up(base.gold, scale),
    food: up(base.food, scale),
    manpower: up(base.manpower, scale),
    months,
  }
}

/** Whether `country`'s faction colonizes. */
export function colonizes(rules: GameRules, country: string): boolean {
  const faction = factionOf(rules, country)
  return faction !== null && (rules.factions.colonization?.factions.includes(faction) ?? false)
}

/** Whether `province` borders one of `country`'s colonies. */
export function bordersColony(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): boolean {
  const neighbors = rules.provinces.find((p) => p.key === province)?.neighbors ?? []
  return neighbors.some((n) => state.provinces[n]?.owner === country && isColony(state, rules, n))
}

/**
 * Why `country` can't explore `province`, or null: it colonizes, the land is native (of a colonization
 * region), unowned, not already a site, and borders one of its colonies.
 */
export function exploreProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): string | null {
  const rule = rules.factions.colonization
  if (!rule || !colonizes(rules, country)) return 'ui.colony.notLeon'
  const region = rules.provinces.find((p) => p.key === province)?.region
  const here = state.provinces[province]
  if (!here || region === undefined || !rule.regions.includes(region)) return 'ui.colony.notNative'
  if (here.owner !== null) return 'ui.colony.owned'
  if (state.colonization[province]) return 'ui.colony.site'
  if (!bordersColony(state, rules, country, province)) return 'ui.colony.notNext'
  return null
}

/** Whether `country` could explore `province` now, ignoring what it costs. */
export function colonizable(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): boolean {
  return exploreProblem(state, rules, country, province) === null
}

/** Whether natives (rebels) stand in `province`. */
export function nativesIn(state: GameState, province: string): boolean {
  return Object.values(state.military.armies).some(
    (a) => a.country === REBELS && a.province === province,
  )
}

/** Whether rebels in `province` are natives resisting a site there: they stay though no revolt holds them. */
export function resisting(state: GameState, province: string): boolean {
  const here = state.provinces[province]
  return here?.owner === null && state.colonization[province]?.response === 'resist'
}

/**
 * A day of colonization: each site whose land gained an owner, or no longer borders a colony of its
 * country, is lost (no refund); each exploration due is answered by the natives; each settling due makes
 * the land a core colony of its country, its people joined by the settlers.
 */
export function colonizationDay(state: GameState, rules: GameRules): GameState {
  const rule = rules.factions.colonization
  if (!rule || Object.keys(state.colonization).length === 0) return state
  let s = state
  for (const p of rules.provinces) {
    const site = s.colonization[p.key]
    if (!site) continue
    const here = s.provinces[p.key]
    if (!here || here.owner !== null || !bordersColony(s, rules, site.country, p.key)) {
      s = withoutSite(s, p.key)
      if (site.country === s.player) {
        s = notify(s, { notice: 'siteLost', country: site.country, province: p.key })
      }
      continue
    }
    if (site.until === null || s.day < site.until) continue
    s =
      site.stage === 'exploring' ? explored(s, rules, p.key, site) : settled(s, rules, p.key, site)
  }
  return s
}

function withoutSite(state: GameState, province: string): GameState {
  const colonization = { ...state.colonization }
  delete colonization[province]
  return { ...state, colonization }
}

/** The natives answer by the dice, each response by its chance in the rules' order. */
function explored(
  state: GameState,
  rules: GameRules,
  province: string,
  site: ColonySite,
): GameState {
  const rule = rules.factions.colonization!
  const [roll, dice] = nextFloat(state.dice)
  const at = Math.floor(roll * ONE)
  let sum = 0
  const answer =
    rule.responses.find((r) => (sum += r.chance) > at) ?? rule.responses[rule.responses.length - 1]!
  return answered({ ...state, dice }, rules, province, site, answer.id)
}

/**
 * An exploration of `province` answered `response` at once, without the dice (the e2e build's hook); unchanged
 * when nothing is being explored there.
 */
export function answerSite(
  state: GameState,
  rules: GameRules,
  province: string,
  response: ColonyResponse,
): GameState {
  const site = state.colonization[province]
  if (!rules.factions.colonization || site?.stage !== 'exploring') return state
  return answered(state, rules, province, site, response)
}

/** The natives' answer: welcome, trade (gold to the country) or resist (rebels rise), with a notice. */
function answered(
  state: GameState,
  rules: GameRules,
  province: string,
  site: ColonySite,
  response: ColonyResponse,
): GameState {
  const rule = rules.factions.colonization!
  const gold = rule.responses.find((r) => r.id === response)?.gold
  let s: GameState = {
    ...state,
    colonization: {
      ...state.colonization,
      [province]: { ...site, stage: 'explored', until: null, response },
    },
  }
  const owner = s.countries[site.country]
  if (gold !== undefined && owner) {
    s = {
      ...s,
      countries: {
        ...s.countries,
        [site.country]: {
          ...owner,
          stock: { ...owner.stock, gold: owner.stock.gold + gold },
          month: {
            ...owner.month,
            gold: { ...owner.month.gold, colonies: owner.month.gold.colonies + gold },
          },
        },
      },
    }
  }
  if (response === 'resist') {
    s = raiseRebels(s, rules, province, rule.natives.peoplePerRegiment)[0]
  }
  if (site.country !== s.player) return s
  return notify(s, {
    notice: 'explored',
    country: site.country,
    province,
    response,
  })
}

/** The land becomes a core colony of the country, its people joined by the settlers. */
function settled(
  state: GameState,
  rules: GameRules,
  province: string,
  site: ColonySite,
): GameState {
  const settlers = siteCost(rules, province, 'settle', site.response).manpower
  let s = cedeProvince(withoutSite(state, province), rules, province, site.country)
  s = recordAdd(s, site.country, 'coloniesFounded')
  const here = s.provinces[province]!
  s = {
    ...s,
    provinces: {
      ...s.provinces,
      [province]: {
        ...withPopulation(here, here.population + settlers),
        colony: true,
        conquest: null,
      },
    },
  }
  // Unowned land held stability 0: the new colony's own counts at once, not only from the next 1st.
  const colony = s.provinces[province]!
  s = {
    ...s,
    provinces: {
      ...s.provinces,
      [province]: { ...colony, stability: localStability(s, rules, province) },
    },
  }
  s = countColonyWork(s, rules, site.country, 'settled')
  // The player's own is logged and told; anyone else's is news.
  const entry = { kind: 'colonySettled', country: site.country, province } as const
  if (site.country === s.player) {
    return notify(withLog(s, rules, entry), { notice: 'settled', country: site.country, province })
  }
  return withNews(s, rules, entry, [site.country])
}
