import { shortOfFood } from './ai-economy'
import { rivalOf } from './ai-rules'
import { applyCommand, type Command } from './commands'
import { foodDemand } from './economy-state'
import { mul, mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { cargoNeed, cargoOf, routeNeed } from './navy'
import { ownedBy } from './ownership'
import { provinceOutput } from './province-output'
import { EMPTY_MONTH, merchantsOf, monthlyCapacity, routePath, type Route } from './trade'
import { tradeRefusal, type TradeCommand } from './trade-commands'
import type { TradeGood } from './trade-rules'

// The AI's trade: the route it opens at its think, one a month, and the food it buys in a crisis.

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
 * Whether `partner` wants `good` bought from abroad: food below its wanted days, luxuries below its wants.
 * Never any other good: a partner would buy those unasked, without limit, so the AI doesn't sell them.
 */
function partnerWants(
  state: GameState,
  rules: GameRules,
  partner: string,
  good: TradeGood,
): boolean {
  const there = state.countries[partner]!
  if (good === 'food')
    return foodDemand(state, rules, partner) * rules.trade.food.wantedUpToDays > there.stock.food
  if (good === 'luxuries') {
    const t = there.luxuriesToday
    return t.wanted > t.made - t.sold + mul(t.bought, rules.trade.luxuries.foreignWeight)
  }
  return false
}

/**
 * Gold a month `command`'s new route would bring `country`. Domestic: its province's tax × the domestic bonus,
 * 30 days. Selling: the route's capacity or the spare's value, whichever is less, plus the tariff; only food
 * and luxuries, and only to a partner that wants them. Buying food, while short: `foodShortWeight` × the capacity, from
 * a partner with food to spare; buying anything else is worth nothing. A sea route's is cut to its share of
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

/** What one think's weighing of routes works out once: each partner's path and whether food is short. */
interface Memo {
  paths: Map<string, 'land' | 'sea' | null>
  short: boolean | undefined
}

const newMemo = (): Memo => ({ paths: new Map(), short: undefined })

/** `routeValue`, the cheap checks first and the path (a search of the map) last, once a partner. */
function valueOf(
  state: GameState,
  rules: GameRules,
  country: string,
  command: OpenCommand,
  memo: Memo,
): Fixed {
  if (command.type === 'openDomesticRoute') {
    return 30 * mul(provinceOutput(state, rules, command.province).tax, rules.trade.domestic.tax)
  }
  const { partner, good } = command
  if (!state.countries[partner]) return 0
  if (command.direction === 'sell') {
    if (!partnerWants(state, rules, partner, good)) return 0
    if (spareOf(state, rules, country, good) <= 0) return 0
  } else {
    if (good !== 'food') return 0
    memo.short ??= shortOfFood(state, rules, country)
    if (!memo.short || spareFood(state, rules, partner) <= 0) return 0
  }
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
            mulWide(spareOf(state, rules, country, good), rules.trade.values[good]),
          ),
          ONE + rules.trade.tariff,
        )
      : mul(capacity, rules.ai.economy.foodShortWeight)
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
 * The route `country` opens at its think, with a free merchant: of selling food and luxuries to every partner that
 * isn't a rival, buying food while short, and a domestic route in each of its provinces, the one worth most.
 * Ties go abroad first, then by partner, then by good.
 */
export function routeMove(state: GameState, rules: GameRules, country: string): Command | null {
  if (!state.countries[country] || !hasFreeMerchant(state, rules, country)) return null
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

/**
 * What `country` does in a crisis, while its food is short: it opens a route buying food from the best partner.
 * With every merchant at work it first closes a route to free one: its route selling food, else the one that
 * earned least last month (ties to the first opened). It closes nothing when no partner would sell it food.
 */
export function foodRouteMove(state: GameState, rules: GameRules, country: string): Command[] {
  if (!state.countries[country] || !shortOfFood(state, rules, country)) return []
  const buying = partners(state, rules, country).map((partner): OpenCommand => ({
    type: 'openRoute',
    partner,
    good: 'food',
    direction: 'buy',
  }))
  if (hasFreeMerchant(state, rules, country)) {
    const open = bestOf(state, rules, country, buying)
    return open === null ? [] : [open]
  }
  const memo = newMemo()
  if (!buying.some((c) => valueOf(state, rules, country, c, memo) > 0)) return []
  const mine = state.trade.routes.filter((r) => r.owner === country)
  const sellingFood = mine.find(
    (r) => r.kind === 'international' && r.good === 'food' && r.direction === 'sell',
  )
  const earned = (r: Route) => r.lastMonth?.gold ?? 0
  const least = mine.reduce<Route | null>(
    (low, r) => (low === null || earned(r) < earned(low) ? r : low),
    null,
  )
  const closing = sellingFood ?? least
  if (closing === null) return []
  const close: Command = { type: 'routeAction', route: closing.id, action: 'close' }
  const closed = applyCommand(state, rules, country, close)
  if (!closed.ok) return []
  const open = bestOf(closed.state, rules, country, buying)
  return open === null ? [] : [close, open]
}
