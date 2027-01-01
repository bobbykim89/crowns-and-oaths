import type { Refusal } from './commands'
import type { CountryState } from './economy-state'
import type { GameRules, GameState } from './game'
import {
  editCost,
  EMPTY_MONTH,
  importsRefused,
  merchantsOf,
  merchantsPerLoad,
  openingCost,
  routeBlock,
  type Route,
  type RouteBlock,
} from './trade'
import { TRADE_GOODS, type TradeGood } from './trade-rules'
import { targetProblem } from './treaties'

// The player's trade as commands: open a route abroad or at home, then stop, resume, close it or move
// merchants on and off it. Checked, then applied at once, even while paused.

export type TradeCommand =
  | { type: 'openRoute'; partner: string; good: TradeGood; direction: 'buy' | 'sell' }
  | { type: 'openDomesticRoute'; province: string }
  /** Carries `good` from `seller` to `buyer`, both foreign, with two merchants. */
  | { type: 'openMiddleman'; seller: string; buyer: string; good: TradeGood }
  /** Changes an international route's good or direction, keeping its merchants and relationship. */
  | { type: 'editRoute'; route: string; good: TradeGood; direction: 'buy' | 'sell' }
  /** Lets others' routes sell the player `good`, or not. */
  | { type: 'acceptImports'; good: TradeGood; accept: boolean }
  /** Merchants join and leave a middleman route two at a time. */
  | {
      type: 'routeAction'
      route: string
      action: 'stop' | 'resume' | 'close' | 'addMerchant' | 'removeMerchant'
    }

export const TRADE_COMMANDS: readonly TradeCommand['type'][] = [
  'openRoute',
  'openDomesticRoute',
  'openMiddleman',
  'editRoute',
  'acceptImports',
  'routeAction',
]

export function isTradeCommand(command: { type: string }): command is TradeCommand {
  return (TRADE_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** A block's refusal: the reason a route to `partner` can't run. */
export function blockRefusal(rules: GameRules, block: RouteBlock, partner: string): Refusal {
  if (block === 'war') return refuse('ui.trade.atWar', { country: partner })
  if (block === 'embargo') return refuse('ui.trade.embargo', { country: partner })
  if (block === 'refuses') {
    return refuse('ui.trade.refuses', { country: partner, value: `${rules.trade.acceptBelow}` })
  }
  return refuse('ui.trade.noPath', { country: partner })
}

/** Why `country` has no merchants free for one more load on a route of `kind`, or null when it has. */
function merchantRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  kind: Route['kind'],
): Refusal | null {
  const { total, working } = merchantsOf(state, rules, country)
  const load = merchantsPerLoad(kind)
  if (total - working >= load) return null
  return refuse(load === 1 ? 'ui.trade.noMerchant' : 'ui.trade.needTwoMerchants')
}

/** Why `country` can't give a trade command now, or null when it can. */
export function tradeRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: TradeCommand,
): Refusal | null {
  const here = state.countries[country]
  if (!here) return refuse('ui.build.notYours')
  if (command.type === 'acceptImports') {
    if (country !== state.player) return refuse('ui.build.notYours')
    if (!(TRADE_GOODS as readonly string[]).includes(command.good)) {
      return refuse('ui.trade.unknownGood')
    }
    return state.trade.imports[command.good] === command.accept
      ? refuse('ui.trade.unchanged')
      : null
  }
  const mine = state.trade.routes.filter((r) => r.owner === country)
  if (command.type === 'openRoute') {
    const target = targetProblem(state, rules, country, command.partner)
    if (target !== null) return target
    if (!(TRADE_GOODS as readonly string[]).includes(command.good)) {
      return refuse('ui.trade.unknownGood')
    }
    const open = mine.some(
      (r) =>
        r.kind === 'international' &&
        r.partner === command.partner &&
        r.good === command.good &&
        r.direction === command.direction,
    )
    if (open) return refuse('ui.trade.alreadyOpen')
    if (importsRefused(state, country, command.partner, command.good, command.direction)) {
      return refuse('ui.trade.importsOff', { country: command.partner })
    }
    const merchant = merchantRefusal(state, rules, country, 'international')
    if (merchant !== null) return merchant
    const block = routeBlock(state, rules, country, command.partner)
    if (block !== null) return blockRefusal(rules, block, command.partner)
    if (here.stock.gold < openingCost(state, rules, country, 'international')) {
      return refuse('ui.trade.needGold')
    }
    return null
  }
  if (command.type === 'openMiddleman') {
    const { seller, buyer, good } = command
    for (const end of [seller, buyer]) {
      const target = targetProblem(state, rules, country, end)
      if (target !== null) return target
    }
    if (seller === buyer) return refuse('ui.trade.sameEnds')
    if (!(TRADE_GOODS as readonly string[]).includes(good)) return refuse('ui.trade.unknownGood')
    const open = mine.some(
      (r) => r.kind === 'middleman' && r.seller === seller && r.buyer === buyer && r.good === good,
    )
    if (open) return refuse('ui.trade.alreadyOpen')
    if (importsRefused(state, country, buyer, good, 'sell')) {
      return refuse('ui.trade.importsOff', { country: buyer })
    }
    const merchants = merchantRefusal(state, rules, country, 'middleman')
    if (merchants !== null) return merchants
    for (const end of [seller, buyer]) {
      const block = routeBlock(state, rules, country, end)
      if (block !== null) return blockRefusal(rules, block, end)
    }
    return here.stock.gold < openingCost(state, rules, country, 'middleman')
      ? refuse('ui.trade.needGold')
      : null
  }
  if (command.type === 'openDomesticRoute') {
    if (state.provinces[command.province]?.owner !== country) return refuse('ui.build.notYours')
    if (mine.some((r) => r.kind === 'domestic' && r.province === command.province)) {
      return refuse('ui.trade.alreadyOpen')
    }
    const merchant = merchantRefusal(state, rules, country, 'domestic')
    if (merchant !== null) return merchant
    if (here.stock.gold < openingCost(state, rules, country, 'domestic')) {
      return refuse('ui.trade.needGold')
    }
    return null
  }
  const route = mine.find((r) => r.id === command.route)
  if (!route) return refuse('ui.trade.noRoute')
  if (command.type === 'editRoute') {
    if (route.kind === 'domestic') return refuse('ui.trade.editDomestic')
    if (route.kind === 'middleman') return refuse('ui.trade.editMiddleman')
    if (!(TRADE_GOODS as readonly string[]).includes(command.good)) {
      return refuse('ui.trade.unknownGood')
    }
    if (route.good === command.good && route.direction === command.direction) {
      return refuse('ui.trade.unchanged')
    }
    const open = mine.some(
      (r) =>
        r.kind === 'international' &&
        r.id !== route.id &&
        r.partner === route.partner &&
        r.good === command.good &&
        r.direction === command.direction,
    )
    if (open) return refuse('ui.trade.alreadyOpen')
    return here.stock.gold < editCost(state, rules, country) ? refuse('ui.trade.needGold') : null
  }
  switch (command.action) {
    case 'stop':
      return route.stopped ? refuse('ui.trade.alreadyStopped') : null
    case 'resume':
      return route.stopped ? null : refuse('ui.trade.notStopped')
    case 'addMerchant':
      return merchantRefusal(state, rules, country, route.kind)
    case 'removeMerchant':
      if (route.merchants > merchantsPerLoad(route.kind)) return null
      return refuse(route.kind === 'middleman' ? 'ui.trade.lastPair' : 'ui.trade.lastMerchant')
    case 'close':
      return null
  }
}

/** `command` applied; `tradeRefusal` has already passed it. */
export function applyTradeCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: TradeCommand,
): GameState {
  const { trade } = state
  if (command.type === 'acceptImports') {
    const imports = { ...trade.imports, [command.good]: command.accept }
    return { ...state, trade: { ...trade, imports } }
  }
  if (command.type === 'editRoute') {
    // Its merchants, relationship and month stay; the limit is worked out again tomorrow.
    const routes = trade.routes.map((r) =>
      r.id === command.route && r.kind === 'international'
        ? { ...r, good: command.good, direction: command.direction, limit: null }
        : r,
    )
    return { ...pay(state, country, editCost(state, rules, country)), trade: { ...trade, routes } }
  }
  if (command.type === 'routeAction') {
    const routes = trade.routes.flatMap((r): Route[] => {
      if (r.id !== command.route) return [r]
      switch (command.action) {
        case 'close':
          return []
        case 'stop':
          return [{ ...r, stopped: true }]
        case 'resume':
          return [{ ...r, stopped: false }]
        case 'addMerchant':
          return [{ ...r, merchants: r.merchants + merchantsPerLoad(r.kind) }]
        case 'removeMerchant':
          return [{ ...r, merchants: r.merchants - merchantsPerLoad(r.kind) }]
      }
    })
    return { ...state, trade: { ...trade, routes } }
  }
  const base = {
    id: `route-${trade.next}`,
    owner: country,
    merchants: 1,
    relationship: rules.trade.relationship.start,
    stopped: false,
    since: state.day,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
  }
  const route = opened(base, command)
  return {
    ...pay(state, country, openingCost(state, rules, country, route.kind)),
    trade: { ...trade, routes: [...trade.routes, route], next: trade.next + 1 },
  }
}

/** The route `command` opens, from what every new route has. */
function opened(
  base: Omit<Extract<Route, { kind: 'domestic' }>, 'kind' | 'province'>,
  command: Extract<TradeCommand, { type: 'openRoute' | 'openDomesticRoute' | 'openMiddleman' }>,
): Route {
  switch (command.type) {
    case 'openRoute': {
      const { partner, good, direction } = command
      return { ...base, kind: 'international', partner, good, direction }
    }
    case 'openDomesticRoute':
      return { ...base, kind: 'domestic', province: command.province }
    case 'openMiddleman': {
      const { seller, buyer, good } = command
      const merchants = merchantsPerLoad('middleman')
      return { ...base, merchants, kind: 'middleman', seller, buyer, good }
    }
  }
}

/** `country` pays `cost` gold for a route, on its routes gold line. */
function pay(state: GameState, country: string, cost: number): GameState {
  const here = state.countries[country]!
  const paid: CountryState = {
    ...here,
    stock: { ...here.stock, gold: here.stock.gold - cost },
    month: { ...here.month, gold: { ...here.month.gold, routes: here.month.gold.routes - cost } },
  }
  return { ...state, countries: { ...state.countries, [country]: paid } }
}
