import type { Text } from '../data/localization'
import {
  isDormant,
  largeTerms,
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
  offer: RouteOffer
  /** "Leon". */
  partner: string
  /** "Sell equipment". */
  deal: string
  /** What a unit costs on the route: "0.36 (scarce)". */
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
  const gold = toNumber(price)
  return text.t(key, { price: text.number(gold, { decimals: gold < 0.1 ? 3 : 2 }) })
}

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
  const { made, kinds } = withLuxuries(game, rules, seller).luxuriesToday
  const rare = rareKinds(game, rules, seller, buyer)
  const own = Object.entries(kinds).filter(([, units]) => units > 0)
  const names = own.map(([kind]) => {
    const name = t(luxuryNameKey(kind))
    if (!rare.includes(kind)) return name
    return t(buys ? UI_TEXT.tradeRareHere : UI_TEXT.tradeRareThere, { name })
  })
  if (made > own.reduce((sum, [, units]) => sum + units, 0)) names.push(t(UI_TEXT.tradePlainOnes))
  if (names.length === 0) return []
  const list = names.join(t(UI_TEXT.listSeparator))
  return [t(buys ? UI_TEXT.tradeTheyMake : UI_TEXT.tradeWeMake, { list })]
}

/** Each large side's worse terms, and the relationship that ends them; with that reached, they end on the 1st. */
function largeLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  { partner, direction }: RouteOffer,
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
 * accept a route now, but those it already has, those that would move nothing, and purchases worth less to us than
 * they cost.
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
  const directions = filter.direction === null ? (['sell', 'buy'] as const) : [filter.direction]
  const open = new Set(
    game.trade.routes.flatMap((r) =>
      r.owner === player && r.kind === 'international'
        ? [`${r.partner}:${r.good}:${r.direction}`]
        : [],
    ),
  )
  const deals: { offer: RouteOffer; forecast: RouteForecast; worth: Fixed }[] = []
  for (const partner of rules.countries) {
    if (partner === player || !game.countries[partner] || isDormant(game, rules, partner)) continue
    if (routeBlock(game, rules, player, partner) !== null) continue
    for (const good of goods) {
      for (const direction of directions) {
        if (open.has(`${partner}:${good}:${direction}`)) continue
        const offer = { partner, good, direction }
        const forecast = routeForecast(game, rules, player, offer, memo)
        if (forecast === null || forecast.grown.units <= 0) continue
        const worth = worthOf(offer, forecast)
        if (worth > 0) deals.push({ offer, forecast, worth })
      }
    }
  }
  const gold = (m: MonthFigures) => signed(text, m.gold + m.tariff)
  return deals
    .sort((a, b) => b.worth - a.worth)
    .slice(0, MOST)
    .map(({ offer, forecast }) => ({
      offer,
      partner: countryName(game, text, offer.partner),
      deal: text.t(routeWhatKey(offer.direction, offer.good)),
      price: dealPriceText(game, rules, text, offer.partner, offer.good, forecast.price),
      first: gold(forecast.first),
      grown: gold(forecast.grown),
      testId: `trade-deal-${offer.partner}-${offer.direction}-${offer.good}`,
    }))
}

/** What a new route for `offer` would bring `player`, line by line; none when it can't be reached. */
export function forecastLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  offer: RouteOffer,
): readonly string[] {
  const f = routeForecast(game, rules, player, offer)
  if (f === null) return []
  const { t } = text
  const whole = (n: Fixed) => text.number(toNumber(n), { decimals: 0 })
  const month = (key: string, m: MonthFigures) =>
    t(key, {
      good: t(`trade.good.${offer.good}.name`),
      units: whole(m.units),
      gold: signed(text, m.gold),
      tariff: signed(text, m.tariff),
    })
  const landing = landingText(game, rules, player, text, offer.partner)
  const cost = whole(f.opening)
  const buys = offer.direction === 'buy'
  const opening =
    f.paybackMonths !== null
      ? text.plural(PAYBACK_MONTHS, f.paybackMonths, { cost, count: f.paybackMonths })
      : t(buys || f.first.units <= 0 ? UI_TEXT.tradeOpening : UI_TEXT.tradeNoPayback, { cost })
  return [
    t(UI_TEXT.tradePriceThere, {
      price: dealPriceText(game, rules, text, offer.partner, offer.good, f.price),
    }),
    ...luxuryLines(game, rules, player, text, offer),
    ...largeLines(game, rules, player, text, offer),
    ...(landing === null ? [] : [landing]),
    month(UI_TEXT.tradeFirstMonth, f.first),
    month(UI_TEXT.tradeOnceGrown, f.grown),
    ...(buys ? [t(UI_TEXT.tradeOwnWorth, { gold: signed(text, f.ownWorth) })] : []),
    opening,
    t(UI_TEXT.tradeEstimates),
  ]
}
