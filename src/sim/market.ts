import { coalWanted } from './coal'
import { foodDemand, type CountryState, type Prices } from './economy-state'
import { equipmentUpkeepOf } from './equipment'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { unitOf } from './military'
import { repairEquipment } from './navy-day'
import { shipOf } from './navy-rules'
import { relationOf, wholePoints } from './diplomacy'
import { ownedBy } from './ownership'
import { dayFlows } from './first-day'
import { luxuryWorth } from './rare'
import { perState } from './per-state'
import { TRADE_GOODS, type StockGood, type TradeGood } from './trade-rules'

// What each country wants and can spare of each good, and its own price for it, for every route that trades with it.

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
 * would meet the rest of today's want: of `seller`'s, by what they count for here (`luxuryWorth`), or of ones that
 * count once. `here` is the country as the day's earlier trade left it.
 */
export function wantOf(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  here: CountryState = state.countries[country]!,
  seller?: string,
): Fixed {
  if (good === 'luxuries') {
    const { made, sold, worth, wanted } = here.luxuriesToday
    const unmet = Math.max(0, wanted - (made - sold + worth))
    if (seller === undefined) return unmet
    return Math.floor((unmet * ONE) / luxuryWorth(state, rules, seller, country))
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
  const got = last.luxuriesMade - last.luxuriesSold + last.luxuriesWorth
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

/** Whom `country` would trade with on normal terms as things stand today: null, everyone, unless it is large. */
function friendsWhileLarge(
  state: GameState,
  rules: GameRules,
  country: string,
): readonly string[] | null {
  const { provinces, friendlyFrom } = rules.trade.large
  if (ownedBy(state, rules, country).length < provinces) return null
  return rules.countries.filter(
    (c) => c !== country && wholePoints(relationOf(state, country, c)) >= friendlyFrom,
  )
}

const firstFriends = perState(friendsWhileLarge)

/** `country`'s `largeFriends` this month, worked out as things stand while its prices are. */
export function largeFriendsOf(
  state: GameState,
  rules: GameRules,
  country: string,
): readonly string[] | null {
  const here = state.countries[country]!
  return here.prices === null ? firstFriends(state, rules, country) : here.largeFriends
}

/** `state` with every country's prices, and a large one's friends, set for the month, or (`missing`) only those never worked out. */
export function withMonthPrices(state: GameState, rules: GameRules, missing = false): GameState {
  const countries = Object.fromEntries(
    Object.entries(state.countries).map(([id, c]) => [
      id,
      missing && c.prices !== null
        ? c
        : {
            ...c,
            prices: monthPrices(state, rules, id),
            largeFriends: friendsWhileLarge(state, rules, id),
          },
    ]),
  )
  return { ...state, countries }
}
