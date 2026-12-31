import { coalWanted } from './coal'
import {
  foodDemand,
  outsideEconomy,
  type CountryState,
  type DayFlows,
  type Prices,
} from './economy-state'
import { equipmentUpkeepOf } from './equipment'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { soldierFood, unitOf } from './military'
import { sailorFood } from './navy'
import { repairEquipment } from './navy-day'
import { shipOf } from './navy-rules'
import { ownedBy } from './ownership'
import { perState } from './per-state'
import { addKind, provinceOutput } from './province-output'
import { TRADE_GOODS, type StockGood, type TradeGood } from './trade-rules'

// What each country wants and can spare of each good, and its own price for it, for every route that trades with it.

/**
 * What `country`'s last day made and would have used at full work; before a day has run, worked out from its
 * provinces as the first day will.
 */
export function dayFlows(state: GameState, rules: GameRules, country: string): DayFlows {
  return state.countries[country]!.flows ?? firstDay(state, rules, country).flows
}

/**
 * `country` with the luxuries its last day made and wanted; before a day has run, those its first day will, so a
 * new game's forecasts have them.
 */
export function withLuxuries(state: GameState, rules: GameRules, country: string): CountryState {
  const here = state.countries[country]!
  const { made, wanted } = here.luxuriesToday
  if (here.flows !== null || made > 0 || wanted > 0) return here
  return { ...here, luxuriesToday: firstDay(state, rules, country).luxuries }
}

/** What `country`'s first day will make, use and want, from its provinces as they stand. */
const firstDay = perState((state, rules, country) => {
  const here = state.countries[country]!
  const made = { food: 0, goods: 0, minerals: 0, equipment: 0, coal: 0 }
  let eaten = soldierFood(state, rules, country) + sailorFood(state, rules, country)
  let goodsUsed = 0
  let equipment = 0
  const workshop = { minerals: 0, goods: 0 }
  const guild = { minerals: 0, luxuries: 0 }
  const kinds: Record<string, Fixed> = {}
  const luxuries = { made: 0, wanted: 0, sold: 0, bought: 0, kinds }
  for (const p of ownedBy(state, rules, country)) {
    if (outsideEconomy(state.provinces[p.key]!)) continue
    const o = provinceOutput(state, rules, p.key)
    made.food += o.farming
    eaten += o.eaten
    made.goods += o.goods
    made.minerals += o.minerals
    made.coal += o.coal
    goodsUsed += o.goodsWanted
    workshop.minerals += o.workshop.minerals
    workshop.goods += o.workshop.goods
    equipment += o.workshop.equipment
    guild.minerals += o.guild.minerals
    guild.luxuries += o.guild.luxuries
    luxuries.made += o.luxuries
    addKind(kinds, o.ownLuxury)
    luxuries.wanted += o.luxuriesWanted
  }
  const stock = here.stock.minerals + made.minerals
  const share = workshop.minerals > stock ? ratio(Math.max(0, stock), workshop.minerals) : ONE
  made.goods += mul(workshop.goods, share)
  made.equipment = mul(equipment, share)
  // Guilds share what the workshops leave.
  const left = Math.max(0, stock - mul(workshop.minerals, share))
  luxuries.made += mul(guild.luxuries, left >= guild.minerals ? ONE : ratio(left, guild.minerals))
  const flows: DayFlows = {
    food: { made: made.food, used: eaten },
    goods: { made: made.goods, used: goodsUsed },
    minerals: { made: made.minerals, used: workshop.minerals + guild.minerals },
    equipment: {
      made: made.equipment,
      used: roundDiv(equipmentUpkeepOf(state, rules, country), 30),
    },
    coal: { made: made.coal, used: coalWanted(state, rules, country) },
  }
  return { flows, luxuries }
})

/** Whether `country`'s food stock is below `foodShortDays` of what its people eat. */
export function shortOfFood(state: GameState, rules: GameRules, country: string): boolean {
  const food = state.countries[country]?.stock.food ?? 0
  return food < foodDemand(state, rules, country) * rules.ai.economy.foodShortDays
}

/**
 * The equipment `country` needs in stock: `wantMonths` of its regiments' upkeep, and what its waiting
 * repairs and refills need: each of its ships' missing hull at repair's rate, and each of its regiments below
 * strength (not mercenaries) its unit's equipment for the soldiers it lacks.
 */
export function equipmentWanted(state: GameState, rules: GameRules, country: string): Fixed {
  let wanted = 0
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.country !== country) continue
    for (const ship of fleet.ships) {
      const missing = shipOf(rules, ship.type).hull - ship.hull
      if (missing > 0) wanted += repairEquipment(missing)
    }
  }
  const size = rules.military.regimentSize
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== country) continue
    for (const r of army.regiments) {
      if (r.mercenary || r.soldiers >= size) continue
      const { equipment } = unitOf(rules, r.unit)
      if (equipment > 0) wanted += mul(equipment, ratio(size - r.soldiers, size))
    }
  }
  return wanted + rules.trade.stocks.equipment.wantMonths * equipmentUpkeepOf(state, rules, country)
}

/** Whether `country`'s equipment stock is below what it needs (`equipmentWanted`). */
export function shortOfEquipment(state: GameState, rules: GameRules, country: string): boolean {
  return (state.countries[country]?.stock.equipment ?? 0) < equipmentWanted(state, rules, country)
}

/** Whether `country`'s equipment stock is in surplus: above what it keeps before it sells. */
export function equipmentInSurplus(state: GameState, rules: GameRules, country: string): boolean {
  return (state.countries[country]?.stock.equipment ?? 0) > equipmentKept(state, rules, country)
}

/** The equipment `country` keeps before it sells: `spareMonths` of its regiments' upkeep and `sparePlus`. */
function equipmentKept(state: GameState, rules: GameRules, country: string): Fixed {
  const { spareMonths, sparePlus } = rules.trade.stocks.equipment
  return spareMonths * equipmentUpkeepOf(state, rules, country) + sparePlus
}

/** The stock of `good` `country` buys up to (`want`) and the stock it sells above (`spare`). */
export function stockLevels(
  state: GameState,
  rules: GameRules,
  country: string,
  good: StockGood,
): { want: Fixed; spare: Fixed } {
  const { stocks, food } = rules.trade
  switch (good) {
    case 'food': {
      const demand = foodDemand(state, rules, country)
      return { want: demand * food.wantedUpToDays, spare: demand * food.spareAboveDays }
    }
    case 'goods': {
      const { used } = dayFlows(state, rules, country).goods
      const { wantDays, wantPlus, spareDays, sparePlus } = stocks.goods
      return { want: used * wantDays + wantPlus, spare: used * spareDays + sparePlus }
    }
    case 'minerals': {
      const { used } = dayFlows(state, rules, country).minerals
      return { want: used * stocks.minerals.wantDays, spare: used * stocks.minerals.spareDays }
    }
    case 'coal': {
      const used = coalWanted(state, rules, country)
      return { want: used * stocks.coal.wantDays, spare: used * stocks.coal.spareDays }
    }
    case 'equipment':
      return {
        want: equipmentWanted(state, rules, country) + stocks.equipment.wantPlus,
        spare: equipmentKept(state, rules, country),
      }
  }
}

/**
 * The units of `good` `country` still wants from abroad (≥ 0): its stock's gap to its want, or, for luxuries, what
 * would meet the rest of today's want, a foreign one counting `foreignWeight`. `here` is the country as the
 * day's earlier trade left it.
 */
export function wantOf(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  here: CountryState = state.countries[country]!,
): Fixed {
  if (good === 'luxuries') {
    const { foreignWeight } = rules.trade.luxuries
    const { made, sold, bought, wanted } = here.luxuriesToday
    const unmet = Math.max(0, wanted - (made - sold + mul(bought, foreignWeight)))
    return Math.floor((unmet * ONE) / foreignWeight)
  }
  return Math.max(0, stockLevels(state, rules, country, good).want - here.stock[good])
}

/**
 * The units of `good` `country` can spare (≥ 0): its stock above what it keeps, or, for luxuries, what it made
 * today and hasn't sold. `here` as for `wantOf`.
 */
export function spareOf(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  here: CountryState = state.countries[country]!,
): Fixed {
  if (good === 'luxuries') return Math.max(0, here.luxuriesToday.made - here.luxuriesToday.sold)
  return Math.max(0, here.stock[good] - stockLevels(state, rules, country, good).spare)
}

/** The point `share` of the way (0..ONE) from `from` to `to`. */
const between = (from: Fixed, to: Fixed, share: Fixed): Fixed => from + mul(to - from, share)

/**
 * A price as a ratio of the good's value for a `stock`, by scarcity: straight lines from `empty` with none to
 * `wanted` at `want`, `spare` at `spare` and `glut` at twice that and above. With no want at all, `glut`.
 */
export function priceFactor(rules: GameRules, stock: Fixed, want: Fixed, spare: Fixed): Fixed {
  const p = rules.trade.prices
  if (want <= 0) return p.glut
  const held = Math.max(0, stock)
  if (held < want) return between(p.empty, p.wanted, ratio(held, want))
  if (held < spare) return between(p.wanted, p.spare, ratio(held - want, spare - want))
  if (held < 2 * spare) return between(p.spare, p.glut, ratio(held - spare, spare))
  return p.glut
}

/**
 * Luxuries' price as a ratio of their value, by last month: `empty` when none of the people's want was met,
 * `wanted` when all of it was, and down to `glut` as home makes `luxuriesGlut` times the want.
 */
function luxuriesFactor(rules: GameRules, here: CountryState): Fixed {
  const p = rules.trade.prices
  const last = here.lastMonth
  if (last === null) return p.wanted
  const wanted = last.luxuriesWanted
  if (wanted <= 0) return p.glut
  const got =
    last.luxuriesMade -
    last.luxuriesSold +
    mul(last.luxuriesBought, rules.trade.luxuries.foreignWeight)
  if (got < wanted) return between(p.empty, p.wanted, ratio(Math.max(0, got), wanted))
  const over = ratio(last.luxuriesMade, wanted) - ONE
  if (over <= 0) return p.wanted
  return between(p.wanted, p.glut, Math.min(ONE, ratio(over, p.luxuriesGlut - ONE)))
}

/** `country`'s prices as its stocks stand today: what the 1st sets for the month. */
export function monthPrices(state: GameState, rules: GameRules, country: string): Prices {
  const here = state.countries[country]!
  const factorOf = (good: TradeGood): Fixed => {
    if (good === 'luxuries') return luxuriesFactor(rules, here)
    if (good === 'food') {
      const demand = foodDemand(state, rules, country)
      const { wantDays, spareDays } = rules.trade.prices.food
      return priceFactor(rules, here.stock.food, demand * wantDays, demand * spareDays)
    }
    const { want, spare } = stockLevels(state, rules, country, good)
    return priceFactor(rules, here.stock[good], want, spare)
  }
  // Never 0: a price divides what a buyer can pay.
  return Object.fromEntries(
    TRADE_GOODS.map((g) => [g, Math.max(1, mul(rules.trade.values[g], factorOf(g)))]),
  ) as Prices
}

/** The gold a unit of `good` costs in `country` this month. */
export function priceOf(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
): Fixed {
  return (state.countries[country]!.prices ?? firstPrices(state, rules, country))[good]
}

/** `monthPrices` while a country has none yet. */
const firstPrices = perState(monthPrices)

/** `state` with every country's prices set for the month, or (`missing`) only those never worked out. */
export function withMonthPrices(state: GameState, rules: GameRules, missing = false): GameState {
  const countries = Object.fromEntries(
    Object.entries(state.countries).map(([id, c]) => [
      id,
      missing && c.prices !== null ? c : { ...c, prices: monthPrices(state, rules, id) },
    ]),
  )
  return { ...state, countries }
}
