import { isDormant } from './faction-rules'
import { fixed, mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { dealPrice, luxuryWorth } from './deals'
import { dayFlows, withLuxuries } from './first-day'
import { priceOf, spareOf, stockLevels, wantOf } from './market'
import { cargoOf, routeNeed } from './navy'
import { ownedBy } from './ownership'
import {
  EMPTY_MONTH,
  monthlyCapacity,
  openingCost,
  routePath,
  type MiddlemanRoute,
  type Route,
} from './trade'
import { buyable, payableBy, routeGrowth, sellable, sellsWholeStock, tradeBonus } from './trade-day'
import type { TradeGood } from './trade-rules'
import { atWar } from './war'

// What a route would bring its owner before it opens: the player's Trade panel shows it, and the AI chooses by it.

/** A route `country` might open abroad. */
export interface RouteOffer {
  partner: string
  good: TradeGood
  direction: 'buy' | 'sell'
}

/** One month for the route's owner: the units moved, the gold received (> 0) or paid (< 0), and its tariff. */
export interface MonthFigures {
  units: Fixed
  gold: Fixed
  tariff: Fixed
}

export interface RouteForecast {
  /** What a unit costs on the route this month (`dealPrice`), and that as a ratio of the good's value. */
  price: Fixed
  factor: Fixed
  /** The first month, at the starting trade relationship. */
  first: MonthFigures
  /** A month at a full trade relationship, a stock's gap or spare spread over a year. */
  grown: MonthFigures
  opening: Fixed
  /** The months until a sale has paid back its opening; null for a purchase, or past `PAYBACK_MONTHS`. */
  paybackMonths: number | null
  /**
   * `grown`'s units at the owner's own price: of food and luxuries, which don't keep, only those it can use, and
   * none of a good it has no use for. A luxury counts for what it is worth to its people (`luxuryWorth`).
   */
  ownWorth: Fixed
}

/** What forecasts for one country share, worked out once: each partner's path, and its tariff by land and sea. */
export interface ForecastMemo {
  paths: Map<string, 'land' | 'sea' | null>
  tariffs: Map<boolean, Fixed>
}
export const newForecastMemo = (): ForecastMemo => ({ paths: new Map(), tariffs: new Map() })

export type Abroad = Extract<Route, { kind: 'international' }>
/** A route that carries goods between countries. */
export type Trading = Abroad | MiddlemanRoute

/** A full trade relationship. */
export const FULL = fixed(100)
const DAYS = 30
const YEAR_MONTHS = 12
/** The longest payback a forecast gives, in months. */
const PAYBACK_MONTHS = 240

/** The route `offer` would open: `merchants` at the starting relationship. */
export function newRoute(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: RouteOffer,
  merchants = 1,
): Abroad {
  return {
    id: 'route-new',
    owner: country,
    merchants,
    relationship: rules.trade.relationship.start,
    stopped: false,
    since: state.day,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'international',
    partner: offer.partner,
    good: offer.good,
    direction: offer.direction,
  }
}

/** The countries `route` carries its good from and to. */
const sidesOf = (route: Trading): { from: string; to: string } =>
  route.kind === 'middleman'
    ? { from: route.seller, to: route.buyer }
    : route.direction === 'sell'
      ? { from: route.owner, to: route.partner }
      : { from: route.partner, to: route.owner }

/** Whether `r` and `other` are one owner's for the same offer: the same kind, good and two sides. */
function sameOffer(r: Route, other: Trading): boolean {
  if (r.kind !== other.kind || r.owner !== other.owner || r.good !== other.good) return false
  const [a, b] = [sidesOf(r), sidesOf(other)]
  return a.from === b.from && a.to === b.to
}

/** The cargo ships its owner's other routes than `route` need. */
export function otherNeed(state: GameState, rules: GameRules, route: Trading): number {
  let need = 0
  for (const r of state.trade.routes)
    if (r.owner === route.owner && !sameOffer(r, route)) need += routeNeed(state, rules, r)
  return need
}

/** The share of `route`'s trade its owner's cargo ships would carry by sea, with its other routes. */
export function cargoCut(state: GameState, rules: GameRules, route: Trading): Fixed {
  const need = routeNeed(state, rules, route) + otherNeed(state, rules, route)
  const cargo = cargoOf(state, rules, route.owner)
  return need === 0 || cargo >= need ? ONE : ratio(cargo, need)
}

/** The units of `good` other routes than `except` (a country's, for an offer) moved last month to or from `country`. */
function traded(
  state: GameState,
  country: string,
  good: TradeGood,
  side: 'in' | 'out',
  except: Trading | null,
): Fixed {
  let units = 0
  for (const r of state.trade.routes) {
    if (r.kind === 'domestic' || r.good !== good) continue
    if (sidesOf(r)[side === 'in' ? 'to' : 'from'] !== country) continue
    if (except !== null && sameOffer(r, except)) continue
    units += r.lastMonth?.moved ?? 0
  }
  return units
}

/** The units a month `country` makes of `good` beyond what it uses (below 0 when it uses more). */
function monthBalance(state: GameState, rules: GameRules, country: string, good: TradeGood): Fixed {
  if (good === 'luxuries') return 0
  const { made, used } = dayFlows(state, rules, country)[good]
  return DAYS * (made - used)
}

/** `amount` (≥ 0), or, at 0, how far `country`'s stock of `good` stands past `level` the other way (≤ 0). */
function gap(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  level: 'want' | 'spare',
  amount: Fixed,
): Fixed {
  if (amount > 0 || good === 'luxuries') return amount
  const over =
    state.countries[country]!.stock[good] - stockLevels(state, rules, country, good)[level]
  return Math.min(0, level === 'want' ? 0 - over : over)
}

/** The country at the other side of `route` from `country`, which it sells its good to. */
const sellerTo = (country: string, route: Trading | null) => {
  if (route === null) return undefined
  const { from, to } = sidesOf(route)
  return to === country ? from : to
}

/** Units a route may move: `monthly` every month for good, and `once` from a stock (below 0: it fills first). */
export interface Supply {
  monthly: Fixed
  once: Fixed
}

/** The most `supply` allows over its first `months` together. */
const within = ({ monthly, once }: Supply, months: number): Fixed =>
  Math.max(0, months * monthly + once)

/** The most `supply` allows a month, its stock's part spread over `months`. */
export const perMonth = ({ monthly, once }: Supply, months = YEAR_MONTHS): Fixed =>
  Math.max(0, monthly + Math.floor(once / months))

/**
 * The units of `good` `country` wants from abroad: a month, what it uses beyond what it makes and other routes
 * (than `except`) bring; and once, `want`, the gap in its stock. A stock above its want is used up first.
 * Luxuries: 30 of today's a month.
 */
export function needed(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  except: Trading | null,
  want: Fixed,
): Supply {
  if (good === 'luxuries') return { monthly: DAYS * want, once: 0 }
  const short = -monthBalance(state, rules, country, good)
  return {
    monthly: Math.max(0, short - traded(state, country, good, 'in', except)),
    once: gap(state, rules, country, good, 'want', want),
  }
}

/** The units of `good` a month `country` wants from abroad (`needed`), over the next `months`. */
export function monthNeed(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  except: Trading | null = null,
  want: Fixed = wantOf(state, rules, country, good, undefined, sellerTo(country, except)),
  months = YEAR_MONTHS,
): Fixed {
  return perMonth(needed(state, rules, country, good, except, want), months)
}

/**
 * The units of `good` `country` can spare: a month, what it makes beyond what it uses and other routes (than
 * `except`) take; and once, `spare`, its stock's. A stock below what it keeps fills first, unless it sells its
 * `whole` stock. Luxuries: 30 of today's a month.
 */
export function spared(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  except: Trading | null,
  spare: Fixed,
  whole = false,
): Supply {
  if (good === 'luxuries') return { monthly: DAYS * spare, once: 0 }
  const beyond = monthBalance(state, rules, country, good)
  return {
    monthly: Math.max(0, beyond - traded(state, country, good, 'out', except)),
    once: whole ? spare : gap(state, rules, country, good, 'spare', spare),
  }
}

/** The units of `good` a month `country` can spare (`spared`), over the next `months`. */
export function monthSurplus(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  except: Trading | null = null,
  spare: Fixed = spareOf(state, rules, country, good),
  months = YEAR_MONTHS,
  whole = false,
): Fixed {
  return perMonth(spared(state, rules, country, good, except, spare, whole), months)
}

/** The share of a route's gold `country` earns as its tariff, by land or `sea`. */
export function tariffShare(
  state: GameState,
  rules: GameRules,
  country: string,
  sea: boolean,
  memo: ForecastMemo = newForecastMemo(),
): Fixed {
  let share = memo.tariffs.get(sea)
  if (share === undefined) {
    share = mulWide(rules.trade.tariff, ONE + tradeBonus(state, rules, country, sea).total)
    memo.tariffs.set(sea, share)
  }
  return share
}

/** How `country` reaches `partner`, looked up once a memo. */
export function pathOf(
  state: GameState,
  rules: GameRules,
  country: string,
  partner: string,
  memo: ForecastMemo,
): 'land' | 'sea' | null {
  let path = memo.paths.get(partner)
  if (path === undefined) {
    path = routePath(state, rules, country, partner)
    memo.paths.set(partner, path)
  }
  return path
}

/**
 * How a route of `country` would reach `partner`; null when it can't be reached, has no land, is dormant or is at war
 * with it. A partner that refuses trade is still reached.
 */
export function reachOf(
  state: GameState,
  rules: GameRules,
  country: string,
  partner: string,
  memo: ForecastMemo,
): 'land' | 'sea' | null {
  if (!state.countries[country] || !state.countries[partner] || partner === country) return null
  if (ownedBy(state, rules, partner).length === 0 || isDormant(state, rules, partner)) return null
  if (atWar(state, country, partner)) return null
  return pathOf(state, rules, country, partner, memo)
}

/** What `route` carries in a month at `relationship`, in units; `cut` to its owner's cargo ships. */
export function carriedAt(
  state: GameState,
  rules: GameRules,
  route: Trading,
  relationship: Fixed,
  cut: boolean,
): Fixed {
  const at = { ...route, relationship }
  const gold = monthlyCapacity(state, rules, at)
  return ratio(
    cut ? mulWide(gold, cargoCut(state, rules, at)) : gold,
    rules.trade.values[route.good],
  )
}

/**
 * The months until `route` has earned back `opening`, its relationship growing toward full, where it carries `full`
 * units, a stock selling and a gap filling only once; null past `PAYBACK_MONTHS`. `first` is its first month,
 * `affordable` what its buyer can pay for in one, and `earns` what units bring.
 */
export function paybackOf(
  state: GameState,
  rules: GameRules,
  route: Trading,
  opening: Fixed,
  first: MonthFigures,
  full: Fixed,
  limits: { supply: Supply; demand: Supply | null; affordable: Fixed },
  earns: (units: Fixed) => MonthFigures,
): number | null {
  const { supply, demand, affordable } = limits
  const growth = routeGrowth(state, rules, route)
  let { relationship } = route
  let moved = first.units
  let earned = first.gold + first.tariff
  let months = 1
  while (earned < opening && months < PAYBACK_MONTHS) {
    relationship = Math.min(FULL, relationship + growth)
    months += 1
    const wanted = demand === null ? Infinity : within(demand, months)
    const left = Math.max(0, Math.min(within(supply, months), wanted) - moved)
    const units = Math.min(mulWide(full, ratio(relationship, FULL)), affordable, left)
    const { gold, tariff } = earns(units)
    moved += units
    earned += gold + tariff
  }
  return earned >= opening ? months : null
}

/**
 * What a route for `offer` with `merchants` would bring `country`, at this month's prices; null when the partner has
 * no land, is dormant or at war with it, or can't be reached. A partner that refuses trade still has one. By sea it
 * carries what `country`'s own cargo ships allow or, with the `fleet` it needed, its all.
 */
export function routeForecast(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: RouteOffer,
  memo: ForecastMemo = newForecastMemo(),
  merchants = 1,
  fleet: 'own' | 'needed' = 'own',
): RouteForecast | null {
  const { partner, good } = offer
  const owner = state.countries[country]
  const there = state.countries[partner]
  if (!owner || !there) return null
  const path = reachOf(state, rules, country, partner, memo)
  if (path === null) return null
  const sea = path === 'sea'
  const cut = sea && fleet === 'own'

  const route = newRoute(state, rules, country, offer, merchants)
  const sells = offer.direction === 'sell'
  const [sellerId, buyerId] = sells ? [country, partner] : [partner, country]
  const buyer = sells ? there : owner
  const price = dealPrice(state, rules, sellerId, buyerId, good, partner)
  const value = rules.trade.values[good]

  const share = tariffShare(state, rules, country, sea, memo)
  const month = (units: Fixed): MonthFigures => {
    const paid = mulWide(units, price)
    return { units, gold: sells ? paid : 0 - paid, tariff: mulWide(paid, share) }
  }
  const carried = (relationship: Fixed) => carriedAt(state, rules, route, relationship, cut)

  const spare = sellable(state, rules, route, withLuxuries(state, rules, sellerId))
  const want = buyable(state, rules, route, withLuxuries(state, rules, buyerId))
  const affordable = ratio(payableBy(state, rules, route, buyer), price)
  const supply = spared(state, rules, sellerId, good, route, spare, sellsWholeStock(state, route))
  const demand = want === null ? null : needed(state, rules, buyerId, good, route, want)
  /** The most the two sides and the buyer's gold allow a month, over the next `months`. */
  const limit = (months: number) =>
    Math.min(
      perMonth(supply, months),
      demand === null ? Infinity : perMonth(demand, months),
      affordable,
    )
  const full = carried(FULL)
  const first = month(Math.min(carried(route.relationship), limit(1)))
  const grown = month(Math.min(full, limit(YEAR_MONTHS)))
  let used = grown.units
  if (!sells) {
    if (good === 'food' || good === 'luxuries') {
      const wanted = wantOf(
        state,
        rules,
        country,
        good,
        withLuxuries(state, rules, country),
        partner,
      )
      used = Math.min(used, monthNeed(state, rules, country, good, route, wanted))
    } else if (stockLevels(state, rules, country, good).want <= 0) {
      // It has no use for it: coal it doesn't burn, or minerals with nothing to work them.
      used = 0
    }
  }

  const opening = openingCost(state, rules, country, 'international')
  const paybackMonths =
    sells && first.units > 0
      ? paybackOf(state, rules, route, opening, first, full, { supply, demand, affordable }, month)
      : null
  const own = priceOf(state, rules, country, good)
  const worth =
    good === 'luxuries' && !sells ? mulWide(own, luxuryWorth(state, rules, partner, country)) : own
  return {
    price,
    factor: ratio(price, value),
    first,
    grown,
    opening,
    paybackMonths,
    ownWorth: mulWide(used, worth),
  }
}
