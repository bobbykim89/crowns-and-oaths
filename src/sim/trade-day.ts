import { advisorEffects } from './advisors'
import { hasTreaty } from './diplomacy'
import { rulerEffects } from './dynasty'
import { addGold, type CountryState, type Ledger } from './economy-state'
import { monthOfTax } from './event-effects'
import { mul, mulWide, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { fromDayNumber } from './calendar'
import { ownedBy } from './ownership'
import { staffedEffects, workingBuildings } from './classes'
import { cargoShare } from './navy'
import { factionBonus } from './meters'
import { researchBonus } from './research'
import { dealPrice, luxuryWorth, middlemanPrices, rareKinds } from './deals'
import { spareOf, wantOf, withMonthPrices } from './market'
import type { TradeGood } from './trade-rules'
import {
  EMPTY_MONTH,
  fitMerchants,
  isActive,
  merchantsPerLoad,
  monthlyCapacity,
  routeEnds,
  routePath,
  type MiddlemanRoute,
  type Route,
  type RouteLimit,
} from './trade'

// Trade's day and month. Each day, after the economy, every active route abroad moves its good for gold, by the
// seller's spare and the buyer's want and at its partner's price, in the order the routes were opened, and both sides
// earn a tariff; a middleman route's owner earns the difference between its ends' prices and a tariff at both. On the
// 1st each route's trade relationship grows or declines and its month is kept as last month.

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

/**
 * Next month's growth of a route while it runs (Fixed points), with its owner's customs union and, by sea, its Harbor
 * Expansion; a middleman route counts either end's.
 */
export function routeGrowth(state: GameState, rules: GameRules, route: Route): Fixed {
  const { relationship } = rules.trade
  const loads = route.merchants / merchantsPerLoad(route.kind)
  const base = relationship.growth + relationship.growthPerMore * (loads - 1)
  const ends = routeEnds(route)
  const union = ends.some((end) => hasTreaty(state, rules, 'customsUnion', route.owner, end))
    ? relationship.customsUnion
    : 0
  const sea = ends.some((end) => routePath(state, rules, route.owner, end) === 'sea')
    ? researchBonus(state, rules, route.owner, 'seaTrade.growth')
    : 0
  return mul(base, ONE + buildingsTotal(state, rules, route.owner, 'growthBonus') + union + sea)
}

/** Units of a good worth `value` each that `gold` buys, rounded down. */
const unitsFor = (gold: Fixed, value: Fixed): Fixed => Math.floor((gold * ONE) / value)

type Abroad = Extract<Route, { kind: 'international' }>

/** Whether `route` is its owner selling abroad. */
const isSale = (route: Route) => route.kind === 'international' && route.direction === 'sell'

/** An AI's two budgets for imports: for goods it works with, and for its people's luxuries. */
type Budget = 'work' | 'luxuries'

/** The budget that limits what an AI pays for `good`; null for food and equipment, which it buys in a crisis. */
const budgetFor = (good: TradeGood): Budget | null =>
  good === 'luxuries' ? 'luxuries' : good === 'food' || good === 'equipment' ? null : 'work'

/** The budget `route` is paid from: an AI's own, buying a good a budget limits. */
const budgetOf = (state: GameState, route: Route): Budget | null =>
  route.kind === 'international' && route.owner !== state.player && route.direction === 'buy'
    ? budgetFor(route.good)
    : null

/**
 * The gold an AI's `country` may spend this month on `good` from abroad. Minerals, goods and coal share
 * `importBudget` of a month of its tax and what its routes earned last month, by selling or as a middleman. Luxuries have
 * `luxuryBudget` of a month of tax to themselves.
 */
export function importBudget(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
): Fixed {
  if (good === 'luxuries')
    return mul(monthOfTax(state, rules, country), rules.ai.economy.luxuryBudget)
  let sold = 0
  for (const r of state.trade.routes)
    if (r.owner === country && (r.kind === 'middleman' || isSale(r))) sold += r.lastMonth?.gold ?? 0
  return mul(monthOfTax(state, rules, country), rules.ai.economy.importBudget) + sold
}

/** What `country`'s routes have paid from `budget` this month (≥ 0); 0 for none. */
function importsPaid(state: GameState, country: string, budget: Budget | null): Fixed {
  if (budget === null) return 0
  let paid = 0
  for (const r of state.trade.routes)
    if (r.owner === country && budgetOf(state, r) === budget) paid -= r.month.gold
  return paid
}

/** The gold `country` may pay (≥ 0) for `good` on another's route, `here` being it now: above the months of tax it keeps. */
export function partnerPays(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  here: CountryState,
): Fixed {
  const { trade } = rules
  const months = good === 'food' ? trade.food.reserveMonthsOfTax : trade.reserveMonthsOfTax
  return Math.max(0, here.stock.gold - monthOfTax(state, rules, country) * months)
}

/**
 * The gold `route`'s buyer may pay today (≥ 0), `here` being it as the day's earlier trade left it: a partner's
 * above the months of tax it keeps, the owner's whole treasury, and, for an AI's budgeted route, what is left
 * of its month's budget after `paid`.
 */
export function payableBy(
  state: GameState,
  rules: GameRules,
  route: Abroad,
  here: CountryState,
  paid: Fixed = importsPaid(state, route.owner, budgetOf(state, route)),
): Fixed {
  if (route.direction === 'sell') return partnerPays(state, rules, route.partner, route.good, here)
  const gold = Math.max(0, here.stock.gold)
  if (budgetOf(state, route) === null) return gold
  return Math.min(gold, Math.max(0, importBudget(state, rules, route.owner, route.good) - paid))
}

/** Whether `route`'s seller sells its whole stock: the player, on its own route, of all but food and luxuries. */
export const sellsWholeStock = (state: GameState, { owner, direction, good }: Abroad): boolean =>
  direction === 'sell' && owner === state.player && good !== 'food' && good !== 'luxuries'

/**
 * What `route`'s seller will sell (≥ 0), `here` as for `payableBy`: its spare; but the player, on its own route,
 * the whole stock of anything except food and luxuries.
 */
export function sellable(
  state: GameState,
  rules: GameRules,
  route: Abroad,
  here: CountryState,
): Fixed {
  const { good } = route
  const seller = route.direction === 'sell' ? route.owner : route.partner
  if (sellsWholeStock(state, route) && good !== 'luxuries') return Math.max(0, here.stock[good])
  return spareOf(state, rules, seller, good, here)
}

/**
 * What `route`'s buyer still wants, `here` as for `payableBy`, or null when it takes all it is brought: the
 * player on its own route, and an AI on one buying equipment, which it opened in a crisis. Food past an AI's want
 * would only rot.
 */
export function buyable(
  state: GameState,
  rules: GameRules,
  route: Abroad,
  here: CountryState,
): Fixed | null {
  if (route.direction === 'sell')
    return wantOf(state, rules, route.partner, route.good, here, route.owner)
  if (route.owner === state.player || route.good === 'equipment') return null
  return wantOf(state, rules, route.owner, route.good, here, route.partner)
}

/** The country selling on `route` and the one buying. */
const sidesOf = (route: Abroad): { seller: string; buyer: string } =>
  route.direction === 'sell'
    ? { seller: route.owner, buyer: route.partner }
    : { seller: route.partner, buyer: route.owner }

/** The gold a unit of its good costs on `route` this month. */
export function routePrice(state: GameState, rules: GameRules, route: Abroad): Fixed {
  const { seller, buyer } = sidesOf(route)
  return dealPrice(state, rules, seller, buyer, route.good, route.partner)
}

/** One day of a route: the units that move, what its seller is paid and its buyer pays, and the first limit that bit. */
interface RouteDay {
  units: Fixed
  paid: Fixed
  charged: Fixed
  limit: RouteLimit | null
}

/**
 * The units a day's merchants carry, cut to what its seller spares, its buyer wants (null: all it is brought) and
 * can pay at `price`.
 */
function unitsMoved(
  state: GameState,
  rules: GameRules,
  route: Abroad | MiddlemanRoute,
  cargo: Fixed,
  price: Fixed,
  { spare, wants, payable }: { spare: Fixed; wants: Fixed | null; payable: Fixed },
): { units: Fixed; limit: RouteLimit | null } {
  // Merchants carry the same units whatever they cost. A shortfall of cargo ships cuts a sea route in proportion.
  const carried = mulWide(dailyCapacity(state, rules, route), cargo)
  let units = unitsFor(carried, rules.trade.values[route.good])
  let limit: RouteLimit | null = cargo < ONE ? 'cargo' : null
  if (spare < units) {
    units = spare
    limit = 'spare'
  }
  if (wants !== null && wants < units) {
    units = wants
    limit = 'wants'
  }
  if (mul(units, price) > payable) {
    units = unitsFor(payable, price)
    limit = 'gold'
  }
  return { units, limit }
}

/** A middleman route's day: nothing while its buyer pays no more than its seller asks. */
function middlemanDay(
  countries: Record<string, CountryState>,
  state: GameState,
  rules: GameRules,
  route: MiddlemanRoute,
  cargo: Fixed,
): RouteDay {
  const { buys, sells } = middlemanPrices(state, rules, route.owner, route)
  if (sells <= buys) return { units: 0, paid: 0, charged: 0, limit: 'price' }
  const buyer = countries[route.buyer]!
  const { units, limit } = unitsMoved(state, rules, route, cargo, sells, {
    spare: spareOf(state, rules, route.seller, route.good, countries[route.seller]!),
    wants: wantOf(state, rules, route.buyer, route.good, buyer, route.seller),
    payable: partnerPays(state, rules, route.buyer, route.good, buyer),
  })
  return { units, paid: mul(units, buys), charged: mul(units, sells), limit }
}

/** A route's day between its owner and its partner. `paid` is as for `payableBy`. */
function routeDay(
  countries: Record<string, CountryState>,
  state: GameState,
  rules: GameRules,
  route: Abroad,
  cargo: Fixed,
  paid: Fixed,
): RouteDay {
  const sells = route.direction === 'sell'
  const seller = countries[sells ? route.owner : route.partner]!
  const buyer = countries[sells ? route.partner : route.owner]!
  const price = routePrice(state, rules, route)
  const { units, limit } = unitsMoved(state, rules, route, cargo, price, {
    spare: sellable(state, rules, route, seller),
    wants: buyable(state, rules, route, buyer),
    payable: payableBy(state, rules, route, buyer, paid),
  })
  const cost = mul(units, price)
  return { units, paid: cost, charged: cost, limit }
}

/**
 * A country's ledger and stocks after a route's day, as the seller or the buyer. `rare` is, for luxuries, what a
 * unit counts for to the buyer and the kinds rare to it.
 */
function settle(
  country: CountryState,
  good: TradeGood,
  side: 'seller' | 'buyer',
  units: Fixed,
  cost: Fixed,
  tariff: Fixed,
  rare: { worth: Fixed; kinds: readonly string[] },
): CountryState {
  const sign = side === 'seller' ? -1 : 1
  const stock = { ...country.stock, gold: country.stock.gold - sign * cost + tariff }
  const month: Ledger = addGold(addGold(country.month, 'trade', -sign * cost), 'tariffs', tariff)
  let luxuriesToday = country.luxuriesToday
  if (good === 'luxuries') {
    if (side === 'seller') {
      month.luxuriesSold += units
      luxuriesToday = { ...luxuriesToday, sold: luxuriesToday.sold + units }
    } else {
      const worth = mul(units, rare.worth)
      month.luxuriesBought += units
      month.luxuriesWorth += worth
      if (units > 0) month.luxuryKinds = [...new Set([...month.luxuryKinds, ...rare.kinds])]
      luxuriesToday = {
        ...luxuriesToday,
        bought: luxuriesToday.bought + units,
        worth: luxuriesToday.worth + worth,
      }
    }
  } else {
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

const NOT_RARE = { worth: ONE, kinds: [] }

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
  // What each AI's imports have cost each of its budgets this month, today's earlier routes included.
  const spent = new Map<string, Fixed>()
  /** `country`'s tariff on `gold` paid on a route, by land or `sea`. */
  const tariffOf = (country: string, gold: Fixed, sea: boolean) =>
    mul(gold, mul(rules.trade.tariff, ONE + tradeBonus(fitted, rules, country, sea).total))
  const routes = fitted.trade.routes.map((route): Route => {
    if (route.kind === 'domestic') return route
    if (!isActive(fitted, rules, route)) return { ...route, limit: null }
    const { owner, good } = route
    const bySea = (end: string) => routePath(fitted, rules, owner, end) === 'sea'
    const { seller, buyer } = route.kind === 'middleman' ? route : sidesOf(route)
    // Whether the goods leave the seller, and reach the buyer, by sea: one and the same but for a middleman.
    const sellerSea = bySea(route.kind === 'middleman' ? seller : route.partner)
    const buyerSea = route.kind === 'middleman' ? bySea(buyer) : sellerSea
    const cargo = sellerSea || buyerSea ? shareOf(owner) : ONE
    let day: RouteDay
    if (route.kind === 'middleman') day = middlemanDay(countries, fitted, rules, route, cargo)
    else {
      const budget = budgetOf(fitted, route)
      const account = `${owner} ${budget}`
      const paid = spent.get(account) ?? importsPaid(fitted, owner, budget)
      day = routeDay(countries, fitted, rules, route, cargo, paid)
      if (budget !== null) spent.set(account, paid + day.charged)
    }
    const { units, paid, charged, limit } = day
    const rare =
      good === 'luxuries'
        ? {
            worth: luxuryWorth(fitted, rules, seller, buyer),
            kinds: rareKinds(fitted, rules, seller, buyer),
          }
        : NOT_RARE
    const settled = (country: string, side: 'seller' | 'buyer', cost: Fixed, tariff: Fixed) => {
      countries[country] = settle(countries[country]!, good, side, units, cost, tariff, rare)
    }
    const sellerTariff = tariffOf(seller, paid, sellerSea)
    const buyerTariff = tariffOf(buyer, charged, buyerSea)
    settled(seller, 'seller', paid, sellerTariff)
    settled(buyer, 'buyer', charged, buyerTariff)
    let gold = route.kind === 'international' && route.direction === 'buy' ? -charged : paid
    let tariff = owner === seller ? sellerTariff : buyerTariff
    if (route.kind === 'middleman') {
      gold = charged - paid
      tariff = tariffOf(owner, paid, sellerSea) + tariffOf(owner, charged, buyerSea)
      const here = countries[owner]!
      countries[owner] = {
        ...here,
        stock: { ...here.stock, gold: here.stock.gold + gold + tariff },
        month: addGold(addGold(here.month, 'trade', gold), 'tariffs', tariff),
      }
    }
    const month = {
      moved: route.month.moved + units,
      gold: route.month.gold + gold,
      tariff: route.month.tariff + tariff,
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
