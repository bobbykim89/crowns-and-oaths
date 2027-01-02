import { canBuildCargo, cargoShipCost } from './ai-cargo'
import { rivalOf } from './ai-rules'
import { importRoom, importsLast } from './ai-savings'
import { outsideEconomy } from './economy-state'
import { fixed, mul, mulWide, ratio, roundDiv, type Fixed } from './fixed'
import {
  cargoCut,
  newForecastMemo,
  newRoute,
  otherNeed,
  pathOf,
  routeForecast,
  type ForecastMemo,
  type RouteOffer,
  type Trading,
} from './forecast'
import { withLuxuries } from './first-day'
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
import { cargoNeed, cargoOf, cargoOnOrder, routeNeed } from './navy'
import { ownedBy } from './ownership'
import { pirateZones } from './pirates'
import { provinceOutput } from './province-output'
import { seaRouteZones } from './sea-paths'
import { importsRefused, merchantsOf, monthlyCapacity, openingCost, routeBlock } from './trade'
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
  /** Whether its imports last month cost all it may pay for them a month. */
  importsSpent?: boolean
  mineralWorth?: Fixed
  /** Whether it can build a cargo ship, and whether it still can once it has opened a route. */
  builds?: boolean
  buildsToo?: boolean
  /** Where pirates sail. */
  pirates?: ReadonlySet<string>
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

/** `country`'s `partners`, listed once a memo. */
export const partnersOf = (state: GameState, rules: GameRules, country: string, memo: RouteMemo) =>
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

/** Whether a route of `country`'s own sold some `good` abroad last month. */
export const sellsNow = (state: GameState, country: string, good: TradeGood): boolean =>
  state.trade.routes.some(
    (r) =>
      r.owner === country &&
      r.kind === 'international' &&
      r.good === good &&
      r.direction === 'sell' &&
      (r.lastMonth?.moved ?? 0) > 0,
  )

/**
 * What a unit more of `good` is worth to `country`: its value while it wants some itself, else a buyer's price.
 * Equipment it doesn't want counts only while it sells some: it may make far more than anyone buys.
 */
function outputWorth(
  state: GameState,
  rules: GameRules,
  country: string,
  good: 'goods' | 'equipment',
  memo: RouteMemo,
): Fixed {
  if (wantOf(state, rules, country, good) > 0) return rules.trade.values[good]
  if (good === 'equipment' && !sellsNow(state, country, good)) return 0
  return buyersPrice(state, rules, country, good, memo)
}

/**
 * The luxuries a day `country` could be selling, what it sells already included: no more than its merchants would
 * carry at a full relationship, but those busy abroad with something else, nor than the partners it can reach want.
 */
export function luxuryMarket(
  state: GameState,
  rules: GameRules,
  country: string,
  memo: RouteMemo = newRouteMemo(),
): Fixed {
  let merchants = merchantsOf(state, rules, country).total
  for (const r of state.trade.routes)
    if (
      r.owner === country &&
      r.kind !== 'domestic' &&
      !(r.kind === 'international' && r.good === 'luxuries' && r.direction === 'sell')
    )
      merchants -= r.merchants
  if (merchants <= 0) return 0
  const month = merchants * rules.trade.merchantGoldPerMonth
  const carried = roundDiv(ratio(month, rules.trade.values.luxuries), 30)
  let wanted = state.countries[country]!.luxuriesToday.sold
  for (const partner of partnersOf(state, rules, country, memo)) {
    if (wanted >= carried) return carried
    const wants = wantOf(state, rules, partner, 'luxuries', withLuxuries(state, rules, partner))
    if (wants <= 0 || importsRefused(state, country, partner, 'luxuries', 'sell')) continue
    if (routeBlock(state, rules, country, partner) === null) wanted += wants
  }
  return Math.min(carried, wanted)
}

/**
 * What the `made` luxuries a day `country`'s guilds make of minerals are worth: at their value as far as its people
 * would lack them if the guilds had none (`own` being what its provinces make without), then at a buyer's price as far
 * as it could sell them beside its own surplus (`luxuryMarket`). The rest is worth nothing.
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
  const room = luxuryMarket(state, rules, country, memo) - Math.max(0, own + worth - wanted)
  const sells = Math.min(made - lacked, Math.max(0, room))
  if (sells === 0) return home
  return home + mulWide(sells, buyersPrice(state, rules, country, 'luxuries', memo))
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
 * Whether `country` can build the ships a route needs. A new one: the gold it costs to open spent first, and only with
 * no other route still waiting for ships, which would come first.
 */
export function buildsShips(
  state: GameState,
  rules: GameRules,
  country: string,
  isNew: boolean,
  memo: RouteMemo,
): boolean {
  if (!isNew) return (memo.builds ??= canBuildCargo(state, rules, country))
  return (memo.buildsToo ??=
    cargoNeed(state, rules, country) <=
      cargoOf(state, rules, country) + cargoOnOrder(state, rules, country) &&
    canBuildCargo(state, rules, country, openingCost(state, rules, country, 'international')))
}

/** Whether pirates sail now on the way from `country` to `partner` by sea. */
export function piratesOnTheWay(
  state: GameState,
  rules: GameRules,
  country: string,
  partner: string,
  memo: RouteMemo,
): boolean {
  memo.pirates ??= pirateZones(state)
  const { pirates } = memo
  if (pirates.size === 0) return false
  return seaRouteZones(state, rules, country, partner)?.zones.some((z) => pirates.has(z)) ?? false
}

/**
 * What the ships `route` adds cost its owner a month: those it needs beyond what the owner has or is building and its
 * other routes leave spare, at a cargo ship's gold and its goods' value, over `shipMonths`.
 */
export function shipsMonthly(state: GameState, rules: GameRules, route: Trading): Fixed {
  const need = routeNeed(state, rules, route)
  if (need === 0) return 0
  const { owner } = route
  const cargo = cargoOf(state, rules, owner) + cargoOnOrder(state, rules, owner)
  const left = Math.max(0, cargo - otherNeed(state, rules, route))
  const ships = Math.max(0, need - left)
  const cost = cargoShipCost(rules, owner)
  const each = cost.gold + mulWide(cost.goods, rules.trade.values.goods)
  return Math.floor((ships * each) / rules.ai.economy.shipMonths)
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
  isNew: boolean,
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
  const sea = path === 'sea'
  // It orders no ships for a lane where pirates sail (`cargoMoves`): a new route there has only those it owns.
  const waits = isNew && sea && piratesOnTheWay(state, rules, country, partner, memo)
  const builds = sea && !waits && buildsShips(state, rules, country, isNew, memo)
  const capacity = sea && !builds ? mulWide(carried, cargoCut(state, rules, route)) : carried
  const weight = good === 'food' ? foodShortWeight : equipmentShortWeight
  const cost = ratio(
    dealPrice(state, rules, partner, country, good, partner),
    rules.trade.values[good],
  )
  const ships = builds ? shipsMonthly(state, rules, route) : 0
  return Math.max(0, mulWide(capacity, weight - cost) - ships)
}

/**
 * Gold a month a route for `offer` with `merchants` would bring `country` once grown, its tariff included. Selling:
 * its forecast; for a new route, nothing when its opening takes over `routePaybackMonths` to pay back. Buying
 * minerals: what they'd make less their price. Luxuries: what its people lack, at its own price and by what they
 * count for (`luxuryWorth`), less their price. Goods and coal: their worth at home less their price, while the
 * stock is below `importBelow` of the want. Nothing, for any of these, once its imports cost all trade may pay a month.
 * Food and equipment: only in a crisis. By sea, a country that can build
 * ships counts on those the route needs and pays for them (`shipsMonthly`), and a new route through waters where
 * pirates sail is worth nothing, or in a crisis what the ships it has would carry. The cheap checks come first.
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
  /** The route's forecast and what its ships cost a month: by sea with those it needs, if it can build them. */
  const shipped = () => {
    const sea = pathOf(state, rules, country, partner, memo.forecast) === 'sea'
    if (sea && isNew && piratesOnTheWay(state, rules, country, partner, memo)) return null
    const builds = sea && buildsShips(state, rules, country, isNew, memo)
    const fleet = builds ? 'needed' : 'own'
    const f = routeForecast(state, rules, country, offer, memo.forecast, merchants, fleet)
    if (f === null) return null
    const grown = { ...newRoute(state, rules, country, offer, merchants), relationship: fixed(100) }
    return { f, ships: builds ? shipsMonthly(state, rules, grown) : 0 }
  }
  if (direction === 'sell') {
    if (spare(state, rules, country, good, memo) <= 0) return 0
    if (importsRefused(state, country, partner, good, direction)) return 0
    if (wantOf(state, rules, partner, good) <= 0) return 0
    const found = shipped()
    if (found === null) return 0
    const { f, ships } = found
    const slow = f.paybackMonths === null || f.paybackMonths > rules.ai.economy.routePaybackMonths
    return isNew && slow ? 0 : Math.max(0, f.grown.gold + f.grown.tariff - ships)
  }
  if (good === 'food' || good === 'equipment')
    return crisisWorth(state, rules, country, offer, memo, merchants, isNew)
  memo.importsSpent ??= importsLast(state, country) >= importRoom(state, rules, country)
  if (memo.importsSpent) return 0
  if (good === 'luxuries') {
    const today = withLuxuries(state, rules, country)
    if (wantOf(state, rules, country, good, today, partner) <= 0) return 0
    if (spareOf(state, rules, partner, good, withLuxuries(state, rules, partner)) <= 0) return 0
    const found = shipped()
    if (found === null) return 0
    const { f, ships } = found
    return Math.max(0, f.ownWorth + f.grown.gold + f.grown.tariff - ships)
  }
  if (good === 'minerals') {
    if (wantOf(state, rules, country, good) <= 0) return 0
    if (mineralWorth(state, rules, country, memo) <= 0) return 0
  } else {
    const { want } = stockLevels(state, rules, country, good)
    if (here.stock[good] >= mulWide(want, rules.ai.economy.importBelow)) return 0
  }
  if (spareOf(state, rules, partner, good) <= 0) return 0
  const found = shipped()
  if (found === null) return 0
  const { f, ships } = found
  const worth =
    good === 'minerals'
      ? mulWide(f.grown.units, mineralWorth(state, rules, country, memo))
      : f.ownWorth
  return Math.max(0, worth + f.grown.gold + f.grown.tariff - ships)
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
