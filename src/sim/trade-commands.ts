import type { Refusal } from './commands'
import type { CountryState } from './economy-state'
import type { GameRules, GameState } from './game'
import {
  editCost,
  EMPTY_MONTH,
  importsRefused,
  merchantsOf,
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
  /** Changes an international route's good or direction, keeping its merchants and relationship. */
  | { type: 'editRoute'; route: string; good: TradeGood; direction: 'buy' | 'sell' }
  /** Lets others' routes sell the player `good`, or not. */
  | { type: 'acceptImports'; good: TradeGood; accept: boolean }
  | {
      type: 'routeAction'
      route: string
      action: 'stop' | 'resume' | 'close' | 'addMerchant' | 'removeMerchant'
    }

export const TRADE_COMMANDS: readonly TradeCommand['type'][] = [
  'openRoute',
  'openDomesticRoute',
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
  if (block === 'embargo') return refuse('ui.trade.embargo')
  if (block === 'refuses') {
    return refuse('ui.trade.refuses', { country: partner, value: `${rules.trade.acceptBelow}` })
  }
  return refuse('ui.trade.noPath', { country: partner })
}

const hasFreeMerchant = (state: GameState, rules: GameRules, country: string) => {
  const { total, working } = merchantsOf(state, rules, country)
  return working < total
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
    if (!hasFreeMerchant(state, rules, country)) return refuse('ui.trade.noMerchant')
    const block = routeBlock(state, rules, country, command.partner)
    if (block !== null) return blockRefusal(rules, block, command.partner)
    if (here.stock.gold < openingCost(state, rules, country, 'international')) {
      return refuse('ui.trade.needGold')
    }
    return null
  }
  if (command.type === 'openDomesticRoute') {
    if (state.provinces[command.province]?.owner !== country) return refuse('ui.build.notYours')
    if (mine.some((r) => r.kind === 'domestic' && r.province === command.province)) {
      return refuse('ui.trade.alreadyOpen')
    }
    if (!hasFreeMerchant(state, rules, country)) return refuse('ui.trade.noMerchant')
    if (here.stock.gold < openingCost(state, rules, country, 'domestic')) {
      return refuse('ui.trade.needGold')
    }
    return null
  }
  const route = mine.find((r) => r.id === command.route)
  if (!route) return refuse('ui.trade.noRoute')
  if (command.type === 'editRoute') {
    if (route.kind === 'domestic') return refuse('ui.trade.editDomestic')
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
      return hasFreeMerchant(state, rules, country) ? null : refuse('ui.trade.noMerchant')
    case 'removeMerchant':
      return route.merchants > 1 ? null : refuse('ui.trade.lastMerchant')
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
          return [{ ...r, merchants: r.merchants + 1 }]
        case 'removeMerchant':
          return [{ ...r, merchants: r.merchants - 1 }]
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
  const route: Route =
    command.type === 'openRoute'
      ? {
          ...base,
          kind: 'international',
          partner: command.partner,
          good: command.good,
          direction: command.direction,
        }
      : { ...base, kind: 'domestic', province: command.province }
  return {
    ...pay(state, country, openingCost(state, rules, country, route.kind)),
    trade: { ...trade, routes: [...trade.routes, route], next: trade.next + 1 },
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
