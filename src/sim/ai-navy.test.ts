import { expect, test } from 'vitest'
import {
  admiralMove,
  homePort,
  navyBudget,
  navyCrisisMoves,
  navySettingMoves,
  navySpending,
  portMove,
  shipMove,
} from './ai-navy'
import { think } from './ai'
import { applyCommand, type Command } from './commands'
import { emptyLedger } from './economy-state'
import { fixed, percent } from './fixed'
import { newGame, type GameState } from './game'
import type { Commander } from './military'
import { orderCost } from './navy-commands'
import { replacementsDay } from './navy-day'
import { dockWarship, fleetsOf, withFleets } from './navy'
import type { ShipType } from './navy-rules'
import {
  addFleet,
  setStock,
  treaty,
  withBuildings,
  withSeaLane,
  withSouthPort,
  withResearchBonuses,
  withTreaty,
} from './test-rules'

// South (an AI, navy share 10%) has a shipyard and a military port at c; north (the player) has neither.
const rules = withSouthPort()

/** `country`'s last month earning `tax` gold in taxes. */
function earning(s: GameState, country: string, tax: number): GameState {
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, tax: fixed(tax) } }
  return { ...s, countries: { ...s.countries, [country]: { ...s.countries[country]!, lastMonth } } }
}

/** South earning `tax` a month with `gold` and plenty of goods and equipment, its `ships` docked at c. */
function navy(ships: ShipType[], tax = 100, gold = 1000): GameState {
  let s = newGame(rules, 1, 'north', { ai: true })
  s = setStock(
    setStock(setStock(s, 'south', 'gold', fixed(gold)), 'south', 'goods', fixed(1000)),
    'south',
    'equipment',
    fixed(1000),
  )
  s = earning(s, 'south', tax)
  for (const ship of ships) s = dockWarship(s, rules, 'south', 'c', ship)
  return s
}

function apply(s: GameState, command: Command): GameState {
  const result = applyCommand(s, rules, 'south', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const target = (ship: ShipType, count: number): Command => ({
  type: 'setShipTarget',
  port: 'c',
  ship,
  count,
})

const admiral = (id: string, offense: number, defense: number): Commander => ({
  id,
  given: 'aldo',
  family: 'venn',
  offense,
  defense,
  born: 0,
})

const withAdmirals = (
  s: GameState,
  hired: Commander[],
  candidates: Commander[] = [],
): GameState => ({
  ...s,
  navy: {
    ...s.navy,
    admirals: { ...s.navy.admirals, south: hired },
    admiralCandidates: { ...s.navy.admiralCandidates, south: candidates },
  },
})

test('the budget is the navy share of income; spending counts warships and admirals', () => {
  const s = navy(['caravel', 'carrack'])
  expect(navyBudget(s, rules, 'south')).toBe(fixed(10))
  expect(navySpending(s, rules, 'south')).toBe(fixed(2))
  // An admiral of 2 and 3 draws 0.5 a point: 2.5.
  expect(navySpending(withAdmirals(s, [admiral('a-1', 2, 3)]), rules, 'south')).toBe(fixed(4.5))
})

test('the home port is the military port most of its warships call home', () => {
  const s = navy(['caravel'])
  expect(homePort(s, rules, 'south')).toBe('c')
  expect(homePort(navy([]), rules, 'south')).toBe('c')
  // North has no military port: every navy step gives nothing for it.
  expect(homePort(s, rules, 'north')).toBeNull()
  expect(navySettingMoves(s, rules, 'north')).toEqual([])
  expect(shipMove(s, rules, 'north')).toBeNull()
  expect(admiralMove(s, rules, 'north')).toBeNull()
  expect(navyCrisisMoves(setStock(s, 'north', 'gold', -fixed(50)), rules, 'north')).toEqual([])
})

test('the AI keeps its fleet: targets rise to the ships it has', () => {
  const s = navy(['caravel', 'caravel'])
  expect(navySettingMoves(s, rules, 'south')).toEqual([target('caravel', 2)])
  expect(navySettingMoves(apply(s, target('caravel', 2)), rules, 'south')).toEqual([])
})

test('within its budget and reserve it orders a carrack once it has a caravel per carrack, else a caravel', () => {
  const two = apply(navy(['caravel', 'caravel']), target('caravel', 2))
  expect(shipMove(two, rules, 'south')).toEqual(target('carrack', 1))
  let even = apply(navy(['caravel', 'carrack']), target('caravel', 1))
  even = apply(even, target('carrack', 1))
  expect(shipMove(even, rules, 'south')).toEqual(target('caravel', 2))
  // A target not yet met: it waits for the ship before raising another.
  expect(shipMove(apply(two, target('carrack', 1)), rules, 'south')).toBeNull()
})

test('with the Galleons research the AI builds galleons where it built carracks', () => {
  const researched = (s: GameState) => withResearchBonuses(s, 'south', {}, ['ship.galleon'])
  const two = apply(researched(navy(['caravel', 'caravel'])), target('caravel', 2))
  expect(shipMove(two, rules, 'south')).toEqual(target('galleon', 1))
  let even = apply(researched(navy(['caravel', 'galleon'])), target('caravel', 1))
  even = apply(even, target('galleon', 1))
  expect(shipMove(even, rules, 'south')).toEqual(target('caravel', 2))
  // A carrack already targeted stays, and counts against the caravels like a galleon.
  let mixed = apply(researched(navy(['caravel', 'carrack'])), target('caravel', 1))
  mixed = apply(mixed, target('carrack', 1))
  expect(shipMove(mixed, rules, 'south')).toEqual(target('caravel', 2))
  mixed = apply(
    apply(researched(navy(['caravel', 'caravel', 'carrack'])), target('caravel', 2)),
    target('carrack', 1),
  )
  expect(shipMove(mixed, rules, 'south')).toEqual(target('galleon', 1))
  expect(navySettingMoves(mixed, rules, 'south')).toEqual([])
})

test('a galleon target it cannot build, taken with the port, does not stop its shipbuilding', () => {
  const two = apply(navy(['caravel', 'caravel']), target('caravel', 2))
  const targets = { ...two.navy.targets, c: { ...two.navy.targets.c!, galleon: 1 } }
  const inherited = { ...two, navy: { ...two.navy, targets } }
  expect(shipMove(inherited, rules, 'south')).toEqual(target('carrack', 1))
})

test('over its budget, or short of gold, it orders no ship', () => {
  // Income 20: a budget of 2, spent 1 on two caravels; a carrack's 1.5 would pass it.
  const poor = apply(navy(['caravel', 'caravel'], 20), target('caravel', 2))
  expect(shipMove(poor, rules, 'south')).toBeNull()
  // Gold 10 doesn't pay a carrack's 60.
  const broke = apply(navy(['caravel', 'caravel'], 100, 10), target('caravel', 2))
  expect(shipMove(broke, rules, 'south')).toBeNull()
})

/** South wanting `carracks` beside its two caravels, its navy having saved `saved` and the others 600. */
const saving = (saved: number, carracks = 0) => {
  // Nothing is free: the others saved all the rest.
  const s = apply(navy(['caravel', 'caravel'], 100, saved + 600), target('caravel', 2))
  const south = s.countries.south!
  const savings = {
    shares: rules.ai.profiles.find((p) => p.id === 'southern')!.priorities,
    saved: { army: fixed(200), navy: fixed(saved), building: fixed(200), trade: fixed(200) },
    counted: { army: 0, navy: 0, building: 0, trade: 0 },
  }
  const t = { ...s, countries: { ...s.countries, south: { ...south, savings } } }
  return carracks === 0 ? t : apply(t, target('carrack', carracks))
}

test('a warship is paid from the navy’s savings', () => {
  const cost = orderCost(rules, 'south', 'carrack', true).gold / 1e6
  expect(shipMove(saving(cost), rules, 'south')).toEqual(target('carrack', 1))
  expect(shipMove(saving(cost - 1), rules, 'south')).toBeNull()
})

test('a replacement is paid from the navy’s savings too, but the player’s from its treasury', () => {
  const cost = orderCost(rules, 'south', 'carrack', true).gold / 1e6
  const ordered = (s: GameState) => replacementsDay(s, rules).navy.orders.length
  expect(ordered(saving(cost, 1))).toBe(1)
  expect(ordered(saving(cost - 1, 1))).toBe(0)
  const south = { ...saving(cost - 1, 1).countries.south!, savings: null }
  const played = saving(cost - 1, 1)
  expect(ordered({ ...played, player: 'south', countries: { ...played.countries, south } })).toBe(1)
})

test('it hires the best admiral it can afford for its largest fleet, and assigns an idle one first', () => {
  const s = navy(['caravel', 'caravel'])
  const offered = withAdmirals(
    s,
    [],
    [admiral('a-1', 1, 2), admiral('a-2', 4, 3), admiral('a-3', 2, 5)],
  )
  expect(admiralMove(offered, rules, 'south')).toEqual({ type: 'hireAdmiral', candidate: 'a-2' })
  const fleet = fleetsOf(s, 'south')[0]!
  const idle = withAdmirals(offered, [admiral('a-9', 1, 1)])
  expect(admiralMove(idle, rules, 'south')).toEqual({
    type: 'assignAdmiral',
    admiral: 'a-9',
    fleet: fleet.id,
  })
  // Led already: nothing to do. Too poor for the salary: nothing either.
  const led = withFleets(idle, { [fleet.id]: { ...fleet, admiral: 'a-9' } })
  expect(admiralMove(led, rules, 'south')).toBeNull()
  expect(admiralMove(earning(offered, 'south', 20), rules, 'south')).toBeNull()
})

test('in debt over its navy budget it stops replacements, dismisses idle admirals and sheds docked warships, costliest first', () => {
  let s = navy(['galley', 'carrack', 'caravel'], 3)
  s = apply(apply(apply(s, target('caravel', 1)), target('carrack', 1)), target('galley', 1))
  s = withAdmirals(setStock(s, 'south', 'gold', -fixed(5)), [admiral('a-1', 1, 1)])
  const fleet = fleetsOf(s, 'south')[0]!
  const ship = (type: ShipType) => fleet.ships.find((x) => x.type === type)!.id
  // Budget 0.3 against 2.4 for ships and 1 for the admiral: everything goes.
  expect(navyCrisisMoves(s, rules, 'south')).toEqual([
    target('caravel', 0),
    target('carrack', 0),
    target('galley', 0),
    { type: 'dismissAdmiral', admiral: 'a-1' },
    { type: 'decommissionShip', fleet: fleet.id, ship: ship('carrack') },
    { type: 'decommissionShip', fleet: fleet.id, ship: ship('caravel') },
    { type: 'scrapShip', fleet: fleet.id, ship: ship('galley') },
  ])
  // Out of debt with gold to carry it: no crisis.
  expect(navyCrisisMoves(setStock(s, 'south', 'gold', fixed(1000)), rules, 'south')).toEqual([])
})

test('in the crisis a fleet at sea sails home, so a later think can shed it', () => {
  let s = navy([], 3)
  s = addFleet(s, rules, 'fleet-7', 'south', 'south_sea', ['carrack'], 'c')
  s = setStock(s, 'south', 'gold', -fixed(5))
  expect(navyCrisisMoves(s, rules, 'south')).toEqual([
    { type: 'moveFleet', fleet: 'fleet-7', to: 'c' },
  ])
})

test('still over its budget, the crisis dismisses the admirals leading its fleets, costliest first', () => {
  let s = navy([], 3)
  s = addFleet(s, rules, 'fleet-7', 'south', 'south_sea', ['carrack'], 'c')
  s = withAdmirals(setStock(s, 'south', 'gold', -fixed(5)), [admiral('a-1', 6, 6)])
  s = withFleets(s, { 'fleet-7': { ...s.navy.fleets['fleet-7']!, admiral: 'a-1' } })
  expect(navyCrisisMoves(s, rules, 'south')).toEqual([
    { type: 'dismissAdmiral', admiral: 'a-1' },
    { type: 'moveFleet', fleet: 'fleet-7', to: 'c' },
  ])
})

test('in the crisis a fleet whose port is lost sails for the nearest port it may dock at', () => {
  // North's e has a military port; south's c has lost its own.
  const lane = withSeaLane()
  let s = newGame(lane, 1, 'north', { ai: true })
  s = earning(setStock(s, 'south', 'gold', -fixed(5)), 'south', 3)
  s = addFleet(s, lane, 'fleet-7', 'south', 'south_sea', ['carrack'], 'c')
  s = withBuildings(s, 'c', [])
  // With nowhere to dock, it stays.
  expect(navyCrisisMoves(s, lane, 'south')).toEqual([])
  // Allied with north, it docks at e.
  const allied = withTreaty(s, treaty('alliance', 'south', 'north', s.day))
  expect(navyCrisisMoves(allied, lane, 'south')).toEqual([
    { type: 'moveFleet', fleet: 'fleet-7', to: 'e' },
  ])
})

test('the budget is a share of income', () => {
  expect(navyBudget(navy([], 50), rules, 'south')).toBe(percent(10) * 50)
})

test('a port that lost its military port or shipyard rebuilds it, gold allowing', () => {
  const lost = (kept: string[], gold = 1000) =>
    withBuildings(navy([], 100, gold), 'c', ['trading_port', ...kept])
  expect(homePort(lost(['shipyard']), rules, 'south')).toBeNull()
  expect(portMove(lost(['shipyard']), rules, 'south')).toEqual({
    type: 'build',
    province: 'c',
    building: 'military_port',
  })
  expect(portMove(lost(['military_port']), rules, 'south')).toEqual({
    type: 'build',
    province: 'c',
    building: 'shipyard',
  })
  // With its home port whole, or neither half left, nothing.
  expect(portMove(navy([]), rules, 'south')).toBeNull()
  expect(portMove(lost([]), rules, 'south')).toBeNull()
  // Its reserve doesn't hold it back: its navy is idle without the port. Short of the 120 it costs, nothing.
  const billed = (s: GameState): GameState => {
    const last = s.countries.south!.lastMonth!
    const lastMonth = { ...last, gold: { ...last.gold, upkeep: -fixed(10) } }
    return { ...s, countries: { ...s.countries, south: { ...s.countries.south!, lastMonth } } }
  }
  expect(portMove(billed(lost(['shipyard'], 150)), rules, 'south')).not.toBeNull()
  expect(portMove(billed(lost(['shipyard'], 110)), rules, 'south')).toBeNull()
  // Its think starts the rebuilding.
  const after = think(lost(['shipyard']), rules, 'south')
  expect(after.provinces.c!.construction).toMatchObject({ building: 'military_port' })
})
