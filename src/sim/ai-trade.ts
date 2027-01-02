import { middlemanMove } from './ai-middleman'
import { available } from './ai-savings'
import { dealPrice } from './deals'
import { equipmentInSurplus, shortOfEquipment, shortOfFood } from './market'
import {
  mineralWorth,
  newRouteMemo,
  offersAbroad,
  offerWorth,
  partners,
  routeValue,
  workshopsNeedOre,
  type OpenCommand,
  type RouteMemo,
} from './ai-route-value'
import { applyCommand, type Command } from './commands'
import { equipmentUpkeepOf } from './equipment'
import { fixed, mulWide, ONE, ratio, type Fixed } from './fixed'
import { tariffShare } from './forecast'
import type { GameRules, GameState } from './game'
import { cargoOf, cargoOnOrder } from './navy'
import { ownedBy } from './ownership'
import { isActive, merchantsOf, monthlyCapacity, openingCost, routePath, type Route } from './trade'
import { isTradeCommand, tradeRefusal } from './trade-commands'
import type { TradeGood } from './trade-rules'

// The AI's trade: where its merchants go at its think, the ore it stops buying, and the food and equipment it buys in
// a crisis.

interface Candidate {
  command: Command
  worth: Fixed
}

/** Gold a country won't open a route with, except one buying ore its workshops wait for (`forOre`). */
interface Kept {
  gold: Fixed
  forOre: boolean
}

const NOTHING_KEPT: Kept = { gold: 0, forOre: true }

/** The best of `candidates` by worth above 0 that `country` may do with the gold it hasn't `kept`; the first on a tie. */
function bestOf(
  state: GameState,
  rules: GameRules,
  country: string,
  candidates: readonly Candidate[],
  kept: Kept = NOTHING_KEPT,
): Candidate | null {
  const gold = state.countries[country]!.stock.gold
  const keeps = (command: Command) => {
    if (kept.gold <= 0) return true
    if (command.type !== 'openRoute' && command.type !== 'openDomesticRoute') return true
    const ore =
      command.type === 'openRoute' && command.good === 'minerals' && command.direction === 'buy'
    if (ore && kept.forOre) return true
    const kind = command.type === 'openRoute' ? 'international' : 'domestic'
    return gold - openingCost(state, rules, country, kind) >= kept.gold
  }
  // Stable: a tie keeps the candidates' order. Only the winners need the (costlier) refusal check.
  const sorted = candidates.filter((c) => c.worth > 0).sort((a, b) => b.worth - a.worth)
  for (const candidate of sorted) {
    const { command } = candidate
    if (
      isTradeCommand(command) &&
      keeps(command) &&
      tradeRefusal(state, rules, country, command) === null
    )
      return candidate
  }
  return null
}

const valued = (
  state: GameState,
  rules: GameRules,
  country: string,
  commands: readonly OpenCommand[],
  memo: RouteMemo = newRouteMemo(),
): Candidate[] =>
  commands.map((command) => ({ command, worth: routeValue(state, rules, country, command, memo) }))

const hasFreeMerchant = (state: GameState, rules: GameRules, country: string) => {
  const { total, working } = merchantsOf(state, rules, country)
  return working < total
}

/**
 * One more merchant on each of `country`'s routes abroad that carried its all on its last day, worth what the route
 * would bring with one more less what it would as it is. None on a route buying food or equipment, which their own
 * crises look after.
 */
function moreMerchants(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo,
): Candidate[] {
  return state.trade.routes.flatMap((r) => {
    if (r.owner !== country || r.kind !== 'international' || r.limit !== null) return []
    if (buyingRoute(r, country, 'food') || buyingRoute(r, country, 'equipment')) return []
    if (!isActive(state, rules, r)) return []
    const worth = (merchants: number) =>
      offerWorth(state, rules, country, r, memo, merchants, false)
    return [
      {
        command: { type: 'routeAction', route: r.id, action: 'addMerchant' } as const,
        worth: worth(r.merchants + 1) - worth(r.merchants),
      },
    ]
  })
}

/**
 * The gold `country` keeps for a workshop while its equipment is short, whatever route it might open: the cheapest
 * that makes any. None when it isn't short. The workshops it has come first: ore they wait for may take that gold.
 */
function workshopGold(state: GameState, rules: GameRules, country: string): Kept {
  if (!shortOfEquipment(state, rules, country)) return NOTHING_KEPT
  const costs = rules.buildings
    .filter((b) => (b.effects.workshop?.equipmentPerDay ?? 0) > 0)
    .map((b) => b.cost.gold)
  const gold = costs.length === 0 ? 0 : Math.min(...costs)
  return { gold, forOre: workshopsNeedOre(state, rules, country) }
}

/** Whether `command` opens a route that earns, an investment as a building is: one that sells, a middleman's or a domestic one. */
export const isInvestment = (command: Command): boolean =>
  command.type === 'openDomesticRoute' ||
  command.type === 'openMiddleman' ||
  (command.type === 'openRoute' && command.direction === 'sell')

/**
 * Where a merchant of `country` goes at its think. A middleman route that earned nothing all last month closes, and a
 * new one comes first when it pays well enough (`middlemanMove`). Otherwise, of every route abroad with a partner that isn't a rival, one
 * more merchant on a route it has, and a domestic route in each of its provinces, what is worth most. Ties go
 * abroad first, then by partner, then by good. With no merchant free, it closes the first route abroad that moved
 * nothing all last month, unless its ships are being built. Else its domestic route worth least gives way to the best abroad, when that is
 * worth at least `swap` times as much. While its equipment is short, it opens none with the gold for a workshop, but
 * to buy the ore its workshops wait for. Trade's savings pay for opening any route, and building's too for one that
 * earns (`isInvestment`).
 */
export function routeMove(state: GameState, rules: GameRules, country: string): Command[] {
  if (!state.countries[country]) return []
  const memo = newRouteMemo()
  const kept = workshopGold(state, rules, country)
  const forBuying = available(state, country, 'trade')
  const forEarning = available(state, country, 'trade', 'building')
  const pays = (c: OpenCommand) => {
    const kind = c.type === 'openRoute' ? 'international' : 'domestic'
    return openingCost(state, rules, country, kind) <= (isInvestment(c) ? forEarning : forBuying)
  }
  let found: Candidate[] | undefined
  const abroad = () =>
    (found ??= [
      ...valued(
        state,
        rules,
        country,
        offersAbroad(state, rules, country, memo).filter(pays),
        memo,
      ),
      ...moreMerchants(state, rules, country, memo),
    ])
  let valuedHome: Candidate[] | undefined
  const home = () =>
    (valuedHome ??= valued(
      state,
      rules,
      country,
      ownedBy(state, rules, country)
        .map((p): OpenCommand => ({ type: 'openDomesticRoute', province: p.key }))
        .filter(pays),
      memo,
    ))
  const mine = state.trade.routes.filter((r) => r.owner === country)
  // A route abroad that moved nothing all last month, or since, frees its merchant for a better one. One that waits
  // for ships being built, or that came since it last ran, stays.
  const ships = () => cargoOf(state, rules, country) + cargoOnOrder(state, rules, country) > 0
  const isIdle = (r: Route) =>
    r.kind !== 'domestic' &&
    r.lastMonth?.moved === 0 &&
    r.month.moved === 0 &&
    !(r.limit === 'cargo' && ships())
  const done = mine.find((r) => r.kind === 'middleman' && isIdle(r))
  if (done) return [closeRoute(done)]
  const between = middlemanMove(
    state,
    rules,
    country,
    memo,
    // It keeps the gold its army and navy saved, too.
    Math.max(kept.gold, state.countries[country]!.stock.gold - forEarning),
    (s) => bestOf(s, rules, country, [...abroad(), ...home()], kept)?.worth ?? 0,
  )
  if (between.length > 0) return between
  if (hasFreeMerchant(state, rules, country)) {
    const best = bestOf(state, rules, country, [...abroad(), ...home()], kept)
    return best === null ? [] : [best.command]
  }
  const idle = mine.find(isIdle)
  if (idle) return [closeRoute(idle)]
  let least: { route: Route; worth: Fixed } | null = null
  for (const route of mine) {
    if (route.kind !== 'domestic') continue
    const open: OpenCommand = { type: 'openDomesticRoute', province: route.province }
    const worth = routeValue(state, rules, country, open, memo)
    if (least === null || worth < least.worth) least = { route, worth }
  }
  if (least === null) return []
  const enough = mulWide(least.worth, rules.ai.economy.swap)
  const better = abroad().filter((c) => c.worth >= enough)
  if (better.length === 0) return []
  const close = closeRoute(least.route)
  const closed = applyCommand(state, rules, country, close)
  if (!closed.ok) return []
  const best = bestOf(closed.state, rules, country, better, kept)
  return best === null ? [] : [close, best.command]
}

/**
 * `country`'s routes buying minerals, closed once what a unit makes (`mineralWorth`) is below its price less the
 * tariff on it: when nobody wants its equipment any more, it stops buying the ore.
 */
export function importStops(state: GameState, rules: GameRules, country: string): Command[] {
  const routes = state.trade.routes.filter((r) => buyingRoute(r, country, 'minerals'))
  if (routes.length === 0) return []
  const worth = mineralWorth(state, rules, country)
  return routes
    .filter((r) => {
      const partner = r.kind === 'international' ? r.partner : country
      const sea = routePath(state, rules, country, partner) === 'sea'
      const cost = mulWide(
        dealPrice(state, rules, partner, country, 'minerals', partner),
        ONE - tariffShare(state, rules, country, sea),
      )
      return worth < cost
    })
    .map(closeRoute)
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
    const open = bestOf(state, rules, country, valued(state, rules, country, buying))
    return open === null ? [] : [open.command]
  }
  if (!valued(state, rules, country, buying).some((c) => c.worth > 0)) return []
  const closing = leastRoute(state, country, good)
  if (closing === null) return []
  const close: Command = { type: 'routeAction', route: closing.id, action: 'close' }
  const closed = applyCommand(state, rules, country, close)
  if (!closed.ok) return []
  const open = bestOf(closed.state, rules, country, valued(closed.state, rules, country, buying))
  return open === null ? [] : [close, open.command]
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
