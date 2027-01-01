import {
  buildsShips,
  partnersOf,
  piratesOnTheWay,
  shipsMonthly,
  offerWorth,
  routeValue,
  type RouteMemo,
} from './ai-route-value'
import { applyCommand, type Command } from './commands'
import { middlemanPrices, plainPrice, type MiddlemanOffer } from './deals'
import { withLuxuries } from './first-day'
import { mulWide, type Fixed } from './fixed'
import { FULL, pathOf } from './forecast'
import type { GameRules, GameState } from './game'
import { spareOf, wantOf } from './market'
import { middlemanForecast, newMiddleman } from './middleman'
import {
  importsRefused,
  isActive,
  merchantsOf,
  merchantsPerLoad,
  openingCost,
  routeBlock,
  type MiddlemanRoute,
  type Route,
} from './trade'
import { partnerPays } from './trade-day'
import { isTradeCommand, tradeRefusal } from './trade-commands'
import { TRADE_GOODS } from './trade-rules'

// The AI as a middleman: what it might carry between two other countries, what that is worth to it, and which of its
// routes give their merchants up for it.

/** The merchants one load takes: one for each end. */
const PAIR = merchantsPerLoad('middleman')

/**
 * The middleman routes `country` would weigh: of each good, from the `middlemanChoices` cheapest sellers with some to
 * spare to as many buyers paying most, which want some and can pay, where the buyer pays more than the seller asks.
 * Only partners that aren't rivals and whom nothing keeps from trading. Ties go by the country list.
 */
export function middlemanOffers(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo,
): readonly MiddlemanOffer[] {
  const { middlemanChoices: choices } = rules.ai.economy
  const open = partnersOf(state, rules, country, memo)
    .filter((p) => routeBlock(state, rules, country, p) === null)
    .map((id) => ({ id, today: withLuxuries(state, rules, id) }))
  return TRADE_GOODS.flatMap((good) => {
    const sellers = open
      .filter(({ id, today }) => spareOf(state, rules, id, good, today) > 0)
      .map(({ id }) => ({ id, price: plainPrice(state, rules, id, country, good, id) }))
      .sort((a, b) => a.price - b.price)
      .slice(0, choices)
    if (sellers.length === 0) return []
    const buyers = open
      .filter(
        ({ id, today }) =>
          wantOf(state, rules, id, good, today) > 0 &&
          partnerPays(state, rules, id, good, today) > 0 &&
          !importsRefused(state, country, id, good, 'sell'),
      )
      .map(({ id }) => ({ id, price: plainPrice(state, rules, country, id, good, id) }))
      .sort((a, b) => b.price - a.price)
      .slice(0, choices)
    return sellers.flatMap((seller) =>
      buyers
        .map((buyer) => ({ seller: seller.id, buyer: buyer.id, good }))
        .filter((offer) => {
          if (offer.seller === offer.buyer) return false
          const { buys, sells } = middlemanPrices(state, rules, country, offer)
          return sells > buys
        }),
    )
  })
}

/**
 * Gold a month a middleman route for `offer` with `pairs` of merchants would bring `country` once grown, its tariffs
 * included, less its ships (`shipsMonthly`), which a country that can build them counts on. A new one is worth nothing
 * when it takes over `routePaybackMonths` to pay back its opening, or sails where pirates do.
 */
export function middlemanWorth(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: MiddlemanOffer,
  memo: RouteMemo,
  pairs = 1,
  isNew = true,
): Fixed {
  const { seller, buyer } = offer
  const bySea = [seller, buyer].filter(
    (end) => pathOf(state, rules, country, end, memo.forecast) === 'sea',
  )
  if (isNew && bySea.some((end) => piratesOnTheWay(state, rules, country, end, memo))) return 0
  const builds = bySea.length > 0 && buildsShips(state, rules, country, isNew, memo)
  const fleet = builds ? 'needed' : 'own'
  const f = middlemanForecast(state, rules, country, offer, memo.forecast, pairs, fleet)
  if (f === null) return 0
  const slow = f.paybackMonths === null || f.paybackMonths > rules.ai.economy.routePaybackMonths
  if (isNew && slow) return 0
  const grown = { ...newMiddleman(state, rules, country, offer, pairs), relationship: FULL }
  const ships = builds ? shipsMonthly(state, rules, grown) : 0
  return Math.max(0, f.grown.gold + f.grown.tariff - ships)
}

/** A route that could give its merchants up, and what it brings a month, in all and for `each` of them. */
interface Giving {
  route: Route
  worth: Fixed
  each: Fixed
}

/**
 * The routes of `country` that would free the merchants a pair still needs, `free` being idle: one or two of its
 * domestic and selling routes, the least worth for each merchant first; null when they aren't enough. A selling route
 * counts for what it would bring or what it earned last month, whichever is more: its buyer may just have its fill.
 */
function givingWay(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo,
  free: number,
): readonly Giving[] | null {
  if (free >= PAIR) return []
  const giving = state.trade.routes.flatMap((route): Giving[] => {
    if (route.owner !== country || route.kind === 'middleman') return []
    if (route.kind === 'international' && route.direction === 'buy') return []
    const last = route.lastMonth
    const worth =
      route.kind === 'domestic'
        ? routeValue(
            state,
            rules,
            country,
            { type: 'openDomesticRoute', province: route.province },
            memo,
          )
        : Math.max(
            offerWorth(state, rules, country, route, memo, route.merchants, false),
            last === null ? 0 : last.gold + last.tariff,
          )
    return [{ route, worth, each: Math.floor(worth / route.merchants) }]
  })
  giving.sort((a, b) => a.each - b.each)
  const chosen: Giving[] = []
  let have = free
  for (const one of giving) {
    if (have >= PAIR) break
    chosen.push(one)
    have += one.route.merchants
  }
  return have >= PAIR ? chosen : null
}

/** What `country` might do with a pair of merchants, and what that brings a month. */
interface Choice {
  command: Command
  worth: Fixed
}

/** One more pair on each of `country`'s middleman routes that carried its all on its last day. */
function morePairs(state: GameState, rules: GameRules, country: string, memo: RouteMemo): Choice[] {
  const full = state.trade.routes.filter(
    (r): r is MiddlemanRoute =>
      r.kind === 'middleman' &&
      r.owner === country &&
      r.limit === null &&
      isActive(state, rules, r),
  )
  return full.map((r) => {
    const pairs = r.merchants / PAIR
    const worth = (n: number) => middlemanWorth(state, rules, country, r, memo, n, false)
    return {
      command: { type: 'routeAction', route: r.id, action: 'addMerchant' },
      worth: worth(pairs + 1) - worth(pairs),
    }
  })
}

/**
 * `country`'s best middleman route, opened when it brings each merchant at least `middleman` times what the best other
 * use of one would (`bestOther`, as things stand once it can open), or another pair on one it has. Short of two free
 * merchants it first closes one or two routes (`givingWay`), when the new one brings each merchant at least `swap`
 * times what each of theirs did, and more in all. It never opens one with the gold it `keeps`. Nothing closes for one
 * it couldn't open.
 */
export function middlemanMove(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo,
  keeps: Fixed,
  bestOther: (state: GameState) => Fixed,
): Command[] {
  const { total, working } = merchantsOf(state, rules, country)
  if (total < PAIR) return []
  const { middleman, swap } = rules.ai.economy
  const free = total - working
  const spendable =
    state.countries[country]!.stock.gold - openingCost(state, rules, country, 'middleman')
  const canOpen = spendable >= Math.max(0, keeps)
  const closing = canOpen ? givingWay(state, rules, country, memo, free) : null
  const choices = free >= PAIR ? morePairs(state, rules, country, memo) : []
  if (closing !== null) {
    for (const offer of middlemanOffers(state, rules, country, memo)) {
      choices.push({
        command: { type: 'openMiddleman', ...offer },
        worth: middlemanWorth(state, rules, country, offer, memo),
      })
    }
  }
  const gives = closing ?? []
  const given = gives.reduce((sum, g) => sum + g.worth, 0)
  const swapped = Math.max(0, ...gives.map((g) => mulWide(g.each, swap)))
  // What a route must bring, its two merchants together.
  const enough = (worth: Fixed) => worth > given && worth >= PAIR * swapped
  const good = choices.filter((c) => enough(c.worth)).sort((a, b) => b.worth - a.worth)
  if (good.length === 0) return []
  let s = state
  const closes = gives.map((g): Command => ({
    type: 'routeAction',
    route: g.route.id,
    action: 'close',
  }))
  for (const close of closes) {
    const done = applyCommand(s, rules, country, close)
    if (!done.ok) return []
    s = done.state
  }
  const least = PAIR * mulWide(bestOther(s), middleman)
  for (const { command, worth } of good) {
    if (worth < least) return []
    if (isTradeCommand(command) && tradeRefusal(s, rules, country, command) === null)
      return [...closes, command]
  }
  return []
}
