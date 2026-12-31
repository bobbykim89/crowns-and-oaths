import { equipmentInSurplus, shortOfEquipment, shortOfFood } from './ai-economy'
import { rivalOf } from './ai-rules'
import { applyCommand, type Command } from './commands'
import { foodDemand, outsideEconomy } from './economy-state'
import { equipmentUpkeepOf } from './equipment'
import { fixed, mul, mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { cargoNeed, cargoOf, routeNeed } from './navy'
import { ownedBy } from './ownership'
import { provinceOutput } from './province-output'
import { EMPTY_MONTH, isActive, merchantsOf, monthlyCapacity, routePath, type Route } from './trade'
import { tradeRefusal, type TradeCommand } from './trade-commands'
import type { TradeGood } from './trade-rules'

// The AI's trade: the route it opens at its think, one a month, and the food and equipment it buys in a crisis.

export type OpenCommand = Extract<TradeCommand, { type: 'openRoute' | 'openDomesticRoute' }>
type OpenRoute = Extract<TradeCommand, { type: 'openRoute' }>

/** The route `command` would open: one merchant at the starting relationship. */
function newRoute(state: GameState, rules: GameRules, country: string, command: OpenRoute): Route {
  return {
    id: 'route-new',
    owner: country,
    merchants: 1,
    relationship: rules.trade.relationship.start,
    stopped: false,
    since: state.day,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'international',
    partner: command.partner,
    good: command.good,
    direction: command.direction,
  }
}

/** The share of a new sea route's trade `country`'s cargo ships would carry, with its other routes. */
function cargoCut(state: GameState, rules: GameRules, country: string, route: Route): Fixed {
  const need = cargoNeed(state, rules, country) + routeNeed(state, rules, route)
  const cargo = cargoOf(state, rules, country)
  return need === 0 || cargo >= need ? ONE : ratio(cargo, need)
}

/** Food `country` has above `spareAboveDays` of its demand (≥ 0). */
function spareFood(state: GameState, rules: GameRules, country: string): Fixed {
  const food = state.countries[country]!.stock.food
  return Math.max(0, food - foodDemand(state, rules, country) * rules.trade.food.spareAboveDays)
}

/** What `country` could sell of food or luxuries (≥ 0): food above its reserve, a month of today's spare luxuries. */
function spareOf(state: GameState, rules: GameRules, country: string, good: TradeGood): Fixed {
  if (good === 'food') return spareFood(state, rules, country)
  const today = state.countries[country]!.luxuriesToday
  return Math.max(0, 30 * (today.made - today.sold))
}

/**
 * What `partner` still wants of `good` from abroad (≥ 0): food up to its wanted days of demand, a month of today's
 * luxuries short of its wants. Never any other good: a partner would buy those unasked, without limit, so the
 * AI doesn't sell them.
 */
function unmetOf(state: GameState, rules: GameRules, partner: string, good: TradeGood): Fixed {
  const there = state.countries[partner]!
  if (good === 'food')
    return Math.max(
      0,
      foodDemand(state, rules, partner) * rules.trade.food.wantedUpToDays - there.stock.food,
    )
  if (good === 'luxuries') {
    const t = there.luxuriesToday
    const had = t.made - t.sold + mul(t.bought, rules.trade.luxuries.foreignWeight)
    return Math.max(0, 30 * (t.wanted - had))
  }
  return 0
}

/**
 * Gold a month `command`'s new route would bring `country`. Domestic: its province's tax × the domestic bonus,
 * 30 days; nothing while the province is occupied or in revolt, when it pays no tax. Selling: the route's
 * capacity or the value of the spare or of the partner's unmet want, whichever is least, plus the tariff; only
 * food and luxuries. Buying food, while short: `foodShortWeight` × the capacity, from
 * a partner with food to spare; buying equipment, while short: `equipmentShortWeight` × the capacity, from a
 * partner whose equipment is in surplus; buying anything else is worth nothing. A sea route's is cut to its share of
 * cargo ships.
 */
export function routeValue(
  state: GameState,
  rules: GameRules,
  country: string,
  command: OpenCommand,
): Fixed {
  return valueOf(state, rules, country, command, newMemo())
}

/** What one think's weighing of routes works out once: each partner's path, whether food and equipment are short. */
interface Memo {
  paths: Map<string, 'land' | 'sea' | null>
  short: boolean | undefined
  equipmentShort: boolean | undefined
}

const newMemo = (): Memo => ({ paths: new Map(), short: undefined, equipmentShort: undefined })

/** `routeValue`, the cheap checks first and the path (a search of the map) last, once a partner. */
function valueOf(
  state: GameState,
  rules: GameRules,
  country: string,
  command: OpenCommand,
  memo: Memo,
): Fixed {
  if (command.type === 'openDomesticRoute') {
    // Occupied or in revolt, the province pays no tax, so neither does its route.
    if (outsideEconomy(state.provinces[command.province]!)) return 0
    return 30 * mul(provinceOutput(state, rules, command.province).tax, rules.trade.domestic.tax)
  }
  const { partner, good } = command
  if (!state.countries[partner]) return 0
  if (command.direction === 'sell') {
    if (unmetOf(state, rules, partner, good) <= 0) return 0
    if (spareOf(state, rules, country, good) <= 0) return 0
  } else if (good === 'food') {
    memo.short ??= shortOfFood(state, rules, country)
    if (!memo.short || spareFood(state, rules, partner) <= 0) return 0
  } else if (good === 'equipment') {
    memo.equipmentShort ??= shortOfEquipment(state, rules, country)
    if (!memo.equipmentShort || !equipmentInSurplus(state, rules, partner)) return 0
  } else return 0
  let path = memo.paths.get(partner)
  if (path === undefined) {
    path = routePath(state, rules, country, partner)
    memo.paths.set(partner, path)
  }
  if (path === null) return 0
  const route = newRoute(state, rules, country, command)
  const capacity = monthlyCapacity(state, rules, route)
  const value =
    command.direction === 'sell'
      ? mul(
          Math.min(
            capacity,
            mulWide(
              Math.min(spareOf(state, rules, country, good), unmetOf(state, rules, partner, good)),
              rules.trade.values[good],
            ),
          ),
          ONE + rules.trade.tariff,
        )
      : mul(
          capacity,
          good === 'food'
            ? rules.ai.economy.foodShortWeight
            : rules.ai.economy.equipmentShortWeight,
        )
  return path === 'sea' ? mul(value, cargoCut(state, rules, country, route)) : value
}

/** The best of `candidates` by value above 0 that `country` may open; the first on a tie. */
function bestOf(
  state: GameState,
  rules: GameRules,
  country: string,
  candidates: readonly OpenCommand[],
): Command | null {
  const memo = newMemo()
  const valued = candidates
    .map((command) => ({ command, value: valueOf(state, rules, country, command, memo) }))
    .filter((c) => c.value > 0)
  // Stable: a tie keeps the candidates' order. Only the winners need the (costlier) refusal check.
  valued.sort((a, b) => b.value - a.value)
  for (const { command } of valued)
    if (tradeRefusal(state, rules, country, command) === null) return command
  return null
}

const hasFreeMerchant = (state: GameState, rules: GameRules, country: string) => {
  const { total, working } = merchantsOf(state, rules, country)
  return working < total
}

/** The partners `country` would trade with: every other country with land that isn't its rival. */
function partners(state: GameState, rules: GameRules, country: string): string[] {
  return rules.countries.filter(
    (c) =>
      c !== country &&
      state.countries[c] !== undefined &&
      !rivalOf(state, rules, country, c) &&
      ownedBy(state, rules, c).length > 0,
  )
}

/** The goods the AI sells: those a partner buys only up to its wants. */
const SOLD = ['food', 'luxuries'] as const

/**
 * With every merchant at work, the first of `country`'s routes abroad that moved nothing last month, closed.
 * Else the route `country` opens at its think, with a free merchant: of selling food and luxuries to every partner that
 * isn't a rival, buying food while short, and a domestic route in each of its provinces, the one worth most.
 * Ties go abroad first, then by partner, then by good.
 */
export function routeMove(state: GameState, rules: GameRules, country: string): Command | null {
  if (!state.countries[country]) return null
  if (!hasFreeMerchant(state, rules, country)) {
    // A route abroad that moved nothing all last month frees its merchant for a better one.
    const idle = state.trade.routes.find(
      (r) =>
        r.owner === country &&
        r.kind === 'international' &&
        r.lastMonth !== null &&
        r.lastMonth.moved === 0,
    )
    return idle ? { type: 'routeAction', route: idle.id, action: 'close' } : null
  }
  const candidates: OpenCommand[] = []
  for (const partner of partners(state, rules, country)) {
    for (const good of SOLD)
      candidates.push({ type: 'openRoute', partner, good, direction: 'sell' })
    candidates.push({ type: 'openRoute', partner, good: 'food', direction: 'buy' })
  }
  for (const p of ownedBy(state, rules, country))
    candidates.push({ type: 'openDomesticRoute', province: p.key })
  return bestOf(state, rules, country, candidates)
}

/** Whether `r` is one of `country`'s routes buying `good` abroad. */
const buyingRoute = (r: Route, country: string, good: TradeGood) =>
  r.owner === country && r.kind === 'international' && r.good === good && r.direction === 'buy'

/**
 * The route `country` closes to free a merchant for buying `good`: its route selling `good`, else the one that
 * earned least last month (ties to the first opened) with one buying equipment last, never a route already buying
 * food or `good`. Null for none.
 */
function leastRoute(state: GameState, country: string, good: 'food' | 'equipment'): Route | null {
  const mine = state.trade.routes.filter(
    (r) =>
      r.owner === country && !buyingRoute(r, country, 'food') && !buyingRoute(r, country, good),
  )
  const selling = mine.find(
    (r) => r.kind === 'international' && r.good === good && r.direction === 'sell',
  )
  const earned = (r: Route) => r.lastMonth?.gold ?? 0
  const least = (routes: readonly Route[]) =>
    routes.reduce<Route | null>(
      (low, r) => (low === null || earned(r) < earned(low) ? r : low),
      null,
    )
  // A route buying equipment only costs gold, so it would always be the least: it goes last, or the equipment
  // crisis would take another merchant to open it again, every think.
  return selling ?? least(mine.filter((r) => !buyingRoute(r, country, 'equipment'))) ?? least(mine)
}

/**
 * A crisis route: `country` opens a route buying `good` from the best partner. With every merchant at work it first
 * closes a route to free one (`leastRoute`). It closes nothing when no partner would sell it `good`.
 */
function crisisRoute(
  state: GameState,
  rules: GameRules,
  country: string,
  good: 'food' | 'equipment',
): Command[] {
  const buying = partners(state, rules, country).map((partner): OpenCommand => ({
    type: 'openRoute',
    partner,
    good,
    direction: 'buy',
  }))
  if (hasFreeMerchant(state, rules, country)) {
    const open = bestOf(state, rules, country, buying)
    return open === null ? [] : [open]
  }
  const memo = newMemo()
  if (!buying.some((c) => valueOf(state, rules, country, c, memo) > 0)) return []
  const closing = leastRoute(state, country, good)
  if (closing === null) return []
  const close: Command = { type: 'routeAction', route: closing.id, action: 'close' }
  const closed = applyCommand(state, rules, country, close)
  if (!closed.ok) return []
  const open = bestOf(closed.state, rules, country, buying)
  return open === null ? [] : [close, open]
}

/**
 * What `country` does in a crisis, while its food is short: it opens a route buying food from the best partner
 * (`crisisRoute`).
 */
export function foodRouteMove(state: GameState, rules: GameRules, country: string): Command[] {
  if (!state.countries[country] || !shortOfFood(state, rules, country)) return []
  return crisisRoute(state, rules, country, 'food')
}

/**
 * One more merchant for `route`, which `country` buys equipment on. With none free it first closes a route
 * (`leastRoute`). None while gold or a lack of cargo ships holds the route back: more merchants would move no more.
 */
function addMerchantMove(
  state: GameState,
  rules: GameRules,
  country: string,
  route: Route,
): Command[] {
  if (route.limit !== null) return []
  const add: Command = { type: 'routeAction', route: route.id, action: 'addMerchant' }
  if (hasFreeMerchant(state, rules, country)) return [add]
  const closing = leastRoute(state, country, 'equipment')
  if (closing === null) return []
  const close = closeRoute(closing)
  const closed = applyCommand(state, rules, country, close)
  return closed.ok && hasFreeMerchant(closed.state, rules, country) ? [close, add] : []
}

const closeRoute = (route: Route): Command => ({
  type: 'routeAction',
  route: route.id,
  action: 'close',
})

/** Its seller has no more to sell than it makes. */
const dry = (route: Route) => route.limit === 'spare'

/**
 * The equipment a month `route` can bring: at a full relationship what its merchants carry, or, its seller run
 * dry, what it moved last month.
 */
function equipmentCarried(state: GameState, rules: GameRules, route: Route): Fixed {
  if (dry(route)) return route.lastMonth?.moved ?? 0
  const gold = monthlyCapacity(state, rules, { ...route, relationship: fixed(100) })
  return ratio(gold, rules.trade.values.equipment)
}

/**
 * What `country` does for its equipment at its think. Once its stock is in surplus, or once it isn't short and its
 * workshops made its month's upkeep last month, it closes its routes buying equipment. While short, when those
 * routes can't bring what its workshops don't make (`equipmentCarried`), it adds a merchant to one whose seller has
 * more (`addMerchantMove`); with none, it opens one from the best partner whose equipment is in surplus
 * (`crisisRoute`), closing those that can't run or whose dry seller sold nothing all last month.
 */
export function equipmentRouteMove(state: GameState, rules: GameRules, country: string): Command[] {
  const here = state.countries[country]
  if (!here) return []
  const short = shortOfEquipment(state, rules, country)
  const routes = state.trade.routes.filter((r) => buyingRoute(r, country, 'equipment'))
  const made = here.lastMonth?.equipment.workshops ?? 0
  const upkeep = equipmentUpkeepOf(state, rules, country)
  if (equipmentInSurplus(state, rules, country) || (!short && made >= upkeep)) {
    return routes.map(closeRoute)
  }
  if (!short) return []
  const dead = routes.filter(
    (r) => !isActive(state, rules, r) || (dry(r) && r.lastMonth?.moved === 0),
  )
  const live = routes.filter((r) => !dead.includes(r))
  const carried = live.reduce((sum, r) => sum + equipmentCarried(state, rules, r), 0)
  if (live.length > 0 && made + carried >= upkeep) return []
  const growing = live.find((r) => !dry(r))
  if (growing) return addMerchantMove(state, rules, country, growing)
  const closes = dead.map(closeRoute)
  let s = state
  for (const close of closes) {
    const done = applyCommand(s, rules, country, close)
    if (!done.ok) return []
    s = done.state
  }
  const open = crisisRoute(s, rules, country, 'equipment')
  return open.length > 0 ? [...closes, ...open] : []
}
