import { isDormant } from './faction-rules'
import { fixed, mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { dayFlows, priceOf, spareOf, wantOf } from './market'
import { cargoOf, routeNeed } from './navy'
import { ownedBy } from './ownership'
import { EMPTY_MONTH, monthlyCapacity, openingCost, routePath, type Route } from './trade'
import { buyable, payableBy, routeGrowth, sellable, tradeBonus } from './trade-day'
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
  /** The partner's price this month, and that price as a ratio of the good's value. */
  price: Fixed
  factor: Fixed
  /** The first month, at the starting trade relationship. */
  first: MonthFigures
  /** A month at a full trade relationship, a stock's gap or spare spread over a year. */
  grown: MonthFigures
  opening: Fixed
  /** The months until a sale has paid back its opening; null for a purchase, or past `PAYBACK_MONTHS`. */
  paybackMonths: number | null
  /** `grown`'s units at the owner's own price. */
  ownWorth: Fixed
}

/** What forecasts for one country share, worked out once: each partner's path, and its tariff by land and sea. */
export interface ForecastMemo {
  paths: Map<string, 'land' | 'sea' | null>
  tariffs: Map<boolean, Fixed>
}
export const newForecastMemo = (): ForecastMemo => ({ paths: new Map(), tariffs: new Map() })

type Abroad = Extract<Route, { kind: 'international' }>

const FULL = fixed(100)
const DAYS = 30
const YEAR_MONTHS = 12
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

const sameOffer = (r: Route, country: string, offer: RouteOffer) =>
  r.kind === 'international' &&
  r.owner === country &&
  r.partner === offer.partner &&
  r.good === offer.good &&
  r.direction === offer.direction

/** The share of `route`'s trade its owner's cargo ships would carry by sea, with its other routes. */
export function cargoCut(state: GameState, rules: GameRules, route: Abroad): Fixed {
  let need = routeNeed(state, rules, route)
  for (const r of state.trade.routes)
    if (r.owner === route.owner && !sameOffer(r, route.owner, route))
      need += routeNeed(state, rules, r)
  const cargo = cargoOf(state, rules, route.owner)
  return need === 0 || cargo >= need ? ONE : ratio(cargo, need)
}

/** The units of `good` other routes than `except` (a country's, for an offer) moved last month to or from `country`. */
function traded(
  state: GameState,
  country: string,
  good: TradeGood,
  side: 'in' | 'out',
  except: Abroad | null,
): Fixed {
  let units = 0
  for (const r of state.trade.routes) {
    if (r.kind !== 'international' || r.good !== good) continue
    const to = r.direction === 'sell' ? r.partner : r.owner
    const from = r.direction === 'sell' ? r.owner : r.partner
    if ((side === 'in' ? to : from) !== country) continue
    if (except !== null && sameOffer(r, except.owner, except)) continue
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

/**
 * The units of `good` a month `country` goes on wanting from abroad: what it uses beyond what it makes and other
 * routes (than `except`) bring, and a twelfth of `want`, the gap in its stock, which fills only once. Luxuries:
 * 30 of today's.
 */
export function monthNeed(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  except: Abroad | null = null,
  want: Fixed = wantOf(state, rules, country, good),
): Fixed {
  if (good === 'luxuries') return DAYS * want
  const short = -monthBalance(state, rules, country, good)
  const lasting = Math.max(0, short - traded(state, country, good, 'in', except))
  return lasting + Math.floor(want / YEAR_MONTHS)
}

/**
 * The units of `good` a month `country` can go on sparing: what it makes beyond what it uses and other routes (than
 * `except`) take, and a twelfth of `spare`, its stock's. Luxuries: 30 of today's.
 */
export function monthSurplus(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  except: Abroad | null = null,
  spare: Fixed = spareOf(state, rules, country, good),
): Fixed {
  if (good === 'luxuries') return DAYS * spare
  const over = monthBalance(state, rules, country, good)
  const lasting = Math.max(0, over - traded(state, country, good, 'out', except))
  return lasting + Math.floor(spare / YEAR_MONTHS)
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
 * What a route for `offer` with `merchants` would bring `country`, at this month's prices; null when the partner has
 * no land, is dormant or at war with it, or can't be reached. A partner that refuses trade still has one.
 */
export function routeForecast(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: RouteOffer,
  memo: ForecastMemo = newForecastMemo(),
  merchants = 1,
): RouteForecast | null {
  const { partner, good } = offer
  const owner = state.countries[country]
  const there = state.countries[partner]
  if (!owner || !there || partner === country) return null
  if (ownedBy(state, rules, partner).length === 0 || isDormant(state, rules, partner)) return null
  if (atWar(state, country, partner)) return null
  const path = pathOf(state, rules, country, partner, memo)
  if (path === null) return null
  const sea = path === 'sea'

  const route = newRoute(state, rules, country, offer, merchants)
  const sells = offer.direction === 'sell'
  const [sellerId, buyerId] = sells ? [country, partner] : [partner, country]
  const seller = sells ? owner : there
  const buyer = sells ? there : owner
  const price = priceOf(state, rules, partner, good)
  const value = rules.trade.values[good]

  const share = tariffShare(state, rules, country, sea, memo)
  const month = (units: Fixed): MonthFigures => {
    const paid = mulWide(units, price)
    return { units, gold: sells ? paid : 0 - paid, tariff: mulWide(paid, share) }
  }
  /** What the route's merchants carry in a month at `relationship`, in units. */
  const carried = (relationship: Fixed) => {
    const at = { ...route, relationship }
    const gold = monthlyCapacity(state, rules, at)
    return ratio(sea ? mulWide(gold, cargoCut(state, rules, at)) : gold, value)
  }

  const spare = sellable(state, rules, route, seller)
  const want = buyable(state, rules, route, buyer)
  const affordable = ratio(payableBy(state, rules, route, buyer), price)
  const days = good === 'luxuries' ? DAYS : 1
  const trades = spare > 0 && want !== 0
  const firstLimit = Math.min(spare * days, want === null ? Infinity : want * days, affordable)
  const lastingLimit = Math.min(
    monthSurplus(state, rules, sellerId, good, route, spare),
    want === null ? Infinity : monthNeed(state, rules, buyerId, good, route, want),
    affordable,
  )
  const full = carried(FULL)
  const first = month(trades ? Math.min(carried(route.relationship), firstLimit) : 0)
  const grown = month(trades ? Math.min(full, lastingLimit) : 0)

  const opening = openingCost(state, rules, country, 'international')
  let paybackMonths: number | null = null
  if (sells && first.units > 0) {
    // Month by month, the relationship growing toward full.
    const growth = routeGrowth(state, rules, route)
    let relationship = route.relationship
    let earned = first.gold + first.tariff
    let months = 1
    while (earned < opening && months < PAYBACK_MONTHS) {
      relationship = Math.min(FULL, relationship + growth)
      const units = Math.min(mulWide(full, ratio(relationship, FULL)), lastingLimit)
      const paid = mulWide(units, price)
      earned += paid + mulWide(paid, share)
      months += 1
    }
    if (earned >= opening) paybackMonths = months
  }
  return {
    price,
    factor: ratio(price, value),
    first,
    grown,
    opening,
    paybackMonths,
    ownWorth: mulWide(grown.units, priceOf(state, rules, country, good)),
  }
}
