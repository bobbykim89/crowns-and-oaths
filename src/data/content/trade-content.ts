import { fixed, percent, TRADE_GOODS, type TradeRules } from '../../sim'
import { z } from '../zod'

// Trade in data units (gold, points, percents, days) from common/trade.json, turned into the rules'
// millionths.

export const TRADE_FILE = 'common/trade.json'

/** Never 0: a value divides capacity and payments. */
const value = z.number().min(0.000001)
/** A price as a multiple of the good's value. */
const price = z.number().min(0.01).max(10)
const amount = z.number().min(0)
const percentage = z.number().min(0).max(1000)
const days = z.number().int().min(0)
const wholePoints = z.number().int().min(0).max(100)

export const tradeSchema = z.strictObject({
  /** Gold per unit. */
  values: z.strictObject(
    Object.fromEntries(TRADE_GOODS.map((g) => [g, value])) as Record<
      (typeof TRADE_GOODS)[number],
      typeof value
    >,
  ),
  merchantGoldPerMonth: amount,
  tariffPercent: percentage,
  open: z.strictObject({
    monthsOfTax: z.number().int().min(0),
    minGold: amount,
    domesticPercent: percentage,
    editPercent: percentage,
  }),
  relationship: z.strictObject({
    start: z.number().min(0).max(100),
    growth: amount,
    growthPerMore: amount,
    decline: amount,
    customsUnionPercent: percentage,
  }),
  acceptBelow: wholePoints,
  food: z.strictObject({ spareAboveDays: days, wantedUpToDays: days, reserveMonthsOfTax: days }),
  stocks: z.strictObject({
    minerals: z.strictObject({ wantDays: days, spareDays: days }),
    coal: z.strictObject({ wantDays: days, spareDays: days }),
    goods: z.strictObject({ wantDays: days, wantPlus: amount, spareDays: days, sparePlus: amount }),
    equipment: z.strictObject({
      wantMonths: days,
      wantPlus: amount,
      spareMonths: days,
      sparePlus: amount,
    }),
  }),
  prices: z.strictObject({
    empty: price,
    wanted: price,
    spare: price,
    glut: price,
    food: z.strictObject({ wantDays: days.min(1), spareDays: days.min(1) }),
    luxuriesGlut: z.number().min(1.000001),
  }),
  reserveMonthsOfTax: z.number().int().min(0),
  luxuries: z.strictObject({
    rareWeight: z.number().min(1),
    rarePricePercent: percentage,
    variety: z.strictObject({ stability: amount, taxPercent: percentage }),
  }),
  /** A large country's worse prices with partners who aren't friends; under 100%, or it would sell for nothing. */
  large: z.strictObject({
    provinces: z.number().int().min(1),
    percent: z.number().min(0).max(99),
    friendlyFrom: wholePoints,
  }),
  domestic: z.strictObject({ taxPercent: percentage, merchantGoldPerMonth: amount }),
})
export type TradeFile = z.infer<typeof tradeSchema>

export function toTradeRules(file: TradeFile): TradeRules {
  return {
    values: Object.fromEntries(
      TRADE_GOODS.map((g) => [g, fixed(file.values[g])]),
    ) as TradeRules['values'],
    merchantGoldPerMonth: fixed(file.merchantGoldPerMonth),
    tariff: percent(file.tariffPercent),
    open: {
      monthsOfTax: file.open.monthsOfTax,
      minGold: fixed(file.open.minGold),
      domesticShare: percent(file.open.domesticPercent),
      editShare: percent(file.open.editPercent),
    },
    relationship: {
      start: fixed(file.relationship.start),
      growth: fixed(file.relationship.growth),
      growthPerMore: fixed(file.relationship.growthPerMore),
      decline: fixed(file.relationship.decline),
      customsUnion: percent(file.relationship.customsUnionPercent),
    },
    acceptBelow: file.acceptBelow,
    food: { ...file.food },
    stocks: {
      minerals: { ...file.stocks.minerals },
      coal: { ...file.stocks.coal },
      goods: {
        ...file.stocks.goods,
        wantPlus: fixed(file.stocks.goods.wantPlus),
        sparePlus: fixed(file.stocks.goods.sparePlus),
      },
      equipment: {
        ...file.stocks.equipment,
        wantPlus: fixed(file.stocks.equipment.wantPlus),
        sparePlus: fixed(file.stocks.equipment.sparePlus),
      },
    },
    prices: {
      empty: fixed(file.prices.empty),
      wanted: fixed(file.prices.wanted),
      spare: fixed(file.prices.spare),
      glut: fixed(file.prices.glut),
      food: { ...file.prices.food },
      luxuriesGlut: fixed(file.prices.luxuriesGlut),
    },
    reserveMonthsOfTax: file.reserveMonthsOfTax,
    luxuries: {
      rareWeight: fixed(file.luxuries.rareWeight),
      rarePrice: percent(file.luxuries.rarePricePercent),
      variety: {
        stability: fixed(file.luxuries.variety.stability),
        tax: percent(file.luxuries.variety.taxPercent),
      },
    },
    large: {
      provinces: file.large.provinces,
      change: percent(file.large.percent),
      friendlyFrom: file.large.friendlyFrom,
    },
    domestic: {
      tax: percent(file.domestic.taxPercent),
      merchantGoldPerMonth: fixed(file.domestic.merchantGoldPerMonth),
    },
  }
}

/** The English every trade good needs. */
export function tradeTextKeys(): string[] {
  return TRADE_GOODS.map((g) => `trade.good.${g}.name`)
}
