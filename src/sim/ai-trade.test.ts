import { expect, test } from 'vitest'
import { aiDay, think } from './ai'
import { available } from './ai-savings'
import { applyCommand, type Command } from './commands'
import { middlemanWorth } from './ai-middleman'
import { newRouteMemo, routeValue } from './ai-route-value'
import { equipmentRouteMove, foodRouteMove, importStops, routeMove } from './ai-trade'
import { fromDayNumber } from './calendar'
import { emptyLedger, foodDemand } from './economy-state'
import { fixed, mul, percent } from './fixed'
import { routeForecast } from './forecast'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { provinceOutput } from './province-output'
import { openingCost, type Route } from './trade'
import { closeTrade, tradeDay } from './trade-day'
import {
  addArmy,
  middlemanRules,
  middlemanWorld,
  seaMiddlemanRules,
  setStock,
  testRules,
  withBuildings,
  withEast,
  withHarbour,
  withMarket,
  withMiddleman,
  withProvince,
  withWar,
  withWorkingBuildings,
} from './test-rules'

const rules = testRules()
const east = withEast()

/** South with a merchant guild (two merchants) and gold to open routes, under `r`. */
function trader(r: GameRules): GameState {
  let s = newGame(r, 1, 'north', { ai: true })
  s = withBuildings(s, 'c', [...s.provinces.c!.buildings, 'merchant_guild'])
  return setStock(s, 'south', 'gold', fixed(1000))
}

/** `trader` under `withEast`, east holding d (south's neighbour) with food to spare. */
function withEastLand(): GameState {
  const s = withProvince(trader(east), 'd', { owner: 'east' })
  return setStock(s, 'east', 'food', fixed(1_000_000))
}

const sell = (partner: string, good: 'food' | 'goods' | 'luxuries') =>
  ({ type: 'openRoute', partner, good, direction: 'sell' }) as const

test("a domestic route is worth 5% of its province's tax a month", () => {
  const s = trader(rules)
  const tax = provinceOutput(s, rules, 'c').tax
  expect(routeValue(s, rules, 'south', { type: 'openDomesticRoute', province: 'c' })).toBe(
    30 * mul(tax, percent(5)),
  )
})

test('a domestic route in a province occupied or in revolt is worth nothing: it pays no tax', () => {
  const route = { type: 'openDomesticRoute', province: 'c' } as const
  const occupied = withProvince(trader(rules), 'c', { occupier: 'north' })
  expect(routeValue(occupied, rules, 'south', route)).toBe(0)
  const revolting = withProvince(trader(rules), 'c', { revolt: true })
  expect(routeValue(revolting, rules, 'south', route)).toBe(0)
  expect(routeMove(revolting, rules, 'south')).toEqual([])
})

test('food and luxuries sell only to a partner that wants them', () => {
  const s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  expect(routeValue(s, east, 'south', sell('east', 'food'))).toBe(0)
  expect(routeValue(s, east, 'south', sell('east', 'luxuries'))).toBe(0)
  const hungry = setStock(s, 'east', 'food', 0)
  expect(routeValue(hungry, east, 'south', sell('east', 'food'))).toBeGreaterThan(0)
})

test("a sea route's value is cut to the owner's cargo share", () => {
  // A cheap opening: east's empty store wants 2 gold of food once, and must pay it back.
  const harbour = withHarbour((r) => {
    r.trade.open = { ...r.trade.open, monthsOfTax: 0, minGold: fixed(1) }
  })
  let s = newGame(harbour, 1, 'south', { ai: true })
  s = setStock(setStock(s, 'north', 'food', fixed(1_000_000)), 'east', 'food', 0)
  s = { ...s, navy: { ...s.navy, merchant: {} } }
  const route = sell('east', 'food')
  expect(routeValue(s, harbour, 'north', route)).toBe(0)
  const shipped = {
    ...s,
    navy: { ...s.navy, merchant: { north: { caravel: 3, carrack: 0, galleon: 0 } } },
  }
  // Fully shipped: the whole forecast.
  const { grown } = routeForecast(shipped, harbour, 'north', {
    partner: 'east',
    good: 'food',
    direction: 'sell',
  })!
  expect(grown.gold).toBeGreaterThan(0)
  expect(routeValue(shipped, harbour, 'north', route)).toBe(grown.gold + grown.tariff)
})

test('an AI with a free merchant opens the route worth most, never with a rival', () => {
  expect(routeMove(trader(rules), rules, 'south')).toEqual([
    { type: 'openDomesticRoute', province: 'c' },
  ])
  let s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  s = setStock(s, 'east', 'food', 0)
  expect(routeMove(s, east, 'south')).toEqual([sell('east', 'food')])
})

test('short of food, the think opens a route buying food at its crisis, beyond the month’s limits', () => {
  const idle = withEast((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, actionsPerMonth: 0 } : p)),
    }
  })
  let s = withProvince(trader(idle), 'd', { owner: 'east' })
  s = setStock(setStock(s, 'east', 'food', fixed(1_000_000)), 'south', 'food', 0)
  expect(foodRouteMove(s, idle, 'south')).toEqual([
    { type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' },
  ])
  let day = s.day + 1
  while (fromDayNumber(idle.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, day }, idle)
  expect(
    after.trade.routes.some(
      (r) =>
        r.owner === 'south' &&
        r.kind === 'international' &&
        r.partner === 'east' &&
        r.good === 'food' &&
        r.direction === 'buy',
    ),
  ).toBe(true)
})

test('with food to spare, no food route', () => {
  const s = setStock(withEastLand(), 'south', 'food', fixed(1_000_000))
  expect(foodRouteMove(s, east, 'south')).toEqual([])
})

/** `withEastLand` with both of south's merchants at work: a domestic route in c, then `abroad` with east. */
function busy(abroad: 'food' | 'luxuries' | 'buying food'): GameState {
  let s = withEastLand()
  const away =
    abroad === 'buying food'
      ? ({ type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' } as const)
      : sell('east', abroad)
  for (const command of [{ type: 'openDomesticRoute', province: 'c' } as const, away]) {
    const done = applyCommand(s, east, 'south', command)
    if (!done.ok) throw new Error(`not opened: ${command.type}`)
    s = done.state
  }
  return setStock(s, 'south', 'food', 0)
}

const routeId = (s: GameState, match: (r: Route) => boolean) =>
  s.trade.routes.find((r) => r.owner === 'south' && match(r))!.id

test('short of food with every merchant at work, the crisis closes its route selling food to buy it', () => {
  const s = busy('food')
  const selling = routeId(s, (r) => r.kind === 'international')
  expect(foodRouteMove(s, east, 'south')).toEqual([
    { type: 'routeAction', route: selling, action: 'close' },
    { type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' },
  ])
})

test('selling no food, the crisis closes the route that earned least last month', () => {
  let s = busy('luxuries')
  const earned = (r: Route) => (r.kind === 'domestic' ? fixed(2) : fixed(0.5))
  s = {
    ...s,
    trade: {
      ...s.trade,
      routes: s.trade.routes.map((r) => ({
        ...r,
        lastMonth: { moved: 0, gold: earned(r), tariff: 0 },
      })),
    },
  }
  expect(foodRouteMove(s, east, 'south')[0]).toEqual({
    type: 'routeAction',
    route: routeId(s, (r) => r.kind === 'international'),
    action: 'close',
  })
  // The think closes it and buys food in the same crisis.
  let day = s.day + 1
  while (fromDayNumber(east.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, day }, east)
  const mine = after.trade.routes.filter((r) => r.owner === 'south')
  expect(mine.some((r) => r.kind === 'international' && r.direction === 'buy')).toBe(true)
  expect(mine.some((r) => r.kind === 'international' && r.good === 'luxuries')).toBe(false)
})

test('the crisis never closes a route already buying food, though it pays out most', () => {
  let s = busy('buying food')
  const buying = routeId(s, (r) => r.kind === 'international')
  s = {
    ...s,
    trade: {
      ...s.trade,
      routes: s.trade.routes.map((r) => ({
        ...r,
        lastMonth: {
          moved: fixed(10),
          gold: r.kind === 'domestic' ? fixed(2) : fixed(-1),
          tariff: 0,
        },
      })),
    },
  }
  const moves = foodRouteMove(s, east, 'south')
  expect(moves.some((m) => m.type === 'routeAction' && m.route === buying)).toBe(false)
})

test('with no partner to buy food from, the crisis closes nothing', () => {
  const s = setStock(busy('food'), 'east', 'food', 0)
  expect(foodRouteMove(s, east, 'south')).toEqual([])
})

test('no free merchant, no route', () => {
  const s = setStock(newGame(rules, 1, 'north', { ai: true }), 'south', 'gold', fixed(1000))
  expect(routeMove(s, rules, 'south')).toEqual([])
})

test('with every merchant at work, the AI closes a route abroad that moved nothing last month', () => {
  const month = (moved: number) => ({ moved: fixed(moved), gold: 0, tariff: 0 })
  const lastly = (s: GameState, moved: number): GameState => ({
    ...s,
    trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, lastMonth: month(moved) })) },
  })
  const s = setStock(busy('luxuries'), 'south', 'food', fixed(1_000_000))
  expect(routeMove(lastly(s, 0), east, 'south')).toEqual([
    { type: 'routeAction', route: routeId(s, (r) => r.kind === 'international'), action: 'close' },
  ])
  // One that moved something stays; so does a domestic route, which moves no goods, and one not yet a month old.
  expect(routeMove(lastly(s, 1), east, 'south')).toEqual([])
  expect(routeMove(s, east, 'south')).toEqual([])
})

/** `withEastLand` with south's knight (15 equipment a month) and no equipment, east holding `spare`. */
function shortOfEquipment(spare: number, s: GameState = withEastLand()): GameState {
  const armed = addArmy(s, east, 'army-1', 'south', 'c', ['knight'])
  return setStock(setStock(armed, 'south', 'equipment', 0), 'east', 'equipment', fixed(spare))
}

const buyEquipment = {
  type: 'openRoute',
  partner: 'east',
  good: 'equipment',
  direction: 'buy',
} as const

test('short of equipment, the crisis opens a route buying it from a partner with equipment in surplus', () => {
  expect(equipmentRouteMove(shortOfEquipment(1000), east, 'south')).toEqual([buyEquipment])
  // East, with no equipped regiments, keeps 500: no surplus to sell.
  expect(equipmentRouteMove(shortOfEquipment(500), east, 'south')).toEqual([])
  // South holding 12 months of the knight's upkeep (180) is not short.
  const stocked = setStock(shortOfEquipment(1000), 'south', 'equipment', fixed(180))
  expect(equipmentRouteMove(stocked, east, 'south')).toEqual([])
})

test("an AI keeps its route buying equipment until its stock is in surplus, or it's stocked and its workshops cover its upkeep", () => {
  const done = applyCommand(shortOfEquipment(1000), east, 'south', buyEquipment)
  if (!done.ok) throw new Error('not opened')
  const s = done.state
  const route = routeId(s, (r) => r.kind === 'international' && r.good === 'equipment')
  const close = [{ type: 'routeAction', route, action: 'close' }]
  // Short, it keeps it and opens no second.
  expect(equipmentRouteMove(s, east, 'south')).toEqual([])
  // Stocked, with no workshops: it keeps buying.
  const stocked = setStock(s, 'south', 'equipment', fixed(200))
  expect(equipmentRouteMove(stocked, east, 'south')).toEqual([])
  // In surplus (3 years of 15, and the floor of 500: above 1,040), it closes it.
  expect(equipmentRouteMove(setStock(s, 'south', 'equipment', fixed(1041)), east, 'south')).toEqual(
    close,
  )
  // Stocked, with its workshops making its 15 a month: it closes it.
  const here = stocked.countries.south!
  const ledger = here.lastMonth ?? emptyLedger()
  const supplied: GameState = {
    ...stocked,
    countries: {
      ...stocked.countries,
      south: {
        ...here,
        lastMonth: { ...ledger, equipment: { ...ledger.equipment, workshops: fixed(15) } },
      },
    },
  }
  expect(equipmentRouteMove(supplied, east, 'south')).toEqual(close)
})

test('short of equipment with every merchant at work, the crisis closes a route to buy it, never one buying food', () => {
  const s = shortOfEquipment(1000, busy('buying food'))
  const domestic = routeId(s, (r) => r.kind === 'domestic')
  expect(equipmentRouteMove(s, east, 'south')).toEqual([
    { type: 'routeAction', route: domestic, action: 'close' },
    buyEquipment,
  ])
})

const buyFood = { type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' } as const

/** `s` after south's `commands`, each of which must go through. */
function applied(s: GameState, commands: readonly Command[]): GameState {
  for (const command of commands) {
    const done = applyCommand(s, east, 'south', command)
    if (!done.ok) throw new Error(`refused: ${command.type}`)
    s = done.state
  }
  return s
}

test('short of food and equipment at once, the food crisis leaves the route buying equipment running', () => {
  // Both merchants at work: a domestic route earning 2, and one buying equipment, which only ever costs gold.
  const opened = applied(shortOfEquipment(1000), [
    { type: 'openDomesticRoute', province: 'c' },
    buyEquipment,
  ])
  const domestic = routeId(opened, (r) => r.kind === 'domestic')
  const buying = routeId(opened, (r) => r.kind === 'international')
  let s: GameState = {
    ...setStock(opened, 'south', 'food', 0),
    trade: {
      ...opened.trade,
      routes: opened.trade.routes.map((r) => ({
        ...r,
        lastMonth: { moved: 0, gold: fixed(r.kind === 'domestic' ? 2 : -1), tariff: 0 },
      })),
    },
  }
  expect(foodRouteMove(s, east, 'south')).toEqual([
    { type: 'routeAction', route: domestic, action: 'close' },
    buyFood,
  ])
  // Think after think, both crises keep the routes they have.
  for (let think = 0; think < 3; think++) {
    s = applied(s, foodRouteMove(s, east, 'south'))
    s = applied(s, equipmentRouteMove(s, east, 'south'))
  }
  expect(s.trade.routes.filter((r) => r.owner === 'south').map((r) => r.id)).toContain(buying)
  expect(s.trade.routes.some((r) => buyingFrom(r, 'east', 'food'))).toBe(true)
})

test('with every merchant buying equipment, the food crisis closes that route: food comes first', () => {
  const opened = applied(shortOfEquipment(1000), [buyEquipment])
  const buying = routeId(opened, (r) => r.kind === 'international')
  const s = applied(opened, [{ type: 'routeAction', route: buying, action: 'addMerchant' }])
  expect(foodRouteMove(setStock(s, 'south', 'food', 0), east, 'south')).toEqual([
    { type: 'routeAction', route: buying, action: 'close' },
    buyFood,
  ])
})

/** South short of equipment for `knights` knights (15 a month each), its route buying it from east open. */
function importing(knights: number, first: readonly Command[] = []): GameState {
  const s = addArmy(
    setStock(withEastLand(), 'east', 'equipment', fixed(100_000)),
    east,
    'army-1',
    'south',
    'c',
    Array.from({ length: knights }, () => 'knight'),
  )
  return applied(setStock(s, 'south', 'equipment', 0), [...first, buyEquipment])
}

const equipmentRoute = (s: GameState) => routeId(s, (r) => buyingFrom(r, 'east', 'equipment'))

const addTo = (s: GameState) =>
  ({ type: 'routeAction', route: equipmentRoute(s), action: 'addMerchant' }) as const

test('still short, the AI adds merchants to its equipment route until it could cover the upkeep', () => {
  // A merchant buys 75 a month at a full relationship: 15 gold at 0.2 each. Six knights use 90.
  const s = importing(6)
  expect(equipmentRouteMove(s, east, 'south')).toEqual([addTo(s)])
  // With two it could buy 150: no third, though the route has yet to grow.
  expect(equipmentRouteMove(applied(s, [addTo(s)]), east, 'south')).toEqual([])
  // Five knights use 75, which one merchant covers.
  expect(equipmentRouteMove(importing(5), east, 'south')).toEqual([])
  // Its workshops made 15 of the 90 last month: one merchant covers the rest.
  const here = s.countries.south!
  const ledger = here.lastMonth ?? emptyLedger()
  const lastMonth = { ...ledger, equipment: { ...ledger.equipment, workshops: fixed(15) } }
  const making = { ...s, countries: { ...s.countries, south: { ...here, lastMonth } } }
  expect(equipmentRouteMove(making, east, 'south')).toEqual([])
})

test('the AI adds no merchant to an equipment route held back by gold, stock or ships', () => {
  const s = importing(6)
  for (const limit of ['gold', 'spare', 'cargo'] as const) {
    const held: GameState = {
      ...s,
      trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, limit })) },
    }
    expect(equipmentRouteMove(held, east, 'south')).toEqual([])
  }
})

test('with none free, the AI closes a route to add its merchant, never one buying food', () => {
  const s = importing(6, [{ type: 'openDomesticRoute', province: 'c' }])
  expect(equipmentRouteMove(s, east, 'south')).toEqual([
    { type: 'routeAction', route: routeId(s, (r) => r.kind === 'domestic'), action: 'close' },
    addTo(s),
  ])
  expect(equipmentRouteMove(importing(6, [buyFood]), east, 'south')).toEqual([])
})

/** `withEast` with north no rival of south's: a second seller, by land. */
const twoSellers = withEast((x) => {
  x.ai = {
    ...x.ai,
    profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, rivals: [] } : p)),
  }
})

/** `importing` for a knight (15 a month), its route having moved `moved` last month and east's stock gone;
 * north holds `spare`. */
function runDry(moved: number, spare: number, limit: Route['limit'] = 'spare'): GameState {
  const s = setStock(
    setStock(importing(1), 'east', 'equipment', 0),
    'north',
    'equipment',
    fixed(spare),
  )
  const lastMonth = { moved: fixed(moved), gold: -fixed(moved * 0.2), tariff: 0 }
  return {
    ...s,
    trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, limit, lastMonth })) },
  }
}

const fromNorth = { ...buyEquipment, partner: 'north' } as const

test('its seller run dry, the AI buys from another beside it, keeping what the first still sells', () => {
  // East makes 5 a month and has no more: north, in surplus, sells the rest.
  expect(equipmentRouteMove(runDry(5, 100_000), twoSellers, 'south')).toEqual([fromNorth])
  // What it still sells covers the knight's 15: nothing to do.
  expect(equipmentRouteMove(runDry(15, 100_000), twoSellers, 'south')).toEqual([])
  // No other partner in surplus: it keeps what it has.
  expect(equipmentRouteMove(runDry(5, 0), twoSellers, 'south')).toEqual([])
})

test('a route buying equipment that can move nothing is closed for another seller, and only then', () => {
  const close = (s: GameState) =>
    ({ type: 'routeAction', route: equipmentRoute(s), action: 'close' }) as const
  // East sold nothing all last month.
  const dry = runDry(0, 100_000)
  expect(equipmentRouteMove(dry, twoSellers, 'south')).toEqual([close(dry), fromNorth])
  // At war with east, the route is blocked, whatever it moved before.
  const blocked = withWar(runDry(15, 100_000, null), ['south'], ['east'])
  expect(equipmentRouteMove(blocked, twoSellers, 'south')).toEqual([close(blocked), fromNorth])
  expect(equipmentRouteMove(runDry(0, 0), twoSellers, 'south')).toEqual([])
})

test('in surplus, the AI closes every route buying equipment', () => {
  const dry = runDry(5, 100_000)
  const done = applyCommand(dry, twoSellers, 'south', fromNorth)
  if (!done.ok) throw new Error('not opened')
  const s = setStock(done.state, 'south', 'equipment', fixed(1041))
  expect(equipmentRouteMove(s, twoSellers, 'south')).toEqual(
    s.trade.routes.map((r) => ({ type: 'routeAction', route: r.id, action: 'close' })),
  )
})

test('short of equipment, the think opens a route buying it, beyond the month’s limits', () => {
  const idle = withEast((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, actionsPerMonth: 0 } : p)),
    }
  })
  const s = shortOfEquipment(1000, withProvince(trader(idle), 'd', { owner: 'east' }))
  let day = s.day + 1
  while (fromDayNumber(idle.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, day }, idle)
  expect(after.trade.routes.some((r) => buyingFrom(r, 'east', 'equipment'))).toBe(true)
})

const buyingFrom = (r: Route, partner: string, good: string) =>
  r.owner === 'south' &&
  r.kind === 'international' &&
  r.partner === partner &&
  r.good === good &&
  r.direction === 'buy'

/** `twoSellers` at the base game's 30 gold a merchant, a guild giving merchants only. */
const market = (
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
const wide = market()

/** South with a merchant guild's two merchants, north the player, east in d: rich, no armies, no stocks. */
function markets(r: GameRules = wide, buildings: string[] = []): GameState {
  let s = withProvince(newGame(r, 1, 'north', { ai: true }), 'd', { owner: 'east' })
  s = withWorkingBuildings(s, r, 'c', ['royal_palace', 'merchant_guild', ...buildings])
  s = { ...s, military: { ...s.military, armies: {} } }
  for (const id of ['north', 'south', 'east']) {
    s = withMarket(setStock(s, id, 'gold', fixed(1_000_000)), r, id)
    for (const good of ['goods', 'minerals', 'equipment', 'coal'] as const)
      s = setStock(s, id, good, 0)
    // Enough to eat, none to spare, and no more wanted.
    const demand = foodDemand(s, r, id)
    s = setStock(s, id, 'food', demand * r.trade.food.spareAboveDays)
  }
  return s
}

const issue = (s: GameState, r: GameRules, commands: readonly Command[]) => {
  for (const command of commands) {
    const done = applyCommand(s, r, 'south', command)
    if (!done.ok) throw new Error(`refused: ${command.type}`)
    s = done.state
  }
  return s
}

test('the AI sells spare minerals, goods and equipment to a partner that wants them', () => {
  for (const good of ['minerals', 'goods', 'equipment'] as const) {
    let s = setStock(markets(), 'south', good, fixed(1_000_000))
    s = withMarket(s, wide, 'east', { [good]: [0, 100] }, { [good]: 1.5 })
    expect(routeMove(s, wide, 'south')).toEqual([
      { type: 'openRoute', partner: 'east', good, direction: 'sell' },
    ])
  }
})

test('the AI sells spare coal to a partner whose armies burn it', () => {
  const burning = market((r) => {
    r.factions.of.east = 'seirone'
    r.factions.coal = { ...r.factions.coal, burners: ['seirone'], perRegiment: fixed(5) }
  })
  const s = setStock(markets(burning), 'south', 'coal', fixed(1_000_000))
  expect(routeMove(s, burning, 'south')).toEqual([{ type: 'openDomesticRoute', province: 'c' }])
  const armed = addArmy(s, burning, 'army-1', 'east', 'd', ['knight', 'knight'])
  expect(routeMove(armed, burning, 'south')).toEqual([
    { type: 'openRoute', partner: 'east', good: 'coal', direction: 'sell' },
  ])
})

test('the AI adds a merchant to a route that carries its all, when that beats a new route', () => {
  let s = setStock(markets(), 'south', 'equipment', fixed(1_000_000))
  s = withMarket(s, wide, 'east', { equipment: [0, 100] }, { equipment: 1.5 })
  s = issue(s, wide, [{ type: 'openRoute', partner: 'east', good: 'equipment', direction: 'sell' }])
  const route = s.trade.routes[0]!.id
  const add = { type: 'routeAction', route, action: 'addMerchant' } as const
  expect(routeMove(s, wide, 'south')).toEqual([add])
  // Held back by what east wants, another merchant would carry no more: a domestic route instead.
  const held = {
    ...s,
    trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, limit: 'wants' as const })) },
  }
  expect(routeMove(held, wide, 'south')).toEqual([{ type: 'openDomesticRoute', province: 'c' }])
  // Stopped or blocked, it carries nothing.
  const war = withWar(s, ['south'], ['east'])
  expect(routeMove(war, wide, 'south')).not.toEqual([add])
})

const abroad = { type: 'openRoute', partner: 'east', good: 'equipment', direction: 'sell' } as const

/** `markets` with south's two merchants on a domestic route in c, a route abroad to east worth `times` as much. */
function crowded(times: number): { s: GameState; r: GameRules; domestic: string } {
  const set = (r: GameRules) => {
    const s = setStock(markets(r), 'south', 'equipment', fixed(1_000_000))
    const wanting = withMarket(s, r, 'east', { equipment: [0, 1000] }, { equipment: 1.5 })
    const open = issue(wanting, r, [{ type: 'openDomesticRoute', province: 'c' }])
    const domestic = open.trade.routes[0]!.id
    return {
      s: issue(open, r, [{ type: 'routeAction', route: domestic, action: 'addMerchant' }]),
      r,
      domestic,
    }
  }
  const { s } = set(wide)
  const home = routeValue(s, wide, 'south', { type: 'openDomesticRoute', province: 'c' })
  // A route abroad is worth so many times what its merchant carries.
  const each = routeValue(s, wide, 'south', abroad) / 30
  return set(
    market((x) => {
      x.trade.merchantGoldPerMonth = fixed((home * times) / each)
      x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(1) }
    }),
  )
}

test('with every merchant busy, a domestic route gives way to a route abroad worth half as much again', () => {
  const well = crowded(1.6)
  expect(routeMove(well.s, well.r, 'south')).toEqual([
    { type: 'routeAction', route: well.domestic, action: 'close' },
    abroad,
  ])
  const barely = crowded(1.4)
  expect(routeMove(barely.s, barely.r, 'south')).toEqual([])
  // Without the gold to open one abroad, the domestic route stays.
  const poor = setStock(well.s, 'south', 'gold', 0)
  expect(routeMove(poor, well.r, 'south')).toEqual([])
})

test('the AI stops buying ore once nobody wants its equipment', () => {
  let s = setStock(markets(wide, ['workshop']), 'east', 'minerals', fixed(1_000_000))
  s = withMarket(s, wide, 'south', { minerals: [0, 5] })
  for (const id of ['north', 'south', 'east']) s = setStock(s, id, 'goods', fixed(1_000_000))
  const buy = { type: 'openRoute', partner: 'east', good: 'minerals', direction: 'buy' } as const
  // South wants equipment itself: the ore is worth its price.
  expect(routeMove(s, wide, 'south')).toEqual([buy])
  s = issue(s, wide, [buy])
  expect(importStops(s, wide, 'south')).toEqual([])
  for (const id of ['north', 'south', 'east']) s = setStock(s, id, 'equipment', fixed(1_000_000))
  expect(importStops(s, wide, 'south')).toEqual([
    { type: 'routeAction', route: s.trade.routes[0]!.id, action: 'close' },
  ])
  // A buyer abroad keeps it going only once south's own route sold some.
  const buyer = setStock(s, 'east', 'equipment', 0)
  expect(importStops(buyer, wide, 'south')).toHaveLength(1)
  const sale = {
    ...(s.trade.routes[0] as Extract<Route, { kind: 'international' }>),
    id: 'sale',
    good: 'equipment',
    direction: 'sell',
    lastMonth: { moved: fixed(1), gold: fixed(1), tariff: 0 },
  } as Route
  const sold = { ...buyer, trade: { ...buyer.trade, routes: [...buyer.trade.routes, sale] } }
  expect(importStops(sold, wide, 'south')).toEqual([])
  // The think runs it.
  let day = s.day + 1
  while (fromDayNumber(wide.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, day }, wide)
  expect(
    after.trade.routes.some((r) => r.owner === 'south' && buyingFrom(r, 'east', 'minerals')),
  ).toBe(false)
})

/** `s`, south having saved `trade` and `building` gold, and 100 for its army, with no more in its treasury. */
function saving(s: GameState, trade: number, building: number): GameState {
  const savings = {
    shares: { army: 0, navy: 0, building: 0, trade: 0 },
    saved: { army: fixed(100), navy: 0, building: fixed(building), trade: fixed(trade) },
    counted: { army: 0, navy: 0, building: 0, trade: 0 },
  }
  const south = { ...s.countries.south!, savings }
  return setStock(
    { ...s, countries: { ...s.countries, south } },
    'south',
    'gold',
    fixed(100 + trade + building),
  )
}
/** `market` at a fee of 25 for every route. */
const priced = market((r) => {
  r.trade.open = { ...r.trade.open, monthsOfTax: 0, minGold: fixed(25), domesticShare: fixed(1) }
})
/** South with equipment to spare and an east that wants it. */
const supplied = (r: GameRules) =>
  withMarket(
    setStock(markets(r), 'south', 'equipment', fixed(1_000_000)),
    r,
    'east',
    { equipment: [0, 1000] },
    { equipment: 1.5 },
  )

test("a route that sells may use building's savings, one that buys may not", () => {
  const sale = supplied(priced)
  expect(routeMove(saving(sale, 10, 50), priced, 'south')).toEqual([abroad])
  expect(routeMove(saving(sale, 10, 14), priced, 'south')).toEqual([])
  let ore = setStock(markets(priced, ['workshop']), 'east', 'minerals', fixed(1_000_000))
  ore = withMarket(ore, priced, 'south', { minerals: [0, 5] })
  for (const id of ['north', 'south', 'east']) ore = setStock(ore, id, 'goods', fixed(1_000_000))
  const buyOre = { type: 'openRoute', partner: 'east', good: 'minerals', direction: 'buy' } as const
  expect(routeMove(saving(ore, 25, 50), priced, 'south')).toEqual([buyOre])
  // A domestic route, which building may pay for, instead.
  const domestic = { type: 'openDomesticRoute', province: 'c' } as const
  expect(routeMove(saving(ore, 10, 50), priced, 'south')).toEqual([domestic])
  expect(routeMove(saving(ore, 10, 14), priced, 'south')).toEqual([])
})

test('one more merchant, and closing a route, cost nothing', () => {
  const s = issue(supplied(priced), priced, [abroad])
  const route = s.trade.routes[0]!
  expect(routeMove(saving(s, 0, 0), priced, 'south')).toEqual([
    { type: 'routeAction', route: route.id, action: 'addMerchant' },
  ])
  const idle = { ...route, merchants: 2, lastMonth: { moved: 0, gold: 0, tariff: 0 } }
  const still = { ...s, trade: { ...s.trade, routes: [idle] } }
  expect(routeMove(saving(still, 0, 0), priced, 'south')).toEqual([
    { type: 'routeAction', route: route.id, action: 'close' },
  ])
})

test('a think charges the fee to trade, then building', () => {
  const s = saving(supplied(priced), 10, 50)
  const before = { ...s, countries: { ...s.countries } }
  before.countries.south = { ...before.countries.south!, lastMonth: emptyLedger() }
  const after = think(before, priced, 'south')
  expect(after.trade.routes).toMatchObject([{ owner: 'south', good: 'equipment' }])
  // The think also paid 30 for an event, which each area bears by its savings of 160: trade had 8.125 of its 10 left
  // for the fee of 25, and building, with 40.625 of its 50, paid the other 16.875. The army paid none of the fee.
  expect(available(after, 'south', 'building')).toBe(fixed(23.75))
  expect(available(after, 'south', 'army')).toBe(fixed(81.25))
  expect(available(after, 'south', 'trade')).toBe(0)
})

test('the AI never offers the player a good whose switch is off', () => {
  let s = setStock(markets(), 'south', 'equipment', fixed(1_000_000))
  s = setStock(s, 'east', 'equipment', fixed(1_000_000))
  s = withMarket(s, wide, 'north', { equipment: [0, 100] }, { equipment: 2 })
  expect(routeMove(s, wide, 'south')).toEqual([{ type: 'openDomesticRoute', province: 'c' }])
  const accepted = { ...s, trade: { ...s.trade, imports: { ...s.trade.imports, equipment: true } } }
  expect(routeMove(accepted, wide, 'south')).toEqual([
    { type: 'openRoute', partner: 'north', good: 'equipment', direction: 'sell' },
  ])
})

test('short of equipment, the AI opens no route with the gold a workshop needs', () => {
  // A workshop costs 80 gold, a route abroad 10 at least. The knight needs 180 equipment in stock.
  let s = setStock(markets(), 'south', 'minerals', fixed(1_000_000))
  s = withMarket(s, wide, 'east', { minerals: [0, 100] }, { minerals: 1.5 })
  s = addArmy(s, wide, 'army-1', 'south', 'c', ['knight'])
  const cost = openingCost(s, wide, 'south', 'international')
  const sellOre = { type: 'openRoute', partner: 'east', good: 'minerals', direction: 'sell' }
  const at = (gold: number) => routeMove(setStock(s, 'south', 'gold', gold), wide, 'south')
  expect(at(cost + fixed(80))).toEqual([sellOre])
  expect(at(cost + fixed(80) - 1)).not.toContainEqual(sellOre)
  // With equipment enough, it opens one with the gold it has.
  const stocked = setStock(setStock(s, 'south', 'equipment', fixed(300)), 'south', 'gold', cost)
  expect(routeMove(stocked, wide, 'south')).toEqual([sellOre])
  // One more merchant costs nothing.
  const opened = issue(s, wide, [sellOre as Command])
  expect(routeMove(setStock(opened, 'south', 'gold', 0), wide, 'south')).toEqual([
    { type: 'routeAction', route: opened.trade.routes[0]!.id, action: 'addMerchant' },
  ])
})

test('short of equipment, with workshops short of ore, the AI buys the ore first', () => {
  const buyOre = { type: 'openRoute', partner: 'east', good: 'minerals', direction: 'buy' }
  const short = (building: string) => {
    let s = setStock(markets(wide, [building]), 'east', 'minerals', fixed(1_000_000))
    s = withMarket(s, wide, 'south', { minerals: [0, 5] })
    const today = { made: 0, wanted: fixed(50), sold: 0, bought: 0, worth: 0, kinds: {} }
    s = {
      ...s,
      countries: { ...s.countries, south: { ...s.countries.south!, luxuriesToday: today } },
    }
    s = addArmy(s, wide, 'army-1', 'south', 'c', ['knight'])
    return setStock(s, 'south', 'gold', openingCost(s, wide, 'south', 'international'))
  }
  expect(routeMove(short('workshop'), wide, 'south')).toEqual([buyOre])
  // A guild makes no equipment: its ore waits for a workshop's gold.
  expect(routeMove(short('artisan_guild'), wide, 'south')).toEqual([])
  const rich = setStock(short('artisan_guild'), 'south', 'gold', fixed(1_000_000))
  expect(routeMove(rich, wide, 'south')).toEqual([buyOre])
})

test('short of food, the AI leaves the food route to its crisis, with no more merchants', () => {
  let s = setStock(setStock(markets(), 'east', 'food', fixed(1_000_000)), 'south', 'food', 0)
  s = issue(s, wide, [{ type: 'openRoute', partner: 'east', good: 'food', direction: 'buy' }])
  expect(routeMove(s, wide, 'south')).toEqual([{ type: 'openDomesticRoute', province: 'c' }])
})

/** North, an AI with a shipyard at e, its one merchant selling food to hungry east by sea, with no ships. */
function voyage(gold = 1000) {
  const r = withHarbour((x) => {
    x.start.buildings.e = ['trading_port', 'shipyard']
  })
  let s = newGame(r, 1, 'south', { ai: true })
  s = { ...s, navy: { ...s.navy, merchant: {} } }
  s = withRich(s, gold)
  return { r, s }
}
/** North with plenty of food and goods and `gold`, and east hungry and rich. */
const withRich = (s: GameState, gold: number): GameState => {
  for (const [id, good, units] of [
    ['north', 'food', 1_000_000],
    ['north', 'goods', 1000],
    ['north', 'gold', gold],
    ['east', 'food', 0],
    ['east', 'gold', 100_000],
  ] as const)
    s = setStock(s, id, good, fixed(units))
  return s
}
const overseas = (s: GameState) =>
  s.trade.routes.filter((x) => x.owner === 'north' && x.kind === 'international')

test('an idle sea route stays open while its ships are being built, and closes when none are', () => {
  const { r, s: start } = voyage()
  const done = applyCommand(start, r, 'north', sell('east', 'food'))
  if (!done.ok) throw new Error('not opened')
  let s = done.state
  const ordered = applyCommand(s, r, 'north', { type: 'buildShip', province: 'e', ship: 'caravel' })
  if (!ordered.ok) throw new Error('not ordered')
  /** Every day until the ship is built, with nobody thinking, and what north would then do each day. */
  const closes = (from: GameState, days: number) => {
    let x = { ...from, ai: false }
    let closed = false
    for (let i = 0; i < days; i++) {
      x = advanceDay(withRich(x, 1000), r)
      if (routeMove(x, r, 'north').some((m) => m.type === 'routeAction' && m.action === 'close'))
        closed = true
    }
    return { closed, x }
  }
  const waited = closes(ordered.state, 95)
  expect(waited.closed).toBe(false)
  expect(overseas(waited.x)[0]!.month.moved).toBeGreaterThan(0)
  s = done.state
  expect(closes(s, 95).closed).toBe(true)
})

test('a country that can never build a ship does not open the same sea route again and again', () => {
  // The gold to open a route, never enough for a ship too.
  const { r, s: start } = voyage(15)
  let s = start
  const opened = new Set<string>()
  for (let i = 0; i < 24 * 31; i++) {
    s = advanceDay(withRich(s, 15), r)
    for (const route of overseas(s)) opened.add(route.id)
  }
  expect(opened.size).toBeLessThanOrEqual(1)
})

// The AI's middlemen (Phase 20b): south, an AI, between north and east, with its guilds' 4 merchants.

const carry = { type: 'openMiddleman', seller: 'north', buyer: 'east', good: 'minerals' } as const
const close = (route: string) => ({ type: 'routeAction', route, action: 'close' }) as const
const opens = (commands: readonly Command[]) => commands.filter((c) => c.type === 'openMiddleman')
/** South between north and an east paying `sells` times minerals' value; opening costs 1, and a route at home pays well. */
const paying = (sells: number, taxes = 600) => {
  const r = middlemanRules((x) => {
    x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(1) }
    const { tax } = x.economy.classes
    for (const c of Object.keys(tax) as (keyof typeof tax)[]) tax[c] *= taxes
  })
  let s = { ...middlemanWorld(r, 'north'), ai: true }
  s = withMarket(s, r, 'east', { minerals: [0, 1000] }, { minerals: sells })
  return { r, s }
}
const pays = (s: GameState, r: GameRules) => middlemanWorth(s, r, 'south', carry, newRouteMemo())
/** East paying what makes south's middleman route worth `gold` a month, which grows evenly with the price. */
const worthIn = (gold: number): { s: GameState; r: GameRules } => {
  const at = (sells: number) => {
    const { r, s } = paying(sells)
    return pays(s, r) / 1e6
  }
  const [low, high] = [at(1), at(2)]
  return paying(1 + (gold - low) / (high - low))
}
const home = { type: 'openDomesticRoute', province: 'c' } as const
const homeWorth = (() => {
  const { r, s } = paying(2)
  return routeValue(s, r, 'south', home) / 1e6
})()
/** What it is worth once open: its own tax counts. */
const heldWorth = (() => {
  const { r, s } = paying(2)
  return routeValue(issue(s, r, [home]), r, 'south', home) / 1e6
})()

test('with two merchants free, the AI opens a middleman route worth 1.25 times its best other', () => {
  expect(homeWorth).toBeGreaterThan(0)
  const well = worthIn(2 * homeWorth * 1.26)
  expect(routeMove(well.s, well.r, 'south')).toEqual([carry])
  const barely = worthIn(2 * homeWorth * 1.24)
  expect(routeMove(barely.s, barely.r, 'south')).toEqual([home])
})

test("a middleman route may use building's savings, and another pair costs nothing", () => {
  const { s, r } = worthIn(2 * homeWorth * 1.26)
  const fee = openingCost(s, r, 'south', 'middleman') / 1e6
  expect(routeMove(saving(s, fee / 4, fee), r, 'south')).toEqual([carry])
  expect(opens(routeMove(saving(s, fee / 4, fee / 4), r, 'south'))).toEqual([])
})

/** South's four merchants all on one domestic route. */
const occupied = ({ s, r }: { s: GameState; r: GameRules }) => {
  const x = issue(s, r, [home])
  const first = x.trade.routes[0]!
  return { r, s: { ...x, trade: { ...x.trade, routes: [{ ...first, merchants: 4 }] } } }
}

test('short of merchants, the AI closes its poorest domestic or selling routes', () => {
  const { s, r } = occupied(worthIn(2 * heldWorth * 1.51))
  const routes = [1, 2, 3, 4].map((n) => ({
    ...s.trade.routes[0]!,
    id: `route-${n}`,
    merchants: 1,
  })) as Route[]
  const busy = { ...s, trade: { ...s.trade, routes } }
  expect(routeMove(busy, r, 'south')).toEqual([close('route-1'), close('route-2'), carry])
  const less = worthIn(2 * heldWorth * 1.49)
  expect(routeMove({ ...less.s, trade: busy.trade }, less.r, 'south')).toEqual([])
  // One merchant free: one route gives way.
  const three = { ...s, trade: { ...s.trade, routes: routes.slice(0, 3) } }
  expect(routeMove(three, r, 'south')).toEqual([close('route-1'), carry])
  // A selling route that brings less goes first, by what it earned when it can sell no more today.
  const selling = (gold: number): Route => ({
    ...(routes[3] as Extract<Route, { kind: 'domestic' }>),
    kind: 'international',
    partner: 'east',
    good: 'goods',
    direction: 'sell',
    lastMonth: { moved: fixed(1), gold: fixed(gold), tariff: 0 },
  })
  const with_ = (route: Route) => ({
    ...s,
    trade: { ...s.trade, routes: [...routes.slice(0, 3), route] },
  })
  expect(routeMove(with_(selling(heldWorth / 2)), r, 'south')).toEqual([
    close('route-4'),
    close('route-1'),
    carry,
  ])
  expect(routeMove(with_(selling(heldWorth * 2)), r, 'south')).toEqual([
    close('route-1'),
    close('route-2'),
    carry,
  ])
  // A route that buys never gives way, however little it brings.
  const buying = { ...selling(0), direction: 'buy', good: 'coal' } as Route
  expect(routeMove(with_(buying), r, 'south')).toEqual([close('route-1'), close('route-2'), carry])
  const onlyBuying = [1, 2, 3, 4].map((n) => ({ ...buying, id: `route-${n}` }))
  const ore = { ...s, trade: { ...s.trade, routes: onlyBuying } }
  expect(opens(routeMove(ore, r, 'south'))).toEqual([])
})

test('if the new middleman route would be refused, the AI closes nothing', () => {
  const { s, r } = occupied(worthIn(2 * homeWorth * 3))
  expect(routeMove(s, r, 'south')).toEqual([close(s.trade.routes[0]!.id), carry])
  // No gold to open it.
  expect(routeMove(setStock(s, 'south', 'gold', 0), r, 'south')).toEqual([])
  // Or only what it keeps for a workshop.
  const short = withArmyShort(s, r)
  expect(routeMove(setStock(short, 'south', 'gold', fixed(2)), r, 'south')).toEqual([])
})
/** South with an army whose equipment is short, so it keeps the gold for a workshop. */
const withArmyShort = (s: GameState, r: GameRules) =>
  setStock(addArmy(s, r, 'army-9', 'south', 'c', ['knight', 'knight']), 'south', 'equipment', 0)

const middling = (change: Partial<Extract<Route, { kind: 'middleman' }>>) => {
  const { s, r } = worthIn(2 * homeWorth * 3)
  return { r, s: withMiddleman(s, ['south', 'north', 'east'], change) }
}

test('the AI adds a pair to a full middleman route, and closes one that earned nothing for a month', () => {
  const full = middling({ limit: null })
  expect(routeMove(full.s, full.r, 'south')).toEqual([
    { type: 'routeAction', route: 'route-1', action: 'addMerchant' },
  ])
  const held = middling({ limit: 'wants' })
  expect(routeMove(held.s, held.r, 'south')).toEqual([home])
  const none = { moved: 0, gold: 0, tariff: 0 }
  const idle = middling({ limit: 'price', lastMonth: none, month: none })
  expect(routeMove(idle.s, idle.r, 'south')).toEqual([close('route-1')])
  // It earned something last month, or has since.
  const some = { moved: fixed(1), gold: fixed(1), tariff: 0 }
  for (const earned of [
    { lastMonth: some },
    { lastMonth: none, month: some },
    { lastMonth: null },
  ]) {
    const { s, r } = middling({ limit: 'price', ...earned })
    expect(routeMove(s, r, 'south')).toEqual([home])
  }
})

test('an idle middleman route waiting for its ships stays open', () => {
  const r = seaMiddlemanRules()
  const none = { moved: 0, gold: 0, tariff: 0 }
  const s = withMiddleman(middlemanWorld(r, 'south'), ['north', 'south', 'east'], {
    limit: 'cargo',
    lastMonth: none,
  })
  const ships = (caravel: number) => ({
    ...s,
    navy: {
      ...s.navy,
      merchant: { ...s.navy.merchant, north: { caravel, carrack: 0, galleon: 0 } },
    },
  })
  expect(routeMove(ships(0), r, 'north')).toEqual([close('route-1')])
  expect(routeMove(ships(1), r, 'north')).not.toContainEqual(close('route-1'))
})

test('a food crisis may close a middleman route', () => {
  const { s, r } = middling({
    merchants: 4,
    lastMonth: { moved: fixed(1), gold: fixed(1), tariff: 0 },
  })
  const hungry = setStock(setStock(s, 'south', 'food', 0), 'east', 'food', fixed(1_000_000))
  expect(foodRouteMove(hungry, r, 'south')).toEqual([
    close('route-1'),
    expect.objectContaining({ type: 'openRoute', good: 'food', direction: 'buy' }),
  ])
})

test('over two years the AI does not open, close and reopen the same middleman route', () => {
  const { s: start, r } = paying(2, 1)
  /** North always has minerals, and east, which works none of its own, always wants them. */
  const held = (s: GameState) => {
    const north = withMarket(
      setStock(s, 'north', 'minerals', 1e12),
      r,
      'north',
      {},
      { minerals: 0.5 },
    )
    const east = setStock(setStock(north, 'east', 'minerals', 0), 'east', 'gold', fixed(100_000))
    return withMarket(east, r, 'east', { minerals: [0, 100] }, { minerals: 2 })
  }
  let s = start
  const ids = new Set<string>()
  for (let i = 0; i < 24 * 31; i++) {
    // Trade and the AI alone: the economy would set each day's flows by what east's land really uses.
    s = { ...s, day: s.day + 1 }
    if (fromDayNumber(r.calendar, s.day).day === 1) s = closeTrade(s, r)
    s = aiDay(tradeDay(held(s), r), r)
    for (const x of s.trade.routes) if (x.kind === 'middleman' && x.owner === 'south') ids.add(x.id)
  }
  expect(ids.size).toBe(1)
})
