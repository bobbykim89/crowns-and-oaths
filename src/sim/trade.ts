import { hasTreaty, relationOf, wholePoints } from './diplomacy'
import { monthOfTax } from './event-effects'
import { mul, mulWide, ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { buildingWorks, ownedBy } from './ownership'
import { researchBonus } from './research'
import { merchantsStat } from './research-rules'
import { atWar, guaranteedTrade } from './war'
import type { TradeGood } from './trade-rules'

// Trade routes as plain data: who opened them, where they go, what they carry, their merchants and trade
// relationship. A route runs every day unless its owner stopped it or something blocks it.

/** Why a route moved less than its capacity on its last day: the first limit that bit. */
export type RouteLimit = 'cargo' | 'spare' | 'wants' | 'gold'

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

export interface TradeState {
  /** In opening order: the order they run in. */
  routes: readonly Route[]
  /** The next route's number: route IDs are `route-<n>`. */
  next: number
}

export const EMPTY_MONTH: RouteMonth = { moved: 0, gold: 0, tariff: 0 }

export function startingTrade(): TradeState {
  return { routes: [], next: 1 }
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
    for (const id of state.provinces[p.key]?.buildings ?? []) {
      const building = rules.buildings.find((b) => b.id === id)
      if (!building || !buildingWorks(state, building, p.key)) continue
      const merchants = building.inTerrain[p.terrain]?.merchants ?? building.effects.merchants
      if (merchants > 0) {
        const research = researchBonus(state, rules, country, merchantsStat(building.id))
        total += merchants + Math.floor(research / ONE)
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
 * Paths already found, by the (never changed) objects they read: the rules, the provinces' state and the
 * relations. A day's routes ask the same pair several times; the search runs once.
 */
const PATHS = new WeakMap<
  GameRules,
  WeakMap<GameState['provinces'], WeakMap<GameState['diplomacy']['relations'], Map<string, Path>>>
>()

/** How `from` reaches `to`: by sea when both have a trading port on one body of water, else by land, else null. */
export function routePath(state: GameState, rules: GameRules, from: string, to: string): Path {
  let byProvinces = PATHS.get(rules)
  if (!byProvinces) PATHS.set(rules, (byProvinces = new WeakMap()))
  let byRelations = byProvinces.get(state.provinces)
  if (!byRelations) byProvinces.set(state.provinces, (byRelations = new WeakMap()))
  let paths = byRelations.get(state.diplomacy.relations)
  if (!paths) byRelations.set(state.diplomacy.relations, (paths = new Map()))
  const key = `${from}>${to}`
  let path = paths.get(key)
  if (path === undefined) {
    path = searchPath(state, rules, from, to)
    paths.set(key, path)
  }
  return path
}

function searchPath(state: GameState, rules: GameRules, from: string, to: string): Path {
  // Port to port goes by sea, even when a land path exists.
  const ports = (country: string) =>
    ownedBy(state, rules, country).filter((p) =>
      (state.provinces[p.key]?.buildings ?? []).some(
        (id) => rules.buildings.find((b) => b.id === id)?.effects.port,
      ),
    )
  const waters = new Set(ports(from).flatMap((p) => p.waters))
  if (ports(to).some((p) => p.waters.some((w) => waters.has(w)))) return 'sea'
  const byKey = new Map(rules.provinces.map((p) => [p.key, p]))
  const ownerAt = (key: string) => state.provinces[key]?.owner ?? null
  const passable = (key: string) => {
    if (!byKey.has(key)) return false
    const owner = ownerAt(key)
    return owner === null || owner === from || owner === to || trusted(state, rules, from, owner)
  }
  const seen = new Set<string>()
  const queue: string[] = []
  for (const p of ownedBy(state, rules, from)) {
    seen.add(p.key)
    queue.push(p.key)
  }
  while (queue.length > 0) {
    const here = byKey.get(queue.shift()!)!
    if (ownerAt(here.key) === to) return 'land'
    for (const n of here.neighbors) {
      if (seen.has(n) || !passable(n)) continue
      seen.add(n)
      queue.push(n)
    }
  }
  return null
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
 * A route's gold's worth a month: merchantGoldPerMonth × merchants × relationship ÷ 100 × (1 + its owner's
 * Trade Contracts).
 */
export function monthlyCapacity(state: GameState, rules: GameRules, route: Route): Fixed {
  // Wide: many merchants' gold times a Fixed share passes 2^53 before the division brings it back.
  const base = mulWide(
    rules.trade.merchantGoldPerMonth * route.merchants,
    roundDiv(route.relationship, 100),
  )
  return mulWide(base, ONE + researchBonus(state, rules, route.owner, 'trade.capacity'))
}

/** Running today: not stopped by its owner and, abroad, not blocked. */
export function isActive(state: GameState, rules: GameRules, route: Route): boolean {
  if (route.stopped) return false
  return route.kind === 'domestic' || routeBlock(state, rules, route.owner, route.partner) === null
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

/**
 * Merchants over each country's total come off its newest routes first; a route left with none is
 * closed. Returns `state` itself when every country has merchants enough.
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
      const taken = Math.min(over, route.merchants)
      over -= taken
      if (taken === route.merchants) routes.splice(i, 1)
      else routes[i] = { ...route, merchants: route.merchants - taken }
    }
  }
  return routes === null ? state : { ...state, trade: { ...state.trade, routes } }
}
