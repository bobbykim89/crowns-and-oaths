import { rivalOf } from './ai-rules'
import { outsideEconomy } from './economy-state'
import { mul, mulWide, ratio, type Fixed } from './fixed'
import {
  cargoCut,
  newForecastMemo,
  newRoute,
  pathOf,
  routeForecast,
  type ForecastMemo,
  type RouteOffer,
} from './forecast'
import type { GameRules, GameState } from './game'
import { dealPrice } from './deals'
import {
  equipmentInSurplus,
  shortOfEquipment,
  shortOfFood,
  spareOf,
  stockLevels,
  wantOf,
} from './market'
import { ownedBy } from './ownership'
import { provinceOutput } from './province-output'
import { importsRefused, monthlyCapacity, routeBlock } from './trade'
import type { TradeCommand } from './trade-commands'
import { TRADE_GOODS, type TradeGood } from './trade-rules'

// What a trade route is worth to an AI, in gold a month, by the same forecast the player sees. It doesn't import
// `ai-economy.ts`, which values merchant buildings by it.

export type OpenCommand = Extract<TradeCommand, { type: 'openRoute' | 'openDomesticRoute' }>

/** What one country's weighing of routes works out once. */
export interface RouteMemo {
  forecast: ForecastMemo
  partners?: readonly string[]
  foodShort?: boolean
  equipmentShort?: boolean
  mineralWorth?: Fixed
  /** What the country can spare of each good. */
  spare: Map<TradeGood, Fixed>
}
export const newRouteMemo = (): RouteMemo => ({ forecast: newForecastMemo(), spare: new Map() })

/** The partners `country` would trade with: every other country with land that isn't its rival. */
export function partners(state: GameState, rules: GameRules, country: string): string[] {
  return rules.countries.filter(
    (c) =>
      c !== country &&
      state.countries[c] !== undefined &&
      !rivalOf(state, rules, country, c) &&
      ownedBy(state, rules, c).length > 0,
  )
}

const partnersOf = (state: GameState, rules: GameRules, country: string, memo: RouteMemo) =>
  (memo.partners ??= partners(state, rules, country))

/** The best price of `good` among the partners `country` can sell to that want some; 0 with none. */
function buyersPrice(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  memo: RouteMemo,
): Fixed {
  let best = 0
  for (const partner of partnersOf(state, rules, country, memo)) {
    const price = dealPrice(state, rules, country, partner, good, partner)
    if (price <= best || wantOf(state, rules, partner, good) <= 0) continue
    if (importsRefused(state, country, partner, good, 'sell')) continue
    if (routeBlock(state, rules, country, partner) === null) best = price
  }
  return best
}

/** What a unit more of `good` is worth to `country`: its value while it wants some itself, else a buyer's price. */
const outputWorth = (
  state: GameState,
  rules: GameRules,
  country: string,
  good: 'goods' | 'equipment',
  memo: RouteMemo,
): Fixed =>
  wantOf(state, rules, country, good) > 0
    ? rules.trade.values[good]
    : buyersPrice(state, rules, country, good, memo)

/**
 * What the `made` luxuries a day `country`'s guilds make of minerals are worth: at their value as far as its people
 * would lack them if the guilds had none (`own` being what its provinces make without), the rest at a buyer's price.
 */
function guildLuxuriesWorth(
  state: GameState,
  rules: GameRules,
  country: string,
  made: Fixed,
  own: Fixed,
  memo: RouteMemo,
): Fixed {
  const { sold, worth, wanted } = state.countries[country]!.luxuriesToday
  const got = own - sold + worth
  const lacked = Math.min(made, Math.max(0, wanted - got))
  const home = mulWide(lacked, rules.trade.values.luxuries)
  if (lacked === made) return home
  return home + mulWide(made - lacked, buyersPrice(state, rules, country, 'luxuries', memo))
}

/** What `country`'s provinces mine a day, and what its workshops and guilds use and make at full work. */
function oreUse(state: GameState, rules: GameRules, country: string) {
  let mined = 0
  /** The luxuries its provinces make without minerals. */
  let luxuries = 0
  const workshop = { minerals: 0, goods: 0, equipment: 0 }
  const guild = { minerals: 0, luxuries: 0 }
  for (const p of ownedBy(state, rules, country)) {
    if (outsideEconomy(state.provinces[p.key]!)) continue
    const out = provinceOutput(state, rules, p.key)
    mined += out.minerals
    luxuries += out.luxuries
    workshop.minerals += out.workshop.minerals
    workshop.goods += out.workshop.goods
    workshop.equipment += out.workshop.equipment
    guild.minerals += out.guild.minerals
    guild.luxuries += out.guild.luxuries
  }
  return { mined, luxuries, workshop, guild }
}

/** Whether `country`'s workshops would use more minerals than it mines, so what it buys goes to them. */
export function workshopsNeedOre(state: GameState, rules: GameRules, country: string): boolean {
  const { mined, workshop } = oreUse(state, rules, country)
  return mined < workshop.minerals
}

/**
 * The gold a unit of bought minerals would make `country`: by its workshops' recipe while its mines give them less
 * than they use, else by its guilds'; 0 with neither.
 */
export function mineralWorth(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo = newRouteMemo(),
): Fixed {
  if (memo.mineralWorth !== undefined) return memo.mineralWorth
  const { mined, luxuries, workshop, guild } = oreUse(state, rules, country)
  const made = (units: Fixed, good: 'goods' | 'equipment') =>
    units <= 0 ? 0 : mulWide(units, outputWorth(state, rules, country, good, memo))
  if (mined < workshop.minerals)
    memo.mineralWorth = ratio(
      made(workshop.goods, 'goods') + made(workshop.equipment, 'equipment'),
      workshop.minerals,
    )
  else
    memo.mineralWorth =
      guild.minerals > 0
        ? ratio(
            guildLuxuriesWorth(state, rules, country, guild.luxuries, luxuries, memo),
            guild.minerals,
          )
        : 0
  return memo.mineralWorth
}

/** `country`'s spare of `good`, worked out once a memo. */
function spare(
  state: GameState,
  rules: GameRules,
  country: string,
  good: TradeGood,
  memo: RouteMemo,
): Fixed {
  let units = memo.spare.get(good)
  if (units === undefined) {
    units = spareOf(state, rules, country, good)
    memo.spare.set(good, units)
  }
  return units
}

/**
 * Food or equipment bought in a crisis: the good's shortage weight × what a new route carries, less what that
 * costs at the partner's price. Nothing while `country` isn't short, or the partner has none to spare.
 */
function crisisWorth(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: RouteOffer,
  memo: RouteMemo,
  merchants: number,
): Fixed {
  const { partner, good } = offer
  const { foodShortWeight, equipmentShortWeight } = rules.ai.economy
  if (good === 'food') {
    memo.foodShort ??= shortOfFood(state, rules, country)
    if (!memo.foodShort || spareOf(state, rules, partner, good) <= 0) return 0
  } else {
    memo.equipmentShort ??= shortOfEquipment(state, rules, country)
    if (!memo.equipmentShort || !equipmentInSurplus(state, rules, partner)) return 0
  }
  const path = pathOf(state, rules, country, partner, memo.forecast)
  if (path === null) return 0
  const route = newRoute(state, rules, country, offer, merchants)
  const carried = monthlyCapacity(state, rules, route)
  const capacity = path === 'sea' ? mulWide(carried, cargoCut(state, rules, route)) : carried
  const weight = good === 'food' ? foodShortWeight : equipmentShortWeight
  const cost = ratio(
    dealPrice(state, rules, partner, country, good, partner),
    rules.trade.values[good],
  )
  return Math.max(0, mulWide(capacity, weight - cost))
}

/**
 * Gold a month a route for `offer` with `merchants` would bring `country` once grown, its tariff included. Selling:
 * its forecast; for a new route, nothing when its opening takes over `routePaybackMonths` to pay back. Buying
 * minerals: what they'd make less their price. Goods and coal: their worth at home less their price, while the
 * stock is below `importBelow` of the want. Food and equipment: only in a crisis. The cheap checks come first.
 */
export function offerWorth(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: RouteOffer,
  memo: RouteMemo = newRouteMemo(),
  merchants = 1,
  isNew = true,
): Fixed {
  const { partner, good, direction } = offer
  const here = state.countries[country]
  if (!here || !state.countries[partner]) return 0
  if (direction === 'sell') {
    if (spare(state, rules, country, good, memo) <= 0) return 0
    if (importsRefused(state, country, partner, good, direction)) return 0
    if (wantOf(state, rules, partner, good) <= 0) return 0
    const f = routeForecast(state, rules, country, offer, memo.forecast, merchants)
    if (f === null) return 0
    const slow = f.paybackMonths === null || f.paybackMonths > rules.ai.economy.routePaybackMonths
    return isNew && slow ? 0 : f.grown.gold + f.grown.tariff
  }
  if (good === 'food' || good === 'equipment')
    return crisisWorth(state, rules, country, offer, memo, merchants)
  if (good === 'luxuries') return 0
  if (good === 'minerals') {
    if (wantOf(state, rules, country, good) <= 0) return 0
    if (mineralWorth(state, rules, country, memo) <= 0) return 0
  } else {
    const { want } = stockLevels(state, rules, country, good)
    if (here.stock[good] >= mulWide(want, rules.ai.economy.importBelow)) return 0
  }
  if (spareOf(state, rules, partner, good) <= 0) return 0
  const f = routeForecast(state, rules, country, offer, memo.forecast, merchants)
  if (f === null) return 0
  const worth =
    good === 'minerals'
      ? mulWide(f.grown.units, mineralWorth(state, rules, country, memo))
      : f.ownWorth
  return Math.max(0, worth + f.grown.gold + f.grown.tariff)
}

/**
 * Gold a month `command`'s new route would bring `country`. Abroad: `offerWorth`. Domestic: its province's tax ×
 * the domestic bonus, 30 days; nothing while the province is occupied or in revolt, when it pays no tax.
 */
export function routeValue(
  state: GameState,
  rules: GameRules,
  country: string,
  command: OpenCommand,
  memo: RouteMemo = newRouteMemo(),
): Fixed {
  if (command.type === 'openDomesticRoute') {
    if (outsideEconomy(state.provinces[command.province]!)) return 0
    return 30 * mul(provinceOutput(state, rules, command.province).tax, rules.trade.domestic.tax)
  }
  return offerWorth(state, rules, country, command, memo)
}

/**
 * Every route abroad `country` might open, by partner, then good, selling before buying. None buying equipment,
 * which has its own crisis (`equipmentRouteMove`).
 */
export function offersAbroad(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo = newRouteMemo(),
): Extract<OpenCommand, { type: 'openRoute' }>[] {
  return partnersOf(state, rules, country, memo).flatMap((partner) =>
    TRADE_GOODS.flatMap((good) =>
      (['sell', 'buy'] as const)
        .filter((direction) => direction === 'sell' || good !== 'equipment')
        .map((direction) => ({ type: 'openRoute' as const, partner, good, direction })),
    ),
  )
}

/**
 * What the `n` best routes abroad `country` doesn't have yet would bring it a month, best first, whether or not a
 * merchant is free to open them. Fewer when fewer are worth anything.
 */
export function bestRouteValues(
  state: GameState,
  rules: GameRules,
  country: string,
  n: number,
): readonly Fixed[] {
  const memo = newRouteMemo()
  const mine = state.trade.routes.filter((r) => r.owner === country)
  return offersAbroad(state, rules, country, memo)
    .filter(
      (o) =>
        !mine.some(
          (r) =>
            r.kind === 'international' &&
            r.partner === o.partner &&
            r.good === o.good &&
            r.direction === o.direction,
        ),
    )
    .map((o) => ({ partner: o.partner, worth: offerWorth(state, rules, country, o, memo) }))
    .filter(
      ({ partner, worth }) => worth > 0 && routeBlock(state, rules, country, partner) === null,
    )
    .map(({ worth }) => worth)
    .sort((a, b) => b - a)
    .slice(0, n)
}
