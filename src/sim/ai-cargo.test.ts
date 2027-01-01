import { expect, test } from 'vitest'
import { think } from './ai'
import { canBuildCargo, cargoMoves } from './ai-cargo'
import { applyCommand } from './commands'
import { emptyLedger } from './economy-state'
import { fixed } from './fixed'
import { newRoute } from './forecast'
import { newGame, type GameState } from './game'
import { cargoNeed, cargoOf, cargoOnOrder } from './navy'
import { addPirateFleet } from './pirates'
import { setStock, withBuildings, withProvince, withSeaLane } from './test-rules'

// South (an AI) has a trading port, a shipyard and a military port at c, and reaches north, the player, by sea.
const rules = withSeaLane()
const caravel = { type: 'buildShip', province: 'c', ship: 'caravel' } as const

/** South with `gold`, no merchant ships, bills of `bills` a month and a full route to north for each `merchants`. */
function shipless(merchants = 1, gold = 1000, bills = 0): GameState {
  let s = newGame(rules, 1, 'north', { ai: true })
  s = setStock(setStock(s, 'south', 'gold', fixed(gold)), 'south', 'goods', fixed(1000))
  s = { ...s, navy: { ...s.navy, merchant: {} } }
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, upkeep: -fixed(bills) } }
  s = {
    ...s,
    countries: { ...s.countries, south: { ...s.countries.south!, lastMonth } },
  }
  const offer = { partner: 'north', good: 'food', direction: 'sell' } as const
  const route = { ...newRoute(s, rules, 'south', offer, merchants), relationship: fixed(100) }
  return { ...s, trade: { ...s.trade, routes: [route] } }
}

/** `s` once south has done what `cargoMoves` gives. */
function built(s: GameState): GameState {
  for (const command of cargoMoves(s, rules, 'south')) {
    const done = applyCommand(s, rules, 'south', command)
    if (!done.ok) throw new Error(done.refusal.reason)
    s = done.state
  }
  return s
}

test('an AI whose routes need more cargo orders caravels for its merchant fleet, two at once', () => {
  // A merchant's 15 gold a month, 5 a ship: three.
  const s = shipless()
  expect(cargoNeed(s, rules, 'south')).toBe(3)
  expect(cargoMoves(s, rules, 'south')).toEqual([caravel, caravel])
  // Merchant ships, not warships, and the think orders them.
  const after = think(s, rules, 'south')
  const orders = after.navy.orders.filter((o) => o.country === 'south' && !o.replacement)
  expect(orders.map((o) => o.type)).toEqual(['caravel', 'caravel'])
})

test('it counts the ships it is building, and never builds more than its routes need', () => {
  // A yard builds one at a time: with two on order it waits, whatever its routes still need.
  const once = built(shipless())
  expect(cargoOnOrder(once, rules, 'south')).toBe(2)
  expect(cargoMoves(once, rules, 'south')).toEqual([])
  const one = { ...once, navy: { ...once.navy, orders: once.navy.orders.slice(0, 1) } }
  expect(cargoOnOrder(one, rules, 'south')).toBe(1)
  expect(cargoMoves(one, rules, 'south')).toEqual([caravel])
  const has = { south: { caravel: 1, carrack: 0, galleon: 0 } }
  const enough = { ...once, navy: { ...once.navy, merchant: has } }
  expect(cargoMoves(enough, rules, 'south')).toEqual([])
  const merchant = { south: { caravel: 2, carrack: 0, galleon: 0 } }
  const two = { ...shipless(), navy: { ...shipless().navy, merchant } }
  expect(cargoOf(two, rules, 'south')).toBe(2)
  expect(cargoMoves(two, rules, 'south')).toEqual([caravel])
  // A warship on order carries nothing.
  const warships = {
    ...once,
    navy: { ...once.navy, orders: once.navy.orders.map((o) => ({ ...o, replacement: true })) },
  }
  expect(cargoOnOrder(warships, rules, 'south')).toBe(0)
  // No routes, no ships.
  const none = { ...shipless(), trade: { ...shipless().trade, routes: [] } }
  expect(cargoMoves(none, rules, 'south')).toEqual([])
})

test('it keeps a month of its expenses, and needs the goods', () => {
  // 20 gold a caravel.
  expect(cargoMoves(shipless(1, 70, 30), rules, 'south')).toEqual([caravel, caravel])
  expect(cargoMoves(shipless(1, 69, 30), rules, 'south')).toEqual([caravel])
  expect(cargoMoves(shipless(1, 49, 30), rules, 'south')).toEqual([])
  expect(cargoMoves(setStock(shipless(), 'south', 'goods', fixed(10)), rules, 'south')).toEqual([
    caravel,
  ])
  expect(cargoMoves(setStock(shipless(), 'south', 'goods', fixed(9)), rules, 'south')).toEqual([])
  // As good as no shipyard: and what else it would spend counts.
  expect(canBuildCargo(shipless(1, 50, 30), rules, 'south')).toBe(true)
  expect(canBuildCargo(shipless(1, 49, 30), rules, 'south')).toBe(false)
  expect(canBuildCargo(shipless(1, 50, 30), rules, 'south', fixed(1))).toBe(false)
})

test('it builds none while pirates prey on its routes', () => {
  const s = shipless()
  expect(cargoMoves(addPirateFleet(s, rules, 'north_deep', 2), rules, 'south')).toEqual([])
  expect(cargoMoves(s, rules, 'south')).toHaveLength(2)
})

test('it builds none without a shipyard, or in one occupied or in revolt', () => {
  const s = shipless()
  for (const shut of [
    withBuildings(s, 'c', ['trading_port', 'military_port']),
    withProvince(s, 'c', { occupier: 'north' }),
    withProvince(s, 'c', { revolt: true }),
  ]) {
    expect(cargoMoves(shut, rules, 'south')).toEqual([])
    expect(canBuildCargo(shut, rules, 'south')).toBe(false)
  }
})
