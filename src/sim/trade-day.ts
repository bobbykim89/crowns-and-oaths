import { advisorEffects } from './advisors'
import { hasTreaty } from './diplomacy'
import { rulerEffects } from './dynasty'
import { addGold, foodDemand, type CountryState, type Ledger } from './economy-state'
import { monthOfTax } from './event-effects'
import { mul, mulWide, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { fromDayNumber } from './calendar'
import { ownedBy } from './ownership'
import { staffedEffects, workingBuildings } from './classes'
import { cargoShare } from './navy'
import { factionBonus } from './meters'
import { researchBonus } from './research'
import { withMonthPrices } from './market'
import {
  EMPTY_MONTH,
  fitMerchants,
  isActive,
  monthlyCapacity,
  routePath,
  type Route,
  type RouteLimit,
} from './trade'

// Trade's day and month. Each day, after the economy, every active international route moves its good
// for gold, in the order the routes were opened, and both sides earn a tariff; on the 1st each route's
// trade relationship grows or declines and its month is kept as last month.

const HUNDRED = 100 * ONE

/** The sum of one building effect over a country's buildings. */
function buildingsTotal(
  state: GameState,
  rules: GameRules,
  country: string,
  effect: 'tariffBonus' | 'growthBonus',
): Fixed {
  let total = 0
  for (const p of ownedBy(state, rules, country)) {
    for (const { building, staffing } of workingBuildings(state, rules, p.key)) {
      total += staffedEffects(building.effects, staffing)[effect]
    }
  }
  return total
}

/**
 * The trade bonus of a country and its causes, as ratios: guild, Chief of Commerce, ruler, research (Customs
 * Houses, and Harbor Expansion on a route that sails today: `sea`), and its faction's trade income.
 */
export function tradeBonus(
  state: GameState,
  rules: GameRules,
  country: string,
  sea = false,
): { guild: Fixed; advisor: Fixed; ruler: Fixed; research: Fixed; faction: Fixed; total: Fixed } {
  const here = state.countries[country]
  const guild = buildingsTotal(state, rules, country, 'tariffBonus')
  const advisor = here ? advisorEffects(rules, here).trade : 0
  const ruler = here ? rulerEffects(state, rules, country).trade : 0
  const research =
    researchBonus(state, rules, country, 'trade.tariffs') +
    (sea ? researchBonus(state, rules, country, 'seaTrade.tariffs') : 0)
  const faction = factionBonus(state, rules, country, 'trade.income')
  return {
    guild,
    advisor,
    ruler,
    research,
    faction,
    total: guild + advisor + ruler + research + faction,
  }
}

/** A route's gold's worth a day: merchantGoldPerMonth × merchants × relationship ÷ 100 ÷ the month's days. */
export function dailyCapacity(state: GameState, rules: GameRules, route: Route): Fixed {
  const date = fromDayNumber(rules.calendar, state.day)
  const days = rules.calendar.months[date.month - 1]!.days
  return roundDiv(monthlyCapacity(state, rules, route), days)
}

/** Next month's growth of a route while it runs (Fixed points), with its owner's Harbor Expansion by sea. */
export function routeGrowth(state: GameState, rules: GameRules, route: Route): Fixed {
  const { relationship } = rules.trade
  const base = relationship.growth + relationship.growthPerMore * (route.merchants - 1)
  const union =
    route.kind === 'international' &&
    hasTreaty(state, rules, 'customsUnion', route.owner, route.partner)
      ? relationship.customsUnion
      : 0
  const sea =
    route.kind === 'international' && routePath(state, rules, route.owner, route.partner) === 'sea'
      ? researchBonus(state, rules, route.owner, 'seaTrade.growth')
      : 0
  return mul(base, ONE + buildingsTotal(state, rules, route.owner, 'growthBonus') + union + sea)
}

/** Units of a good worth `value` each that `gold` buys, rounded down. */
const unitsFor = (gold: Fixed, value: Fixed): Fixed => Math.floor((gold * ONE) / value)

/** One route's day: how many units move and the first limit that bit. */
function routeDay(
  countries: Record<string, CountryState>,
  state: GameState,
  rules: GameRules,
  route: Extract<Route, { kind: 'international' }>,
  cargo: Fixed,
): { units: Fixed; cost: Fixed; limit: RouteLimit | null } {
  const { trade } = rules
  const value = trade.values[route.good]
  const sells = route.direction === 'sell'
  const sellerId = sells ? route.owner : route.partner
  const buyerId = sells ? route.partner : route.owner
  const seller = countries[sellerId]!
  const buyer = countries[buyerId]!

  // A shortfall of cargo ships cuts a sea route's day in proportion.
  let units = unitsFor(mulWide(dailyCapacity(state, rules, route), cargo), value)
  let limit: RouteLimit | null = cargo < ONE ? 'cargo' : null

  let spare: Fixed
  if (route.good === 'luxuries') {
    spare = seller.luxuriesToday.made - seller.luxuriesToday.sold
  } else if (route.good === 'food') {
    spare = seller.stock.food - foodDemand(state, rules, sellerId) * trade.food.spareAboveDays
  } else {
    spare = seller.stock[route.good]
  }
  spare = Math.max(0, spare)
  if (spare < units) {
    units = spare
    limit = 'spare'
  }

  // The owner buying wants whatever the route carries; a partner buys what it needs.
  if (!sells || route.good === 'food' || route.good === 'luxuries') {
    let wants = units
    if (sells && route.good === 'food') {
      wants = foodDemand(state, rules, buyerId) * trade.food.wantedUpToDays - buyer.stock.food
    } else if (sells) {
      const today = buyer.luxuriesToday
      const met = today.made - today.sold + mul(today.bought, trade.luxuries.foreignWeight)
      wants = unitsFor(Math.max(0, today.wanted - met), trade.luxuries.foreignWeight)
    }
    wants = Math.max(0, wants)
    if (wants < units) {
      units = wants
      limit = 'wants'
    }
  }

  // The owner pays from any gold above 0; a partner keeps a reserve of months of its tax.
  const reserve = sells ? monthOfTax(state, rules, buyerId) * trade.reserveMonthsOfTax : 0
  const payable = Math.max(0, buyer.stock.gold - reserve)
  let cost = mul(units, value)
  if (cost > payable) {
    units = unitsFor(payable, value)
    cost = mul(units, value)
    limit = 'gold'
  }
  return { units, cost, limit }
}

/** A country's ledger and stocks after a route's day, as the seller or the buyer. */
function settle(
  country: CountryState,
  route: Extract<Route, { kind: 'international' }>,
  side: 'seller' | 'buyer',
  units: Fixed,
  cost: Fixed,
  tariff: Fixed,
  from: string,
): CountryState {
  const sign = side === 'seller' ? -1 : 1
  const stock = { ...country.stock, gold: country.stock.gold - sign * cost + tariff }
  const month: Ledger = addGold(addGold(country.month, 'trade', -sign * cost), 'tariffs', tariff)
  let luxuriesToday = country.luxuriesToday
  if (route.good === 'luxuries') {
    if (side === 'seller') {
      month.luxuriesSold += units
      luxuriesToday = { ...luxuriesToday, sold: luxuriesToday.sold + units }
    } else {
      month.luxuriesBought += units
      if (units > 0 && !month.luxuriesFrom.includes(from)) {
        month.luxuriesFrom = [...month.luxuriesFrom, from]
      }
      luxuriesToday = { ...luxuriesToday, bought: luxuriesToday.bought + units }
    }
  } else {
    const good = route.good
    stock[good] += sign * units
    const lines = month[good]
    // Each stock's lines have a trade line; the union of their shapes needs the cast to write one.
    ;(month as Record<typeof good, typeof lines>)[good] = {
      ...lines,
      trade: lines.trade + sign * units,
    }
  }
  return { ...country, stock, month, luxuriesToday }
}

/** Every route's day, in opening order, after `fitMerchants`. Domestic routes move nothing. */
export function tradeDay(state: GameState, rules: GameRules): GameState {
  const priced = Object.values(state.countries).some((c) => c.prices === null)
    ? withMonthPrices(state, rules, true)
    : state
  const fitted = fitMerchants(priced, rules)
  if (fitted.trade.routes.length === 0) return fitted
  const countries: Record<string, CountryState> = { ...fitted.countries }
  // Each owner's cargo share, worked out once a day.
  const shares = new Map<string, Fixed>()
  const shareOf = (owner: string) => {
    let share = shares.get(owner)
    if (share === undefined) {
      share = cargoShare(fitted, rules, owner)
      shares.set(owner, share)
    }
    return share
  }
  const routes = fitted.trade.routes.map((route): Route => {
    if (route.kind === 'domestic') return route
    if (!isActive(fitted, rules, route)) return { ...route, limit: null }
    const sea = routePath(fitted, rules, route.owner, route.partner) === 'sea'
    const cargo = sea ? shareOf(route.owner) : ONE
    const { units, cost, limit } = routeDay(countries, fitted, rules, route, cargo)
    const sells = route.direction === 'sell'
    const sellerId = sells ? route.owner : route.partner
    const buyerId = sells ? route.partner : route.owner
    const tariffOf = (country: string) =>
      mul(cost, mul(rules.trade.tariff, ONE + tradeBonus(fitted, rules, country, sea).total))
    const sellerTariff = tariffOf(sellerId)
    const buyerTariff = tariffOf(buyerId)
    countries[sellerId] = settle(
      countries[sellerId]!,
      route,
      'seller',
      units,
      cost,
      sellerTariff,
      buyerId,
    )
    countries[buyerId] = settle(
      countries[buyerId]!,
      route,
      'buyer',
      units,
      cost,
      buyerTariff,
      sellerId,
    )
    const month = {
      moved: route.month.moved + units,
      gold: route.month.gold + (sells ? cost : -cost),
      tariff: route.month.tariff + (sells ? sellerTariff : buyerTariff),
    }
    return { ...route, month, limit }
  })
  return { ...fitted, countries, trade: { ...fitted.trade, routes } }
}

/** The 1st: every country's prices are set for the month, and each route grows while it runs or declines while it doesn't; its month becomes last month. */
export function closeTrade(before: GameState, rules: GameRules): GameState {
  const state = withMonthPrices(before, rules)
  if (state.trade.routes.length === 0) return state
  const routes = state.trade.routes.map((route): Route => {
    const relationship = isActive(state, rules, route)
      ? Math.min(HUNDRED, route.relationship + routeGrowth(state, rules, route))
      : Math.max(0, route.relationship - rules.trade.relationship.decline)
    return { ...route, relationship, lastMonth: route.month, month: EMPTY_MONTH }
  })
  return { ...state, trade: { ...state.trade, routes } }
}

/** An active domestic route's goods a day for construction in `key`: its daily capacity ÷ the goods value. */
export function domesticGoods(state: GameState, rules: GameRules, key: string): Fixed {
  let goods = 0
  for (const route of state.trade.routes) {
    if (route.kind !== 'domestic' || route.province !== key || !isActive(state, rules, route)) {
      continue
    }
    goods += ratio(dailyCapacity(state, rules, route), rules.trade.values.goods)
  }
  return goods
}
