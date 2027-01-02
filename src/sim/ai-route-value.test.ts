import { expect, test } from 'vitest'
import {
  bestRouteValues,
  mineralWorth,
  offerWorth,
  routeValue,
  sellsNow,
  shipsMonthly,
} from './ai-route-value'
import { fixed, mul, mulWide, percent, ratio } from './fixed'
import { newRoute, routeForecast, type RouteOffer } from './forecast'
import { newGame, type GameRules, type GameState } from './game'
import { priceOf, stockLevels } from './market'
import { ownedBy } from './ownership'
import { addPirateFleet } from './pirates'
import { seaRouteZones } from './sea-paths'
import { provinceOutput } from './province-output'
import {
  setStock,
  withBuildings,
  withEast,
  withHarbour,
  withLuxuriesToday,
  withMarket,
  withProvince,
  withWorkingBuildings,
} from './test-rules'
import type { TradeGood } from './trade-rules'

/** `withEast` with north no rival of south's, 30 gold a merchant, and a guild that only gives merchants. */
const open = (
  edit: (r: Parameters<Parameters<typeof withEast>[0] & object>[0]) => void = () => {},
) =>
  withEast((r) => {
    r.ai = {
      ...r.ai,
      profiles: r.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, rivals: [] } : p)),
    }
    r.trade.merchantGoldPerMonth = fixed(30)
    r.buildings = r.buildings.map((b) =>
      b.id === 'merchant_guild'
        ? { ...b, effects: { ...b.effects, tariffBonus: 0, growthBonus: 0 } }
        : b,
    )
    edit(r)
  })
const rules = open()
const ALL = ['food', 'goods', 'minerals', 'equipment', 'luxuries', 'coal'] as const

/**
 * South with a merchant guild and north and east (in d) to trade with: rich, with no armies, no use for any good
 * and stocks of none, the player taking every import.
 */
function world(r: GameRules = rules, buildings: string[] = []): GameState {
  let s = withProvince(newGame(r, 1, 'north', { ai: true }), 'd', { owner: 'east' })
  s = withWorkingBuildings(s, r, 'c', ['royal_palace', 'merchant_guild', ...buildings])
  s = { ...s, military: { ...s.military, armies: {} } }
  const imports = Object.fromEntries(ALL.map((g) => [g, true])) as GameState['trade']['imports']
  s = { ...s, trade: { ...s.trade, imports } }
  for (const id of ['north', 'south', 'east']) {
    s = withMarket(setStock(s, id, 'gold', fixed(1_000_000)), r, id)
    for (const good of ['food', 'goods', 'minerals', 'equipment', 'coal'] as const)
      s = setStock(s, id, good, 0)
  }
  return s
}

const offer = (direction: 'buy' | 'sell', good: TradeGood, partner = 'east') =>
  ({ type: 'openRoute', partner, good, direction }) as const
const value = (s: GameState, command: Parameters<typeof routeValue>[3], r: GameRules = rules) =>
  routeValue(s, r, 'south', command)
const forecast = (s: GameState, o: RouteOffer, r: GameRules = rules) =>
  routeForecast(s, r, 'south', o)!

test('selling is worth its grown forecast, so the scarcest partner wins', () => {
  let s = setStock(world(), 'south', 'equipment', fixed(100_000))
  s = withMarket(s, rules, 'north', { equipment: [0, 100] }, { equipment: 1.2 })
  s = withMarket(s, rules, 'east', { equipment: [0, 100] }, { equipment: 1.9 })
  const north = offer('sell', 'equipment', 'north')
  const east = offer('sell', 'equipment', 'east')
  const { grown } = forecast(s, east)
  expect(grown.gold).toBeGreaterThan(0)
  expect(value(s, east)).toBe(grown.gold + grown.tariff)
  expect(value(s, east)).toBeGreaterThan(value(s, north))
  expect(value(s, north)).toBeGreaterThan(0)
})

test('nobody is offered what they have enough of', () => {
  // East is rich in minerals and mines more than it uses; north has none and uses some.
  let s = setStock(setStock(world(), 'south', 'minerals', fixed(100_000)), 'east', 'minerals', 5e9)
  s = withMarket(s, rules, 'east', { minerals: [50, 10] }, { minerals: 0.5 })
  s = withMarket(s, rules, 'north', { minerals: [0, 10] })
  expect(value(s, offer('sell', 'minerals', 'east'))).toBe(0)
  expect(value(s, offer('sell', 'minerals', 'north'))).toBeGreaterThan(0)
})

test('a good is sold only from what can be spared, and never to a player who refuses it', () => {
  let s = withMarket(world(), rules, 'north', { equipment: [0, 100] })
  const { spare } = stockLevels(s, rules, 'south', 'equipment')
  const sell = offer('sell', 'equipment', 'north')
  expect(value(setStock(s, 'south', 'equipment', spare), sell)).toBe(0)
  s = setStock(s, 'south', 'equipment', spare + fixed(10_000))
  expect(value(s, sell)).toBeGreaterThan(0)
  const refusing = {
    ...s,
    trade: { ...s.trade, imports: { ...s.trade.imports, equipment: false } },
  }
  expect(value(refusing, sell)).toBe(0)
})

test('a route that takes over 60 months to pay back is worth nothing', () => {
  const at = (minGold: number) => {
    const r = open((x) => {
      x.trade.open = { ...x.trade.open, minGold: fixed(minGold) }
    })
    let s = setStock(world(r), 'south', 'equipment', fixed(1_000_000))
    s = withMarket(s, r, 'east', { equipment: [0, 1000] })
    const o = offer('sell', 'equipment')
    return { months: forecast(s, o, r).paybackMonths!, worth: value(s, o, r) }
  }
  // 33 gold a month once grown.
  const quick = at(800)
  expect(quick.months).toBeLessThanOrEqual(60)
  expect(quick.worth).toBeGreaterThan(0)
  const slow = at(2000)
  expect(slow.months).toBeGreaterThan(60)
  expect(slow.worth).toBe(0)
})

/** `world` with a workshop in south's capital, no home use for its goods or equipment, and minerals in east. */
function smithy(): GameState {
  let s = world(rules, ['workshop'])
  for (const good of ['goods', 'equipment'] as const)
    for (const id of ['north', 'south', 'east']) s = setStock(s, id, good, fixed(1_000_000))
  s = withMarket(s, rules, 'south', { minerals: [0, 5] })
  return setStock(s, 'east', 'minerals', fixed(1_000_000))
}

/** `s` with a route of south's selling `good` to north, which moved `moved` last month. */
function selling(s: GameState, good: TradeGood, moved = 1): GameState {
  const o = offer('sell', good, 'north')
  const lastMonth = { moved: fixed(moved), gold: 0, tariff: 0 }
  const route = { ...newRoute(s, rules, 'south', o, 1), id: 'sale', lastMonth }
  return { ...s, trade: { ...s.trade, routes: [...s.trade.routes, route] } }
}

test('minerals are worth buying for a workshop with a buyer for its equipment, not without', () => {
  const buy = offer('buy', 'minerals')
  const none = selling(smithy(), 'equipment')
  expect(mineralWorth(none, rules, 'south')).toBe(0)
  expect(value(none, buy)).toBe(0)
  // North wants equipment, at 1.5 times its value: 5 minerals make 5 equipment.
  const wanting = withMarket(
    setStock(none, 'north', 'equipment', 0),
    rules,
    'north',
    {},
    { equipment: 1.5 },
  )
  const worth = mul(rules.trade.values.equipment, fixed(1.5))
  expect(mineralWorth(wanting, rules, 'south')).toBe(worth)
  const { grown } = forecast(wanting, buy)
  expect(grown.units).toBeGreaterThan(0)
  expect(value(wanting, buy)).toBe(mulWide(grown.units, worth) + grown.gold + grown.tariff)
  // Sold by no route of south's last month, its equipment counts for nothing, though north would buy it.
  for (const unsold of [smithy(), selling(smithy(), 'equipment', 0), selling(smithy(), 'goods')]) {
    const buyer = withMarket(
      setStock(unsold, 'north', 'equipment', 0),
      rules,
      'north',
      {},
      { equipment: 1.5 },
    )
    expect(sellsNow(buyer, 'south', 'equipment')).toBe(false)
    expect(mineralWorth(buyer, rules, 'south')).toBe(0)
  }
  expect(sellsNow(none, 'south', 'equipment')).toBe(true)
  // Wanted at home, it counts at its value.
  const armed = setStock(smithy(), 'south', 'equipment', 0)
  expect(mineralWorth(armed, rules, 'south')).toBe(rules.trade.values.equipment)
})

test('a buyer that is a rival, blocked or refusing imports gives equipment no worth', () => {
  const wanting = setStock(selling(smithy(), 'equipment'), 'north', 'equipment', 0)
  expect(mineralWorth(wanting, rules, 'south')).toBeGreaterThan(0)
  const rivals = withEast()
  expect(mineralWorth(wanting, rivals, 'south')).toBe(0)
  const refusing = {
    ...wanting,
    trade: { ...wanting.trade, imports: { ...wanting.trade.imports, equipment: false } },
  }
  expect(mineralWorth(refusing, rules, 'south')).toBe(0)
})

test('a guild on bought ore is worth it at the base price, by its tariff', () => {
  let s = setStock(world(rules, ['artisan_guild']), 'east', 'minerals', fixed(1_000_000))
  s = withMarket(s, rules, 'south', { minerals: [0, 5] })
  const buy = offer('buy', 'minerals')
  // Its people lack luxuries: 5 minerals make 5, each worth what a mineral costs.
  const today = { made: 0, wanted: fixed(50), sold: 0, bought: 0, worth: 0, kinds: {} }
  s = {
    ...s,
    countries: { ...s.countries, south: { ...s.countries.south!, luxuriesToday: today } },
  }
  expect(mineralWorth(s, rules, 'south')).toBe(rules.trade.values.luxuries)
  const { grown } = forecast(s, buy)
  expect(grown.tariff).toBeGreaterThan(0)
  expect(value(s, buy)).toBe(grown.tariff)
  // A tariff's share dearer still pays, more doesn't.
  const dear = (factor: number) => withMarket(s, rules, 'east', {}, { minerals: factor })
  expect(value(dear(1.05), buy)).toBeGreaterThan(0)
  expect(value(dear(1.15), buy)).toBe(0)
})

test("a guild's luxuries count at home only up to what its people lack, the rest at the best buyer's price", () => {
  const value = rules.trade.values.luxuries
  let s = setStock(world(rules, ['artisan_guild']), 'east', 'minerals', fixed(1_000_000))
  s = withMarket(s, rules, 'south', { minerals: [0, 5] })
  // What its provinces make without ore; 5 minerals make 5 more.
  const own = ownedBy(s, rules, 'south').reduce(
    (sum, p) => sum + provinceOutput(s, rules, p.key).luxuries,
    0,
  )
  const people = (g: GameState, id: string, made: number, wanted: number) => ({
    ...g,
    countries: {
      ...g.countries,
      [id]: {
        ...g.countries[id]!,
        luxuriesToday: { made, wanted, sold: 0, bought: 0, worth: 0, kinds: {} },
      },
    },
  })
  for (const id of ['north', 'east']) s = people(s, id, 0, 0)
  // One of the five is wanted, and nobody buys the other four.
  const one = people(s, 'south', own, own + fixed(1))
  expect(mineralWorth(one, rules, 'south')).toBe(value / 5)
  // North lacks luxuries, and pays 1.5 times their value.
  const buyer = withMarket(
    people(one, 'north', 0, fixed(50)),
    rules,
    'north',
    {},
    { luxuries: 1.5 },
  )
  expect(mineralWorth(buyer, rules, 'south')).toBe((value + 4 * 1.5 * value) / 5)
  // No more than North wants, nor than its own surplus made without ore leaves of that.
  const wants = (units: number) =>
    withMarket(people(one, 'north', 0, units), rules, 'north', {}, { luxuries: 1.5 })
  expect(mineralWorth(wants(fixed(2)), rules, 'south')).toBe((value + 2 * 1.5 * value) / 5)
  const over = people(wants(fixed(2)), 'south', own, own - fixed(1))
  expect(mineralWorth(over, rules, 'south')).toBe((1 * 1.5 * value) / 5)
  // Nor does a country with no merchant sell any.
  const alone = withWorkingBuildings(buyer, rules, 'c', ['royal_palace', 'artisan_guild'])
  expect(mineralWorth(alone, rules, 'south')).toBe(value / 5)
  // Ore already at work meets the whole want: without it they'd lack all five, so it is still worth buying.
  const met = people(s, 'south', own + fixed(5), own + fixed(5))
  expect(mineralWorth(met, rules, 'south')).toBe(value)
})

test("minerals beyond what the mines give the workshops are the guilds' to use", () => {
  // The mines give the workshop its 5 and more: a bought unit reaches the guild.
  const mining = open((r) => {
    const c = r.provinces.find((p) => p.key === 'c')!
    c.features = [...c.features, 'minerals']
  })
  let s = world(mining, ['workshop', 'artisan_guild', 'mine', 'mine'])
  s = withMarket(s, mining, 'south', { minerals: [10, 10] })
  const today = { made: 0, wanted: fixed(50), sold: 0, bought: 0, worth: 0, kinds: {} }
  s = {
    ...s,
    countries: { ...s.countries, south: { ...s.countries.south!, luxuriesToday: today } },
  }
  expect(mineralWorth(s, mining, 'south')).toBe(rules.trade.values.luxuries)
})

test('goods are worth buying only below a third of the want', () => {
  let s = setStock(world(), 'east', 'goods', fixed(1_000_000))
  s = withMarket(s, rules, 'south', { goods: [0, 10] }, { goods: 1.8 })
  s = withMarket(s, rules, 'east', {}, { goods: 0.5 })
  const { want } = stockLevels(s, rules, 'south', 'goods')
  const buy = offer('buy', 'goods')
  const low = setStock(s, 'south', 'goods', mul(want, percent(32)))
  const { grown, ownWorth } = forecast(low, buy)
  expect(ownWorth).toBe(mulWide(grown.units, priceOf(low, rules, 'south', 'goods')))
  expect(value(low, buy)).toBe(ownWorth + grown.gold + grown.tariff)
  expect(value(low, buy)).toBeGreaterThan(0)
  expect(value(setStock(s, 'south', 'goods', mul(want, percent(34))), buy)).toBe(0)
})

test('food in a crisis is worth its weight, less what it costs at the price there', () => {
  const at = (factor: number) => {
    const s = setStock(world(), 'east', 'food', 1e12)
    return value(withMarket(s, rules, 'east', {}, { food: factor }), offer('buy', 'food'))
  }
  // A new route at 20 of 100 carries 6 gold's worth; food counts 3 times while short.
  const capacity = mul(fixed(30), ratio(rules.trade.relationship.start, fixed(100)))
  expect(at(1)).toBe(2 * capacity)
  expect(at(0.5)).toBe(mul(capacity, fixed(2.5)))
})

test('the best routes abroad come best first, with or without a merchant free', () => {
  let s = setStock(world(), 'south', 'equipment', fixed(100_000))
  s = withMarket(s, rules, 'north', { equipment: [0, 100] }, { equipment: 1.2 })
  s = withMarket(s, rules, 'east', { equipment: [0, 100] }, { equipment: 1.9 })
  const values = [offer('sell', 'equipment', 'east'), offer('sell', 'equipment', 'north')].map(
    (o) => value(s, o),
  )
  expect(bestRouteValues(s, rules, 'south', 3)).toEqual(values)
  expect(bestRouteValues(s, rules, 'south', 1)).toEqual(values.slice(0, 1))
  const without = withBuildings(s, 'c', ['royal_palace'])
  expect(bestRouteValues(without, rules, 'south', 3)).toEqual(values)
})

/** North, an AI with a shipyard at e and `caravels`, reaching hungry east by sea with food to spare. */
function overseas(
  caravels: number,
  buildings = ['trading_port', 'shipyard'],
  gold = 1000,
  change: (s: GameState, r: GameRules) => GameState = (x) => x,
) {
  const r = withHarbour((x) => {
    x.start.buildings.e = buildings
    // Hungry enough for all a merchant carries.
    x.start.population.f = 1_000_000
  })
  let s = newGame(r, 1, 'south', { ai: true })
  s = setStock(setStock(s, 'north', 'food', fixed(1_000_000)), 'east', 'food', 0)
  s = setStock(setStock(s, 'north', 'gold', fixed(gold)), 'north', 'goods', fixed(1000))
  s = setStock(s, 'east', 'gold', fixed(1_000_000))
  s = {
    ...s,
    navy: { ...s.navy, merchant: { north: { caravel: caravels, carrack: 0, galleon: 0 } } },
  }
  s = change(s, r)
  const o = offer('sell', 'food')
  const { grown } = routeForecast(s, r, 'north', o, undefined, 1, 'needed')!
  const full = { ...newRoute(s, r, 'north', o), relationship: fixed(100) }
  return {
    whole: grown.gold + grown.tariff,
    worth: routeValue(s, r, 'north', o),
    ships: shipsMonthly(s, r, full),
    // A caravel: 20 gold and 10 goods, over 24 months.
    ship: (fixed(20) + 10 * r.trade.values.goods) / 24,
  }
}

test('with a shipyard and no ships, a sea route is worth its trade less the ships', () => {
  // 15 gold a merchant, 5 a ship: three.
  const { whole, worth, ships, ship } = overseas(0)
  expect(whole).toBeGreaterThan(0)
  expect(ships).toBe(Math.floor(3 * ship))
  expect(worth).toBe(whole - ships)
})

test('ships it already has to spare cost nothing', () => {
  const some = overseas(2)
  expect(some.ships).toBe(Math.floor(some.ship))
  expect(some.worth).toBe(some.whole - some.ships)
  const all = overseas(3)
  expect(all.ships).toBe(0)
  expect(all.worth).toBe(all.whole)
})

test('with no shipyard and no ships, or no gold to build one, a sea route is worth nothing', () => {
  expect(overseas(0, ['trading_port']).worth).toBe(0)
  expect(overseas(0, undefined, 25).worth).toBe(0)
  // With no shipyard it judges by the ships it has.
  const { whole, worth } = overseas(1, ['trading_port'])
  expect(worth).toBeGreaterThan(0)
  expect(worth).toBeLessThan(whole)
})

test('while its routes wait for ships, another sea route counts only on the ships it has', () => {
  // A full route to the player already, needing three.
  const busy = (s: GameState, r: GameRules): GameState => {
    const o = { partner: 'east', good: 'goods', direction: 'sell' } as const
    const route = { ...newRoute(s, r, 'north', o), relationship: fixed(100) }
    return { ...s, trade: { ...s.trade, routes: [route] } }
  }
  expect(overseas(0, undefined, undefined, busy).worth).toBe(0)
  const some = overseas(2, undefined, undefined, busy)
  expect(some.worth).toBeGreaterThan(0)
  expect(some.worth).toBeLessThan(some.whole - some.ships)
  // With the ships that route needs, it can build this one's.
  const met = overseas(3, undefined, undefined, busy)
  expect(met.ships).toBe(Math.floor(3 * met.ship))
  expect(met.worth).toBe(met.whole - met.ships)
})

test('a new sea route through waters where pirates sail is worth nothing', () => {
  const pirates = (s: GameState, r: GameRules) =>
    addPirateFleet(s, r, seaRouteZones(s, r, 'north', 'east')!.zones[0]!, 2)
  expect(overseas(3, undefined, undefined, pirates).worth).toBe(0)
})

test('food bought in a crisis through waters where pirates sail counts only on the ships it has', () => {
  // North with no food left, east with plenty across the sea.
  const crisis = (caravels: number, pirates: boolean) => {
    const r = withHarbour((x) => {
      x.start.buildings.e = ['trading_port', 'shipyard']
    })
    let s = newGame(r, 1, 'south', { ai: true })
    s = setStock(setStock(s, 'north', 'food', 0), 'east', 'food', fixed(1_000_000))
    s = setStock(setStock(s, 'north', 'gold', fixed(1000)), 'north', 'goods', fixed(1000))
    const merchant = { north: { caravel: caravels, carrack: 0, galleon: 0 } }
    s = { ...s, navy: { ...s.navy, merchant } }
    if (pirates) s = addPirateFleet(s, r, seaRouteZones(s, r, 'north', 'east')!.zones[0]!, 2)
    return routeValue(s, r, 'north', offer('buy', 'food'))
  }
  expect(crisis(0, false)).toBeGreaterThan(0)
  // It orders no ships while pirates sail there, so with none of its own nothing would move.
  expect(crisis(0, true)).toBe(0)
  expect(crisis(3, true)).toBe(crisis(3, false))
  expect(crisis(3, true)).toBeGreaterThan(0)
})

const buying = offer('buy', 'luxuries')
const buyingWorth = (s: GameState) => value(s, buying)

/** South lacking `lacks` luxuries a day beside an east that makes `made`, some of its own `kinds`. */
function luxuryMarket(lacks: number, made: number, kinds = {}, east = 0.8, south = 1.2) {
  let s = withLuxuriesToday(world(), 'south', { made: 5, wanted: 5 + lacks })
  s = withLuxuriesToday(s, 'east', { made, kinds })
  s = withMarket(s, rules, 'east', {}, { luxuries: east })
  return withMarket(s, rules, 'south', {}, { luxuries: south })
}

test('buying luxuries is worth what its people lack, at its own price, less what they cost', () => {
  const s = luxuryMarket(4, 100)
  const { grown } = forecast(s, buying)
  // 4 a day, 30 days: 120 a month, at 1.2 of their value for 0.8 of it, and a tariff on that.
  expect(grown.units).toBe(fixed(120))
  const own = mulWide(fixed(120), priceOf(s, rules, 'south', 'luxuries'))
  expect(buyingWorth(s)).toBe(own + grown.gold + grown.tariff)
  expect(buyingWorth(s)).toBeGreaterThan(0)
})

test('a rare kind is worth half as much again', () => {
  // Spices from east, which south doesn't make: at one price and half again dearer, 1.5 to its people.
  const s = luxuryMarket(6, 100, { spices: 100 })
  const { grown } = forecast(s, buying)
  // 4 of them fill a lack of 6.
  expect(grown.units).toBe(fixed(120))
  const own = mulWide(mulWide(fixed(120), priceOf(s, rules, 'south', 'luxuries')), fixed(1.5))
  expect(buyingWorth(s)).toBe(own + grown.gold + grown.tariff)
})

test('it buys none when its people have all they want, or when they are dearer there than here', () => {
  expect(buyingWorth(luxuryMarket(0, 100))).toBe(0)
  expect(buyingWorth(luxuryMarket(4, 0))).toBe(0)
  expect(buyingWorth(luxuryMarket(4, 100, {}, 1.6, 1.2))).toBe(0)
})

test("with its month's imports spent, a route buying is worth nothing", () => {
  const s = luxuryMarket(4, 100)
  const none = { army: 0, navy: 0, building: 0, trade: 0 }
  const savings = { shares: none, saved: { ...none, trade: fixed(30) }, counted: none }
  const bought = (gold: number): GameState => {
    const o = offer('buy', 'minerals', 'north')
    const lastMonth = { moved: fixed(1), gold: fixed(-gold), tariff: 0 }
    const route = { ...newRoute(s, rules, 'south', o, 1), id: 'ore', lastMonth }
    const south = { ...s.countries.south!, savings }
    return {
      ...s,
      countries: { ...s.countries, south },
      trade: { ...s.trade, routes: [route] },
    }
  }
  expect(offerWorth(bought(29), rules, 'south', buying)).toBeGreaterThan(0)
  expect(offerWorth(bought(30), rules, 'south', buying)).toBe(0)
  // Food in a crisis is bought all the same.
  const hungry = setStock(setStock(bought(30), 'south', 'food', 0), 'east', 'food', fixed(1e6))
  expect(offerWorth(hungry, rules, 'south', offer('buy', 'food'))).toBeGreaterThan(0)
})
