import type { Text } from '../data/localization'
import {
  isDormant,
  largeTerms,
  merchantsOf,
  merchantsPerLoad,
  middlemanForecast,
  newForecastMemo,
  ONE,
  priceOf,
  rareKinds,
  ratio,
  relationOf,
  routeBlock,
  routeForecast,
  seaRouteZones,
  toNumber,
  TRADE_GOODS,
  wholePoints,
  withLuxuries,
  type Fixed,
  type GameRules,
  type GameState,
  type MiddlemanForecast,
  type MiddlemanOffer,
  type MonthFigures,
  type RouteForecast,
  type RouteOffer,
  type TradeGood,
} from '../sim'
import { countryName } from './country-name'
import { luxuryNameKey, PAYBACK_MONTHS, provinceNameKey, routeWhatKey, UI_TEXT } from './text-keys'
import type { DealFilter } from './ui-state'

// The Trade panel's best deals, and what a route would bring before it opens, as plain strings.

export interface DealRow {
  offer: RouteOffer | MiddlemanOffer
  /** "Leon", or a middleman route's ends: "Taluvar → Seirone". */
  partner: string
  /** "Sell equipment" or "Middleman: luxuries". */
  deal: string
  /** What a unit costs on the route: "0.36 (scarce)"; a middleman's two prices: "0.070 → 0.27". */
  price: string
  /** Our gold in the first month, its tariff included: "+11.0". */
  first: string
  /** The same once the trade relationship is full. */
  grown: string
  testId: string
}

const MOST = 12
/** A price this many times the good's value, or more, is scarce; at or below `PLENTIFUL`, plentiful. */
const SCARCE = 1.25 * ONE
const PLENTIFUL = 0.75 * ONE

/**
 * `price` of `good`, and how scarce it is there: "0.36 (scarce)". `own`, the partner's own price, tells the scarcity:
 * a large country's terms and a rare luxury change only what is paid.
 */
export function priceText(
  rules: GameRules,
  text: Text,
  good: TradeGood,
  price: Fixed,
  own: Fixed = price,
): string {
  const factor = ratio(own, rules.trade.values[good])
  const key =
    factor >= SCARCE
      ? UI_TEXT.tradePriceScarce
      : factor <= PLENTIFUL
        ? UI_TEXT.tradePricePlentiful
        : UI_TEXT.tradePriceFair
  return text.t(key, { price: priceNumber(text, price) })
}

/** A price with two decimals, or three below 0.1. */
function priceNumber(text: Text, price: Fixed): string {
  const gold = toNumber(price)
  return text.number(gold, { decimals: gold < 0.1 ? 3 : 2 })
}

/** A middleman route's ends, "Taluvar → Seirone". */
export const endsText = (
  game: GameState,
  text: Text,
  { seller, buyer }: { seller: string; buyer: string },
): string =>
  text.t(UI_TEXT.tradeEnds, {
    seller: countryName(game, text, seller),
    buyer: countryName(game, text, buyer),
  })

/** What a middleman route pays for a unit and what it is paid: "0.070 → 0.27". */
export const endPricesText = (text: Text, { buys, sells }: { buys: Fixed; sells: Fixed }): string =>
  text.t(UI_TEXT.tradeEndPrices, { buys: priceNumber(text, buys), sells: priceNumber(text, sells) })

/** "Dagoria pays no more than Leon asks". */
export const noGainText = (
  game: GameState,
  text: Text,
  { seller, buyer }: { seller: string; buyer: string },
): string =>
  text.t(UI_TEXT.tradeNoGain, {
    seller: countryName(game, text, seller),
    buyer: countryName(game, text, buyer),
  })

/** What a unit costs on a route with `partner`, and how scarce it is there. */
export const dealPriceText = (
  game: GameState,
  rules: GameRules,
  text: Text,
  partner: string,
  good: TradeGood,
  price: Fixed,
): string => priceText(rules, text, good, price, priceOf(game, rules, partner, good))

/** "Lands at Paschimar, then overland" for a route of `player`'s that goes on by land to `partner`, else null. */
export function landingText(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  partner: string,
): string | null {
  const sea = seaRouteZones(game, rules, player, partner)
  if (!sea?.overland) return null
  return text.t(UI_TEXT.tradeLanding, { port: text.t(provinceNameKey(sea.to)) })
}

/** `landingText` for each end of a middleman route that has one: "For Himesh it lands at Paschimar, then overland". */
export const endLandings = (
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  { seller, buyer }: { seller: string; buyer: string },
): readonly string[] =>
  [seller, buyer].flatMap((end) => {
    const sea = seaRouteZones(game, rules, player, end)
    if (!sea?.overland) return []
    const port = text.t(provinceNameKey(sea.to))
    return [text.t(UI_TEXT.tradeLandingFor, { country: countryName(game, text, end), port })]
  })

/**
 * What the seller of luxuries makes, and which of it is rare to the buyer: "They make: Spices (rare here), plain
 * ones". None for another good, or a seller that makes none.
 */
function luxuryLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  { partner, good, direction }: RouteOffer,
): string[] {
  if (good !== 'luxuries') return []
  const { t } = text
  const buys = direction === 'buy'
  const [seller, buyer] = buys ? [partner, player] : [player, partner]
  const list = luxuryList(game, rules, text, seller, buyer, (name) =>
    t(buys ? UI_TEXT.tradeRareHere : UI_TEXT.tradeRareThere, { name }),
  )
  return list === null ? [] : [t(buys ? UI_TEXT.tradeTheyMake : UI_TEXT.tradeWeMake, { list })]
}

/** The luxuries `seller` makes, those rare to `buyer` marked by `asRare`, and "plain ones"; null when it makes none. */
function luxuryList(
  game: GameState,
  rules: GameRules,
  text: Text,
  seller: string,
  buyer: string,
  asRare: (name: string) => string,
): string | null {
  const { t } = text
  const { made, kinds } = withLuxuries(game, rules, seller).luxuriesToday
  const rare = rareKinds(game, rules, seller, buyer)
  const own = Object.entries(kinds).filter(([, units]) => units > 0)
  const names = own.map(([kind]) => {
    const name = t(luxuryNameKey(kind))
    return rare.includes(kind) ? asRare(name) : name
  })
  if (made > own.reduce((sum, [, units]) => sum + units, 0)) names.push(t(UI_TEXT.tradePlainOnes))
  return names.length === 0 ? null : names.join(t(UI_TEXT.listSeparator))
}

/** Each large side's worse terms, and the relationship that ends them; with that reached, they end on the 1st. */
function largeLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  { partner, direction }: Pick<RouteOffer, 'partner' | 'direction'>,
): string[] {
  const buys = direction === 'buy'
  const [seller, buyer] = buys ? [partner, player] : [player, partner]
  const terms = largeTerms(game, rules, seller, buyer)
  const { change, friendlyFrom } = rules.trade.large
  const now = wholePoints(relationOf(game, player, partner))
  const params = {
    country: countryName(game, text, partner),
    percent: text.number(toNumber(change) * 100, { decimals: 0 }),
    until:
      now >= friendlyFrom
        ? text.t(UI_TEXT.tradeLargeUntilFirst, { now })
        : text.t(UI_TEXT.tradeLargeUntilFriends, { needed: friendlyFrom, now }),
  }
  const ours = buys ? terms.buyer : terms.seller
  const theirs = buys ? terms.seller : terms.buyer
  return [
    ...(ours ? [text.t(buys ? UI_TEXT.tradeLargeWeBuy : UI_TEXT.tradeLargeWeSell, params)] : []),
    ...(theirs
      ? [text.t(buys ? UI_TEXT.tradeLargeTheySell : UI_TEXT.tradeLargeTheyBuy, params)]
      : []),
  ]
}

const signed = (text: Text, f: Fixed) => text.number(toNumber(f), { decimals: 1, signed: true })

/** What a deal is worth a month once grown: a sale's gold, a purchase's worth at our price less its cost, and the tariff. */
const worthOf = (offer: RouteOffer, f: RouteForecast): Fixed =>
  (offer.direction === 'buy' ? f.ownWorth : 0) + f.grown.gold + f.grown.tariff

/**
 * The deals open to `player`, best first, `MOST` at most: every good, bought or sold, with every partner that would
 * accept a route now, and every one a middleman could carry between two of them, but those it already has, those that
 * would move nothing, and purchases worth less to us than they cost. A middleman route ranks by what it brings each of
 * its two merchants, and a country with fewer in all sees them only when it asks for them.
 */
export function dealRows(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  filter: DealFilter,
): readonly DealRow[] {
  const memo = newForecastMemo()
  const goods = filter.good === null ? TRADE_GOODS : [filter.good]
  const only = filter.direction
  const directions = (['sell', 'buy'] as const).filter((d) => only === null || only === d)
  const mine = game.trade.routes.filter((r) => r.owner === player)
  const open = new Set(
    mine.flatMap((r) =>
      r.kind === 'international' ? [`${r.partner}:${r.good}:${r.direction}`] : [],
    ),
  )
  const partners = rules.countries.filter(
    (c) =>
      c !== player &&
      game.countries[c] &&
      !isDormant(game, rules, c) &&
      routeBlock(game, rules, player, c) === null,
  )
  /** `worth` is for each merchant: a middleman route takes two. */
  const deals: (Deal & { worth: Fixed })[] = []
  for (const partner of partners) {
    for (const good of goods) {
      for (const direction of directions) {
        if (open.has(`${partner}:${good}:${direction}`)) continue
        const offer = { partner, good, direction }
        const forecast = routeForecast(game, rules, player, offer, memo)
        if (forecast === null || forecast.grown.units <= 0) continue
        const worth = worthOf(offer, forecast)
        if (worth > 0) deals.push({ kind: 'international', offer, forecast, worth })
      }
    }
  }
  const staffed = merchantsOf(game, rules, player).total >= merchantsPerLoad('middleman')
  if (only === 'middleman' || (only === null && staffed)) {
    const running = new Set(
      mine.flatMap((r) => (r.kind === 'middleman' ? [`${r.seller}:${r.buyer}:${r.good}`] : [])),
    )
    for (const good of goods) {
      for (const seller of partners) {
        for (const buyer of partners) {
          if (seller === buyer || running.has(`${seller}:${buyer}:${good}`)) continue
          const offer = { seller, buyer, good }
          const forecast = middlemanForecast(game, rules, player, offer, memo)
          if (forecast === null || forecast.grown.units <= 0) continue
          const { gold, tariff } = forecast.grown
          const worth = (gold + tariff) / merchantsPerLoad('middleman')
          if (worth > 0) deals.push({ kind: 'middleman', offer, forecast, worth })
        }
      }
    }
  }
  return deals
    .sort((a, b) => b.worth - a.worth)
    .slice(0, MOST)
    .map((deal) => dealRow(game, rules, text, deal))
}

/** A route the player could open, and what it would bring. */
type Deal =
  | { kind: 'international'; offer: RouteOffer; forecast: RouteForecast }
  | { kind: 'middleman'; offer: MiddlemanOffer; forecast: MiddlemanForecast }

function dealRow(game: GameState, rules: GameRules, text: Text, deal: Deal): DealRow {
  const gold = (m: MonthFigures) => signed(text, m.gold + m.tariff)
  const months = { first: gold(deal.forecast.first), grown: gold(deal.forecast.grown) }
  if (deal.kind === 'middleman') {
    const { offer, forecast } = deal
    return {
      offer,
      partner: endsText(game, text, offer),
      deal: text.t(routeWhatKey('middleman', offer.good)),
      price: endPricesText(text, forecast),
      ...months,
      testId: `trade-deal-middleman-${offer.seller}-${offer.buyer}-${offer.good}`,
    }
  }
  const { offer, forecast } = deal
  return {
    offer,
    partner: countryName(game, text, offer.partner),
    deal: text.t(routeWhatKey(offer.direction, offer.good)),
    price: dealPriceText(game, rules, text, offer.partner, offer.good, forecast.price),
    ...months,
    testId: `trade-deal-${offer.partner}-${offer.direction}-${offer.good}`,
  }
}

/** What a new route for `offer` would bring `player`, line by line; none when it can't be reached. */
export function forecastLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  offer: RouteOffer | MiddlemanOffer,
): readonly string[] {
  if ('seller' in offer) return middlemanLines(game, rules, player, text, offer)
  const f = routeForecast(game, rules, player, offer)
  if (f === null) return []
  const { t } = text
  const landing = landingText(game, rules, player, text, offer.partner)
  const buys = offer.direction === 'buy'
  return [
    t(UI_TEXT.tradePriceThere, {
      price: dealPriceText(game, rules, text, offer.partner, offer.good, f.price),
    }),
    ...luxuryLines(game, rules, player, text, offer),
    ...largeLines(game, rules, player, text, offer),
    ...(landing === null ? [] : [landing]),
    ...monthLines(text, offer.good, f),
    ...(buys ? [t(UI_TEXT.tradeOwnWorth, { gold: signed(text, f.ownWorth) })] : []),
    openingLine(text, f, buys || f.first.units <= 0),
    t(UI_TEXT.tradeEstimates),
  ]
}

/** `forecastLines` for a middleman route: both prices, and each end's terms and landing port. */
function middlemanLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  offer: MiddlemanOffer,
): readonly string[] {
  const f = middlemanForecast(game, rules, player, offer)
  if (f === null) return []
  const { t } = text
  const { seller, buyer, good } = offer
  const [from, to] = [countryName(game, text, seller), countryName(game, text, buyer)]
  const list =
    good === 'luxuries'
      ? luxuryList(game, rules, text, seller, buyer, (name) =>
          t(UI_TEXT.tradeRareIn, { name, country: to }),
        )
      : null
  return [
    t(UI_TEXT.tradeForecastEndPrices, {
      seller: from,
      buys: dealPriceText(game, rules, text, seller, good, f.buys),
      buyer: to,
      sells: dealPriceText(game, rules, text, buyer, good, f.sells),
    }),
    ...(f.sells <= f.buys ? [noGainText(game, text, offer)] : []),
    ...(list === null ? [] : [t(UI_TEXT.tradeSellerMakes, { country: from, list })]),
    ...largeLines(game, rules, player, text, { partner: seller, direction: 'buy' }),
    ...largeLines(game, rules, player, text, { partner: buyer, direction: 'sell' }),
    ...endLandings(game, rules, player, text, offer),
    ...monthLines(text, good, f),
    openingLine(text, f, f.first.units <= 0),
    t(UI_TEXT.tradeEstimates),
  ]
}

/** What a route would move and bring in its first month, and in a month once grown. */
function monthLines(
  text: Text,
  good: TradeGood,
  f: { first: MonthFigures; grown: MonthFigures },
): string[] {
  const month = (key: string, m: MonthFigures) =>
    text.t(key, {
      good: text.t(`trade.good.${good}.name`),
      units: text.number(toNumber(m.units), { decimals: 0 }),
      gold: signed(text, m.gold),
      tariff: signed(text, m.tariff),
    })
  return [month(UI_TEXT.tradeFirstMonth, f.first), month(UI_TEXT.tradeOnceGrown, f.grown)]
}

/** What a route costs to open and when that is paid back, or never; only the cost when `costOnly`. */
function openingLine(
  text: Text,
  { opening, paybackMonths }: { opening: Fixed; paybackMonths: number | null },
  costOnly: boolean,
): string {
  const cost = text.number(toNumber(opening), { decimals: 0 })
  if (paybackMonths !== null)
    return text.plural(PAYBACK_MONTHS, paybackMonths, { cost, count: paybackMonths })
  return text.t(costOnly ? UI_TEXT.tradeOpening : UI_TEXT.tradeNoPayback, { cost })
}
