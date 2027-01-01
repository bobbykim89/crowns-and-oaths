import type { Fixed } from './fixed'

// Trade's rules as plain data, from common/trade.json. Values are gold per unit; growth and capacity are
// Fixed points and gold; bonuses are ratios (10% is 100_000).

export const TRADE_GOODS = ['food', 'goods', 'minerals', 'equipment', 'luxuries', 'coal'] as const
export type TradeGood = (typeof TRADE_GOODS)[number]
/** The goods a country stocks: luxuries are used or sold the day they're made. */
export type StockGood = Exclude<TradeGood, 'luxuries'>

export interface TradeRules {
  /** Gold per unit of each good. */
  values: Readonly<Record<TradeGood, Fixed>>
  /** Gold's worth, at the goods' values, a merchant moves abroad in a month at trade relationship 100. */
  merchantGoldPerMonth: Fixed
  /** Each side's tariff on a route's value, as a ratio: 10% is 100_000. */
  tariff: Fixed
  /**
   * An international route costs `monthsOfTax` of tax, never under `minGold`; a domestic one that ×
   * `domesticShare`; changing an international one's good or direction that × `editShare`.
   */
  open: { monthsOfTax: number; minGold: Fixed; domesticShare: Fixed; editShare: Fixed }
  relationship: {
    /** A new route's trade relationship, in points. */
    start: Fixed
    /** Points a month with one merchant, and for each more. */
    growth: Fixed
    growthPerMore: Fixed
    /** Points a month while a route doesn't run. */
    decline: Fixed
    /** Added to growth's multiplier between countries with a customs union, as a ratio. */
    customsUnion: Fixed
  }
  /** Whole points: the least relationship to trade with a partner or pass through its land. */
  acceptBelow: number
  /**
   * A seller spares food above `spareAboveDays` of its demand; a partner wants food up to `wantedUpToDays`, and
   * pays for it from gold above `reserveMonthsOfTax` of its tax.
   */
  food: { spareAboveDays: number; wantedUpToDays: number; reserveMonthsOfTax: number }
  /**
   * How much of each good a country buys up to (its want) and keeps before it sells (its spare is what's above):
   * days of its use at full work, or months of its regiments' equipment upkeep, plus a fixed amount.
   */
  stocks: {
    minerals: { wantDays: number; spareDays: number }
    coal: { wantDays: number; spareDays: number }
    goods: { wantDays: number; wantPlus: Fixed; spareDays: number; sparePlus: Fixed }
    equipment: { wantMonths: number; wantPlus: Fixed; spareMonths: number; sparePlus: Fixed }
  }
  /**
   * A country's own price for a good, as a ratio of its value: `empty` with none in stock, `wanted` at its want,
   * `spare` at its spare, `glut` from twice that or with no use for it, straight lines between. Food's price
   * uses `food`'s days, and luxuries' is `glut` when `luxuriesGlut` times what its people want is made.
   */
  prices: {
    empty: Fixed
    wanted: Fixed
    spare: Fixed
    glut: Fixed
    food: { wantDays: number; spareDays: number }
    luxuriesGlut: Fixed
  }
  /** A partner keeps this many months of its tax and pays only from gold above it (food has its own). */
  reserveMonthsOfTax: number
  luxuries: {
    /** How much a luxury of a kind the buyer doesn't make counts toward its demand: 1.5x is 1_500_000. */
    rareWeight: Fixed
    /** How much dearer such a luxury is, as a ratio of the price. */
    rarePrice: Fixed
    /** For each rare kind bought: points to the stability target and a ratio to the luxury tax bonus. */
    variety: { stability: Fixed; tax: Fixed }
  }
  /**
   * A country with this many provinces or more is large: with a partner whose relationship is below `friendlyFrom`
   * whole points it pays `change` more when it buys and gets `change` less when it sells, as a ratio of the price.
   */
  large: { provinces: number; change: Fixed; friendlyFrom: number }
  /** A domestic route's tax bonus in its province, as a ratio, and its own gold's worth a merchant a month. */
  domestic: { tax: Fixed; merchantGoldPerMonth: Fixed }
}
