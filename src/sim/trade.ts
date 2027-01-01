import type { ProvinceRules } from './economy-rules'
import { hasTreaty, relationOf, wholePoints } from './diplomacy'
import { monthOfTax } from './event-effects'
import { mul, mulWide, ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'
import { staffedEffects, workingBuildings, worksAs } from './classes'
import { researchBonus } from './research'
import { merchantsStat } from './research-rules'
import { atWar, guaranteedTrade } from './war'
import type { TradeGood } from './trade-rules'

// Trade routes as plain data: who opened them, where they go, what they carry, their merchants and trade
// relationship. A route runs every day unless its owner stopped it or something blocks it.

/**
 * Why a route moved less than its capacity on its last day: the first limit that bit. `price` is a middleman
 * route's: its buyer pays no more than its seller asks.
 */
export type RouteLimit = 'cargo' | 'spare' | 'wants' | 'gold' | 'price'

/** Why a route can't run: no path, the partner refuses (relationship), or an embargo either way. */
export type RouteBlock = 'war' | 'noPath' | 'refuses' | 'embargo'

export interface RouteMonth {
  /** Units moved (≥ 0). */
  moved: Fixed
  /** Gold paid (< 0) or received (> 0), for the route's owner. */
  gold: Fixed
  /** The owner's tariff. */
  tariff: Fixed
}

interface RouteBase {
  id: string
  owner: string
  merchants: number
  /** Trade relationship, Fixed points 0..100. */
  relationship: Fixed
  /** Stopped by the owner's command. */
  stopped: boolean
  since: number
  month: RouteMonth
  lastMonth: RouteMonth | null
  /** The limit that bit on the last day it ran; null when it moved its capacity or hasn't run. */
  limit: RouteLimit | null
}

export type Route =
  | (RouteBase & {
      kind: 'international'
      partner: string
      good: TradeGood
      direction: 'buy' | 'sell'
    })
  | (RouteBase & { kind: 'domestic'; province: string })
  /** Carries `good` from one foreign country to another for the difference in price; its merchants come in pairs. */
  | (RouteBase & { kind: 'middleman'; seller: string; buyer: string; good: TradeGood })

export type MiddlemanRoute = Extract<Route, { kind: 'middleman' }>

/** The countries `route` reaches abroad: its partner, or its seller and its buyer; none for a domestic one. */
export function routeEnds(route: Route): readonly string[] {
  if (route.kind === 'domestic') return []
  return route.kind === 'middleman' ? [route.seller, route.buyer] : [route.partner]
}

/** The merchants that carry one merchant's load on a route of `kind`: a middleman route takes one at each end. */
export const merchantsPerLoad = (kind: Route['kind']): number => (kind === 'middleman' ? 2 : 1)

export interface TradeState {
  /** In opening order: the order they run in. */
  routes: readonly Route[]
  /** The next route's number: route IDs are `route-<n>`. */
  next: number
  /** The goods other countries' routes may sell the player. */
  imports: Readonly<Record<TradeGood, boolean>>
}

export const EMPTY_MONTH: RouteMonth = { moved: 0, gold: 0, tariff: 0 }

/**
 * What the player lets others sell it at first: what its people eat and use. The rest would spend its gold on goods
 * it never asked for.
 */
export const STARTING_IMPORTS: TradeState['imports'] = {
  food: true,
  luxuries: true,
  goods: false,
  minerals: false,
  equipment: false,
  coal: false,
}

export function startingTrade(): TradeState {
  return { routes: [], next: 1, imports: STARTING_IMPORTS }
}

/** Whether a route of `owner`'s with `partner` would sell the player a good it doesn't accept. */
export function importsRefused(
  state: GameState,
  owner: string,
  partner: string,
  good: TradeGood,
  direction: 'buy' | 'sell',
): boolean {
  return (
    direction === 'sell' &&
    partner === state.player &&
    owner !== state.player &&
    !state.trade.imports[good]
  )
}

/**
 * The merchants every building of `country` gives (its terrain's overlay, with its Merchant Charters), and
 * those on its routes.
 */
export function merchantsOf(
  state: GameState,
  rules: GameRules,
  country: string,
): { total: number; working: number } {
  let total = 0
  for (const p of ownedBy(state, rules, country)) {
    for (const { building, staffing } of workingBuildings(state, rules, p.key)) {
      const merchants = building.inTerrain[p.terrain]?.merchants ?? building.effects.merchants
      if (merchants > 0) {
        // Its Merchant Charters' merchants are its own: staffing scales them with the rest.
        const research = researchBonus(state, rules, country, merchantsStat(building.id))
        const all = merchants + Math.floor(research / ONE)
        total += staffedEffects({ ...building.effects, merchants: all }, staffing).merchants
      }
    }
  }
  const working = state.trade.routes
    .filter((r) => r.owner === country)
    .reduce((sum, r) => sum + r.merchants, 0)
  return { total, working }
}

/** Whether `from` may trade through `country`'s land, or with it: whole points at least `acceptBelow`. */
function trusted(state: GameState, rules: GameRules, from: string, country: string): boolean {
  return wholePoints(relationOf(state, from, country)) >= rules.trade.acceptBelow
}

type Path = 'land' | 'sea' | null

/**
 * What a path reads of the map, as text: each province's owner and whether it has a trading port. Worked out
 * once a provinces object.
 */
const MAP_KEYS = new WeakMap<GameState['provinces'], string>()

function mapKey(state: GameState, rules: GameRules): string {
  let key = MAP_KEYS.get(state.provinces)
  if (key === undefined) {
    const parts: string[] = []
    for (const p of rules.provinces) {
      const here = state.provinces[p.key]
      if (!here?.owner) continue
      const port = worksAs(state, rules, p.key, 'port')
      parts.push(`${p.key}=${here.owner}${port ? '+' : ''}`)
    }
    key = parts.join(',')
    MAP_KEYS.set(state.provinces, key)
  }
  return key
}

/** The countries `from` trusts, as text: worked out once a relations object and country. */
const TRUSTS = new WeakMap<GameState['diplomacy']['relations'], Map<string, string>>()

function trustKey(state: GameState, rules: GameRules, from: string): string {
  let byFrom = TRUSTS.get(state.diplomacy.relations)
  if (!byFrom) TRUSTS.set(state.diplomacy.relations, (byFrom = new Map()))
  let key = byFrom.get(from)
  if (key === undefined) {
    key = rules.countries.filter((c) => c !== from && trusted(state, rules, from, c)).join(',')
    byFrom.set(from, key)
  }
  return key
}

/** The countries `from` is at war with, as text: worked out once a list of wars and country. */
const WARS = new WeakMap<GameState['war']['wars'], Map<string, string>>()

function warKey(state: GameState, rules: GameRules, from: string): string {
  const { wars } = state.war
  let byFrom = WARS.get(wars)
  if (!byFrom) WARS.set(wars, (byFrom = new Map()))
  let key = byFrom.get(from)
  if (key === undefined) {
    key = wars.length === 0 ? '' : rules.countries.filter((c) => atWar(state, from, c)).join(',')
    byFrom.set(from, key)
  }
  return key
}

interface FoundPath {
  path: Path
  /** The ports it may land at to go on overland; none for a path straight there. */
  landings: readonly string[]
}

/**
 * Paths already found, by what a search reads: the map's owners and ports, whom `from` trusts and whom it fights.
 * Only the latest map is kept, so a day's relations creeping by fractions search nothing again.
 */
const PATHS = new WeakMap<GameRules, { map: string; paths: Map<string, FoundPath> }>()

function findPath(state: GameState, rules: GameRules, from: string, to: string): FoundPath {
  const map = mapKey(state, rules)
  let found = PATHS.get(rules)
  if (found?.map !== map) PATHS.set(rules, (found = { map, paths: new Map() }))
  const key = `${from}>${to}|${trustKey(state, rules, from)}|${warKey(state, rules, from)}`
  let path = found.paths.get(key)
  if (path === undefined) {
    path = searchPath(state, rules, from, to)
    found.paths.set(key, path)
  }
  return path
}

/**
 * How `from` reaches `to`: by sea when both have a trading port on one body of water, else by land, else by sea to
 * a friendly port and on overland (`landingPorts`), else null.
 */
export function routePath(state: GameState, rules: GameRules, from: string, to: string): Path {
  return findPath(state, rules, from, to).path
}

/**
 * The trading ports where `from`'s goods may land on their way to `to`, in map order: third countries', on `from`'s
 * waters, from which land it may cross (trusted, and not at war with it) reaches `to`. None when it reaches `to`
 * without them.
 */
export function landingPorts(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
): readonly string[] {
  return findPath(state, rules, from, to).landings
}

function searchPath(state: GameState, rules: GameRules, from: string, to: string): FoundPath {
  // Port to port goes by sea, even when a land path exists.
  const ports = (country: string) =>
    ownedBy(state, rules, country).filter((p) => worksAs(state, rules, p.key, 'port'))
  const waters = new Set(ports(from).flatMap((p) => p.waters))
  const onWaters = (p: ProvinceRules) => p.waters.some((w) => waters.has(w))
  if (ports(to).some(onWaters)) return { path: 'sea', landings: [] }
  const byKey = new Map(rules.provinces.map((p) => [p.key, p]))
  const ownerAt = (key: string) => state.provinces[key]?.owner ?? null
  /** Every province reached from `country`'s over land `crosses` lets it cross; `stop` ends it early. */
  const spread = (
    country: string,
    crosses: (owner: string) => boolean,
    stop: (owner: string | null) => boolean = () => false,
  ): Set<string> | 'stopped' => {
    const seen = new Set<string>()
    const queue: string[] = []
    for (const p of ownedBy(state, rules, country)) {
      seen.add(p.key)
      queue.push(p.key)
    }
    // Read by index: `shift` would move the whole queue at every step.
    for (let i = 0; i < queue.length; i++) {
      const here = byKey.get(queue[i]!)!
      if (stop(ownerAt(here.key))) return 'stopped'
      for (const n of here.neighbors) {
        if (seen.has(n) || !byKey.has(n)) continue
        const owner = ownerAt(n)
        if (owner !== null && owner !== from && owner !== to && !crosses(owner)) continue
        seen.add(n)
        queue.push(n)
      }
    }
    return seen
  }
  const overland = spread(
    from,
    (owner) => trusted(state, rules, from, owner),
    (owner) => owner === to,
  )
  if (overland === 'stopped') return { path: 'land', landings: [] }
  // Outward from the partner's land, to every port that could send goods on to it.
  if (waters.size === 0) return { path: null, landings: [] }
  const reached = spread(
    to,
    (owner) => trusted(state, rules, from, owner) && !atWar(state, from, owner),
  ) as Set<string>
  const landings = rules.provinces
    .filter((p) => reached.has(p.key) && onWaters(p) && worksAs(state, rules, p.key, 'port'))
    .filter((p) => ![null, from, to].includes(ownerAt(p.key)))
    .map((p) => p.key)
  return { path: landings.length > 0 ? 'sea' : null, landings }
}

/** Why an international route between them can't run now, or null. Checked: embargo, refuses, noPath. */
export function routeBlock(
  state: GameState,
  rules: GameRules,
  owner: string,
  partner: string,
): RouteBlock | null {
  if (atWar(state, owner, partner)) return 'war'
  if (
    hasTreaty(state, rules, 'embargo', owner, partner) ||
    hasTreaty(state, rules, 'embargo', partner, owner)
  ) {
    return 'embargo'
  }
  if (!guaranteedTrade(state, owner, partner) && !trusted(state, rules, owner, partner)) {
    return 'refuses'
  }
  if (routePath(state, rules, owner, partner) === null) return 'noPath'
  return null
}

/**
 * A route's gold's worth a month before research, at the goods' values: a merchant's (its own at home) ×
 * merchants (pairs of them, for a middleman) × relationship ÷ 100.
 */
export function baseCapacity(rules: GameRules, route: Route): Fixed {
  const { merchantGoldPerMonth, domestic } = rules.trade
  const each = route.kind === 'domestic' ? domestic.merchantGoldPerMonth : merchantGoldPerMonth
  // Wide: many merchants' gold times a Fixed share passes 2^53 before the division brings it back.
  const loads = route.merchants / merchantsPerLoad(route.kind)
  return mulWide(each * loads, roundDiv(route.relationship, 100))
}

/** A route's gold's worth a month, at the goods' values: `baseCapacity` × (1 + its owner's Trade Contracts). */
export function monthlyCapacity(state: GameState, rules: GameRules, route: Route): Fixed {
  const stat = route.kind === 'domestic' ? 'trade.domesticCapacity' : 'trade.capacity'
  return mulWide(baseCapacity(rules, route), ONE + researchBonus(state, rules, route.owner, stat))
}

/** Running today: not stopped by its owner and, abroad, not blocked or selling the player what it refuses. */
export function isActive(state: GameState, rules: GameRules, route: Route): boolean {
  if (route.stopped) return false
  if (route.kind === 'domestic') return true
  const { owner, good } = route
  const refused =
    route.kind === 'middleman'
      ? importsRefused(state, owner, route.buyer, good, 'sell')
      : importsRefused(state, owner, route.partner, good, route.direction)
  return !refused && routeEnds(route).every((end) => routeBlock(state, rules, owner, end) === null)
}

/** Gold a route costs to open: max(monthOfTax × monthsOfTax, minGold); domestic: × domesticShare. */
export function openingCost(
  state: GameState,
  rules: GameRules,
  country: string,
  kind: Route['kind'],
): Fixed {
  const { open } = rules.trade
  const abroad = Math.max(monthOfTax(state, rules, country) * open.monthsOfTax, open.minGold)
  return kind === 'domestic' ? mul(abroad, open.domesticShare) : abroad
}

/** Gold changing an international route's good or direction costs: a share of opening one. */
export function editCost(state: GameState, rules: GameRules, country: string): Fixed {
  return mul(openingCost(state, rules, country, 'international'), rules.trade.open.editShare)
}

/**
 * Merchants over each country's total come off its newest routes first; a route left with none is
 * closed. A middleman route gives up whole pairs. Returns `state` itself when every country has merchants enough.
 */
export function fitMerchants(state: GameState, rules: GameRules): GameState {
  let routes: Route[] | null = null
  for (const country of rules.countries) {
    const { total, working } = merchantsOf(state, rules, country)
    let over = working - total
    if (over <= 0) continue
    routes ??= [...state.trade.routes]
    for (let i = routes.length - 1; i >= 0 && over > 0; i--) {
      const route = routes[i]!
      if (route.owner !== country) continue
      const load = merchantsPerLoad(route.kind)
      const taken = Math.min(Math.ceil(over / load) * load, route.merchants)
      over -= taken
      if (taken === route.merchants) routes.splice(i, 1)
      else routes[i] = { ...route, merchants: route.merchants - taken }
    }
  }
  return routes === null ? state : { ...state, trade: { ...state.trade, routes } }
}
