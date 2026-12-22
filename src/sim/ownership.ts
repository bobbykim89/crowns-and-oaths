import { EMPTY_STAFF } from './classes'
import type { BuildingRules, ProvinceRules } from './economy-rules'
import { recordCede } from './records'
import { withoutLostRegion } from './faction-rules'
import { keepsSlaves } from './slaves'
import type { ProvinceState } from './economy-state'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { heritageBonus } from './heritage-rules'
import { mul, ONE, roundDiv, type Fixed } from './fixed'

// Who owns each province and where each country's capital is: game state, starting from the scenario, so
// a peace or a breakaway can move them. Every rule asks here rather than the scenario.

/** The province's owner in the state; null for unowned land or an unknown key. */
export function ownerOf(state: GameState, province: string): string | null {
  return state.provinces[province]?.owner ?? null
}

/**
 * Each owner's provinces, in map order, for one provinces record of the state. The state is never
 * changed in place, so the index built for a record stays true for as long as that record lives; it is
 * rebuilt for each new one. The daily loops ask it rather than scanning every province for every country.
 */
const OWNED = new WeakMap<
  GameRules['provinces'],
  WeakMap<GameState['provinces'], Map<string, ProvinceRules[]>>
>()

/** `country`'s land provinces in the state, in map order. */
export function ownedBy(
  state: GameState,
  rules: GameRules,
  country: string,
): readonly ProvinceRules[] {
  let byRecord = OWNED.get(rules.provinces)
  if (!byRecord) {
    byRecord = new WeakMap()
    OWNED.set(rules.provinces, byRecord)
  }
  let index = byRecord.get(state.provinces)
  if (!index) {
    index = new Map()
    for (const p of rules.provinces) {
      const owner = state.provinces[p.key]?.owner
      if (owner == null) continue
      const list = index.get(owner)
      if (list) list.push(p)
      else index.set(owner, [p])
    }
    byRecord.set(state.provinces, index)
  }
  return index.get(country) ?? []
}

/** The country's capital in the state, or null. */
export function capitalOf(state: GameState, country: string): string | null {
  return state.countries[country]?.capital ?? null
}

/** The occupier, or the owner. */
export function controllerOf(state: GameState, province: string): string | null {
  const here = state.provinces[province]
  return here ? (here.occupier ?? here.owner) : null
}

/** Whether `province` is its owner's capital. */
export function isCapital(state: GameState, province: string): boolean {
  const owner = ownerOf(state, province)
  return owner !== null && capitalOf(state, owner) === province
}

/** Whether the province is a core of its owner: true for unowned land and every starting province. */
export function isCore(state: GameState, province: string): boolean {
  const here = state.provinces[province]
  return !here || here.owner === null || here.conquest === null
}

/**
 * A province's war-point weight (Fixed): its people ÷ `perPeople` × (1 + `infrastructure` × its
 * infrastructure), plus `perBuilding` for each building, × `capitalTimes` for its owner's capital, never under
 * `min`.
 */
export function provinceWeight(state: GameState, rules: GameRules, province: string): Fixed {
  const { weights } = rules.military.war
  const here = state.provinces[province]
  if (!here) return weights.min
  const people = roundDiv(here.population * ONE, weights.perPeople)
  const developed = mul(people, ONE + weights.infrastructure * here.infrastructure)
  const built = developed + weights.perBuilding * here.buildings.length
  const weight = isCapital(state, province) ? built * weights.capitalTimes : built
  return Math.max(weights.min, weight)
}

/** The province `country` makes its capital: cores first, then the highest war-point weight, then the most people, then map order. */
export function newCapital(state: GameState, rules: GameRules, country: string): string | null {
  let best: { key: string; core: boolean; weight: number; people: number } | null = null
  for (const p of ownedBy(state, rules, country)) {
    const here = {
      key: p.key,
      core: isCore(state, p.key),
      weight: provinceWeight(state, rules, p.key),
    }
    const candidate = { ...here, people: state.provinces[p.key]!.population }
    const better =
      best === null ||
      (candidate.core !== best.core
        ? candidate.core
        : candidate.weight !== best.weight
          ? candidate.weight > best.weight
          : candidate.people > best.people)
    if (better) best = candidate
  }
  return best?.key ?? null
}

/** Whether a building's effects apply here: a capital-only building works only in its owner's capital. */
export function buildingWorks(
  state: GameState,
  building: BuildingRules,
  province: string,
): boolean {
  return !building.where.capital || isCapital(state, province)
}

/** Whether `country` holds every province of `region`. */
function holdsRegion(state: GameState, rules: GameRules, country: string, region: string): boolean {
  return rules.provinces.every(
    (p) => p.region !== region || state.provinces[p.key]?.owner === country,
  )
}

/** Every province of each whole region in the rules that one country holds entirely becomes a core. */
function coreWholeRegions(
  state: GameState,
  rules: GameRules,
  regions: readonly string[],
): GameState {
  let provinces: Record<string, ProvinceState> | null = null
  for (const region of regions) {
    const first = rules.provinces.find((p) => p.region === region)
    const owner = first ? (state.provinces[first.key]?.owner ?? null) : null
    if (owner === null || !holdsRegion(state, rules, owner, region)) continue
    for (const p of rules.provinces) {
      if (p.region !== region || state.provinces[p.key]?.conquest === null) continue
      provinces ??= { ...state.provinces }
      provinces[p.key] = { ...provinces[p.key]!, conquest: null }
    }
  }
  return provinces ? { ...state, provinces } : state
}

/** `navy` without `port`'s ship targets and their wait: a port's targets are its owner's, never the next one's. */
export function withoutPortTargets(navy: GameState['navy'], port: string): GameState['navy'] {
  if (!(port in navy.targets) && !(port in navy.waiting)) return navy
  const targets = { ...navy.targets }
  const waiting = { ...navy.waiting }
  delete targets[port]
  delete waiting[port]
  return { ...navy, targets, waiting }
}

/**
 * `province` handed to `to` (null: unowned land), as a peace or a breakaway does. Its construction stops
 * with no refund; its old owner's domestic route there closes; its revolt, occupier and siege end, and so do the old owner's
 * modifiers on it, and so do its ship targets. Going back to the country whose core it was makes it a core; otherwise it is non-core,
 * any integration ended with no refund, and it may start integrating on `integrateOn` (today + the new owner's
 * region wait, else cores.integration.afterYears), unless `to` then holds a whole Kush region. An old owner left
 * without its capital gets a new one.
 */
export function cedeProvince(
  state: GameState,
  rules: GameRules,
  province: string,
  to: string | null,
): GameState {
  const here = state.provinces[province]
  if (!here || here.owner === to) return state
  const from = here.owner
  // The country whose core it was: its owner before the first conquest.
  const coreOf = here.conquest ? here.conquest.from : from
  const region = rules.provinces.find((p) => p.key === province)?.region
  // A country's own wait for the region, where an effect set it.
  const years =
    (to !== null && region ? state.countries[to]?.coreTimes[region] : undefined) ??
    rules.military.war.cores.integration.afterYears
  // The new owner's heritage may shorten the wait, rounded up to whole days.
  const wait =
    monthsToDays(rules, years * 12) * (ONE + heritageBonus(rules, to, 'integration.wait'))
  const fresh = {
    from: coreOf,
    integrateOn: state.day + Math.ceil(wait / ONE),
    integration: null,
  }
  // Unowned land is no one's to hold as non-core, but remembers whose core it was.
  const conquest = to === null ? (coreOf === null ? null : fresh) : to === coreOf ? null : fresh
  // A settled colony is a colony of its settler only: anyone else's is ordinary land.
  const rest: ProvinceState = { ...here }
  delete rest.colony
  let s: GameState = {
    ...state,
    provinces: {
      ...state.provinces,
      [province]: {
        ...rest,
        owner: to,
        // A country whose faction keeps no slaves frees them all; unowned land keeps none.
        slaves: keepsSlaves(rules, to) ? here.slaves : 0,
        // Its workers leave their jobs; its buildings hire again under the new owner.
        staff: here.buildings.map(() => EMPTY_STAFF),
        conquest,
        construction: null,
        revolt: false,
        occupier: null,
        siege: null,
      },
    },
    trade: {
      ...state.trade,
      routes: state.trade.routes.filter(
        (r) => !(r.kind === 'domestic' && r.province === province && r.owner === from),
      ),
    },
    navy: withoutPortTargets(state.navy, province),
  }
  if (from !== null && s.countries[from]) {
    const old = s.countries[from]!
    const modifiers = old.modifiers.filter((m) => m.province !== province)
    const capital = old.capital === province ? newCapital(s, rules, from) : old.capital
    s = { ...s, countries: { ...s.countries, [from]: { ...old, modifiers, capital } } }
  }
  if (from !== null && region) s = withoutLostRegion(s, rules, from, region)
  s = recordCede(s, from, to)
  return region && rules.military.war.cores.wholeRegions.includes(region)
    ? coreWholeRegions(s, rules, [region])
    : s
}

/** On a 1st: each whole Kush region with one owner becomes its core. (Other conquests become cores by integrating.) */
export function coresDay(state: GameState, rules: GameRules): GameState {
  return coreWholeRegions(state, rules, rules.military.war.cores.wholeRegions)
}
