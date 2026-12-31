import type { Text } from '../data/localization'
import {
  isDormant,
  newForecastMemo,
  ONE,
  ratio,
  routeBlock,
  routeForecast,
  toNumber,
  TRADE_GOODS,
  type Fixed,
  type GameRules,
  type GameState,
  type MonthFigures,
  type RouteForecast,
  type RouteOffer,
  type TradeGood,
} from '../sim'
import { countryName } from './country-name'
import { PAYBACK_MONTHS, routeWhatKey, UI_TEXT } from './text-keys'
import type { DealFilter } from './ui-state'

// The Trade panel's best deals, and what a route would bring before it opens, as plain strings.

export interface DealRow {
  offer: RouteOffer
  /** "Leon". */
  partner: string
  /** "Sell equipment". */
  deal: string
  /** The partner's price: "0.36 (scarce)". */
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

/** `price` of `good`, and how scarce that makes it: "0.36 (scarce)". */
export function priceText(rules: GameRules, text: Text, good: TradeGood, price: Fixed): string {
  const factor = ratio(price, rules.trade.values[good])
  const key =
    factor >= SCARCE
      ? UI_TEXT.tradePriceScarce
      : factor <= PLENTIFUL
        ? UI_TEXT.tradePricePlentiful
        : UI_TEXT.tradePriceFair
  const gold = toNumber(price)
  return text.t(key, { price: text.number(gold, { decimals: gold < 0.1 ? 3 : 2 }) })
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
      price: priceText(rules, text, offer.good, forecast.price),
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
  const cost = whole(f.opening)
  const buys = offer.direction === 'buy'
  const opening =
    f.paybackMonths !== null
      ? text.plural(PAYBACK_MONTHS, f.paybackMonths, { cost, count: f.paybackMonths })
      : t(buys || f.first.units <= 0 ? UI_TEXT.tradeOpening : UI_TEXT.tradeNoPayback, { cost })
  return [
    t(UI_TEXT.tradePriceThere, { price: priceText(rules, text, offer.good, f.price) }),
    month(UI_TEXT.tradeFirstMonth, f.first),
    month(UI_TEXT.tradeOnceGrown, f.grown),
    ...(buys ? [t(UI_TEXT.tradeOwnWorth, { gold: signed(text, f.ownWorth) })] : []),
    opening,
    t(UI_TEXT.tradeEstimates),
  ]
}
