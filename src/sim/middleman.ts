import { mulWide, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { middlemanPrices, type MiddlemanOffer } from './deals'
import { withLuxuries } from './first-day'
import {
  carriedAt,
  FULL,
  needed,
  newForecastMemo,
  paybackOf,
  perMonth,
  reachOf,
  spared,
  tariffShare,
  type ForecastMemo,
  type MonthFigures,
} from './forecast'
import { spareOf, wantOf } from './market'
import { EMPTY_MONTH, merchantsPerLoad, openingCost, type MiddlemanRoute } from './trade'
import { partnerPays } from './trade-day'

// What a middleman route would bring its owner before it opens, as `forecast.ts` tells it of any other route.

export interface MiddlemanForecast {
  /** What the seller is paid for a unit this month, and what the buyer pays. */
  buys: Fixed
  sells: Fixed
  /** The first month, at the starting trade relationship; `gold` is the profit, and `tariff` that of both ends. */
  first: MonthFigures
  /** A month at a full trade relationship, a stock's gap or spare spread over a year. */
  grown: MonthFigures
  opening: Fixed
  /** The months until it has paid back its opening; null when it earns nothing or takes too long. */
  paybackMonths: number | null
}

/** The route `offer` would open: `pairs` of merchants at the starting relationship. */
export function newMiddleman(
  state: GameState,
  rules: GameRules,
  owner: string,
  { seller, buyer, good }: MiddlemanOffer,
  pairs: number,
): MiddlemanRoute {
  return {
    id: 'route-new',
    owner,
    merchants: pairs * merchantsPerLoad('middleman'),
    relationship: rules.trade.relationship.start,
    stopped: false,
    since: state.day,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'middleman',
    seller,
    buyer,
    good,
  }
}

/**
 * What a middleman route for `offer` with `pairs` of merchants would bring `owner`, at this month's prices; null when
 * either end has no land, is dormant or at war with it, or can't be reached. An end that refuses trade still has one.
 * With an end by sea it carries what `owner`'s own cargo ships allow or, with the `fleet` it needed, its all.
 */
export function middlemanForecast(
  state: GameState,
  rules: GameRules,
  owner: string,
  offer: MiddlemanOffer,
  memo: ForecastMemo = newForecastMemo(),
  pairs = 1,
  fleet: 'own' | 'needed' = 'own',
): MiddlemanForecast | null {
  const { seller, buyer, good } = offer
  if (seller === buyer) return null
  const from = reachOf(state, rules, owner, seller, memo)
  const to = reachOf(state, rules, owner, buyer, memo)
  if (from === null || to === null) return null
  const [fromSea, toSea] = [from === 'sea', to === 'sea']
  const cut = (fromSea || toSea) && fleet === 'own'

  const { buys, sells } = middlemanPrices(state, rules, owner, offer)
  const opening = openingCost(state, rules, owner, 'middleman')
  const buyShare = tariffShare(state, rules, owner, fromSea, memo)
  const sellShare = tariffShare(state, rules, owner, toSea, memo)
  const month = (units: Fixed): MonthFigures => {
    const [paid, charged] = [mulWide(units, buys), mulWide(units, sells)]
    const tariff = mulWide(paid, buyShare) + mulWide(charged, sellShare)
    return { units, gold: charged - paid, tariff }
  }
  if (sells <= buys) {
    return { buys, sells, first: month(0), grown: month(0), opening, paybackMonths: null }
  }

  const route = newMiddleman(state, rules, owner, offer, pairs)
  const spare = spareOf(state, rules, seller, good, withLuxuries(state, rules, seller))
  const want = wantOf(state, rules, buyer, good, withLuxuries(state, rules, buyer), seller)
  const affordable = ratio(partnerPays(state, rules, buyer, good, state.countries[buyer]!), sells)
  /** The most the two ends and the buyer's gold allow a month, over the next `months`. */
  const supply = spared(state, rules, seller, good, route, spare)
  const demand = needed(state, rules, buyer, good, route, want)
  const limit = (months?: number) =>
    Math.min(perMonth(supply, months), perMonth(demand, months), affordable)
  const full = carriedAt(state, rules, route, FULL, cut)
  const first = month(Math.min(carriedAt(state, rules, route, route.relationship, cut), limit(1)))
  return {
    buys,
    sells,
    first,
    grown: month(Math.min(full, limit())),
    opening,
    paybackMonths:
      first.units > 0
        ? paybackOf(
            state,
            rules,
            route,
            opening,
            first,
            full,
            { supply, demand, affordable },
            month,
          )
        : null,
  }
}
