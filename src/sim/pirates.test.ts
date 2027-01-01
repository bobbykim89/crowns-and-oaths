import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { fromDayNumber } from './calendar'
import { fixed, ONE, percent, ratio, roundDiv } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { navalBattleDay } from './naval-battles'
import { maxFleetMorale, PIRATES, type NavalBattle } from './navy'
import { navyDay, rangeDay } from './navy-day'
import {
  addPirateFleet,
  cargoLoss,
  navalHostile,
  pirateWaters,
  piratesLeaveDay,
  spawnChance,
  sinkCargoDay,
  spawnPiratesDay,
} from './pirates'
import { operationZones } from './operations'
import type { Route } from './trade'
import {
  addFleet,
  setStock,
  withLanding,
  withSeaLane,
  withWar,
  middlemanWorld,
  twoSeaMiddlemanRules,
  withMiddleman,
} from './test-rules'

const rules = withSeaLane()

function start(): GameState {
  return newGame(rules, 1, 'north')
}

/** The pirate fleet in `state` (the only one). */
function pirates(state: GameState) {
  return Object.values(state.navy.fleets).find((f) => f.country === PIRATES)
}

function days(state: GameState, n: number): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = { ...navyDay(s, rules), day: s.day + 1 }
  return s
}

const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice') as unknown as Record<
    string,
    unknown
  >[]

test('a pirate fleet has galleys in a coastal zone and caravels in a deep one', () => {
  const coastal = pirates(addPirateFleet(start(), rules, 'north_sea', 3))!
  expect(coastal.ships.map((x) => x.type)).toEqual(['galley', 'galley', 'galley'])
  expect(coastal).toMatchObject({
    country: PIRATES,
    place: 'north_sea',
    docked: false,
    station: 'north_sea',
  })
  const deep = pirates(addPirateFleet(start(), rules, 'north_deep', 2))!
  expect(deep.ships.map((x) => x.type)).toEqual(['caravel', 'caravel'])
})

test('pirate morale is 1.5 a ship on the morale scale', () => {
  const fleet = pirates(addPirateFleet(start(), rules, 'north_sea', 2))!
  expect(maxFleetMorale(rules, fleet)).toBe(fixed(15))
  expect(fleet.morale).toBe(fixed(15))
})

test("pirates fight every country's fleets", () => {
  const s = start()
  expect(navalHostile(s, PIRATES, 'north')).toBe(true)
  expect(navalHostile(s, 'north', PIRATES)).toBe(true)
  expect(navalHostile(s, PIRATES, 'south')).toBe(true)
  expect(navalHostile(s, PIRATES, PIRATES)).toBe(false)
  expect(navalHostile(s, 'north', 'south')).toBe(false)
  expect(navalHostile(withWar(s, ['north'], ['south']), 'north', 'south')).toBe(true)
})

test("pirates fight an AI country's fleet they meet", () => {
  let s = addFleet(start(), rules, 'fleet-1', 'south', 'north_sea', ['caravel'], 'c')
  s = addPirateFleet(s, rules, 'north_sea', 2)
  expect(Object.values(days(s, 1).navy.battles).map((b) => b.zone)).toEqual(['north_sea'])
})

test('a player fleet meeting pirates starts a battle', () => {
  let s = addFleet(start(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addPirateFleet(s, rules, 'north_sea', 2)
  const battles = Object.values(days(s, 1).navy.battles)
  expect(battles).toHaveLength(1)
  expect(battles[0]!.zone).toBe('north_sea')
})

test('beaten pirates are sunk, never retreat', () => {
  let s = addFleet(start(), rules, 'fleet-1', 'north', 'north_sea', Array(5).fill('caravel'))
  s = addPirateFleet(s, rules, 'north_sea', 2)
  const pirate = pirates(s)!
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, [pirate.id]: { ...pirate, morale: fixed(1) } },
    },
  }
  const battle: NavalBattle = {
    id: 'naval-battle-1',
    zone: 'north_sea',
    day: 5,
    attacker: {
      fleets: ['fleet-1'],
      startHull: fixed(100),
      lostHull: 0,
      sunk: 0,
      brought: { north: 1 },
    },
    defender: {
      fleets: [pirate.id],
      startHull: fixed(50),
      lostHull: 0,
      sunk: 0,
      brought: { [PIRATES]: 1 },
    },
    joining: [],
    last: null,
  }
  s = { ...s, navy: { ...s.navy, battles: { [battle.id]: battle } } }
  const after = navalBattleDay(s, rules, new Set())
  expect(after.navy.battles).toEqual({})
  expect(pirates(after)).toBeUndefined()
  expect(notices(after)).toContainEqual(
    expect.objectContaining({
      notice: 'navalBattle',
      won: true,
      enemy: PIRATES,
      loserFate: 'sunk',
    }),
  )
})

test('pirates keep no supplies', () => {
  let s = addPirateFleet(start(), rules, 'north_deep', 2)
  for (let i = 0; i < 100; i++) s = rangeDay(s, rules)
  expect(pirates(s)!.daysAway).toBe(0)
})

test('pirates leave after six months, but not in the middle of a battle', () => {
  const s = addPirateFleet(start(), rules, 'north_sea', 2)
  const id = pirates(s)!.id
  const leaves = s.day + monthsToDays(rules, 6)
  expect(s.navy.pirates[id]).toEqual({ leaves })
  expect(pirates(piratesLeaveDay({ ...s, day: leaves - 1 }))).toBeDefined()
  const gone = piratesLeaveDay({ ...s, day: leaves })
  expect(pirates(gone)).toBeUndefined()
  expect(gone.navy.pirates).toEqual({})
  let fighting = addFleet(s, rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  fighting = navalBattleDay(fighting, rules, new Set())
  expect(Object.keys(fighting.navy.battles)).toHaveLength(1)
  expect(pirates(piratesLeaveDay({ ...fighting, day: leaves }))).toBeDefined()
})

// Appearing.

/** The lane's rules with the pirates' spawn chance at `chance` (a ratio). */
function chanceRules(chance: number): GameRules {
  return withSeaLane((r) => {
    r.navy = { ...r.navy, pirates: { ...r.navy.pirates, spawnChance: chance } }
  })
}

/** North with a food route to south by sea, on the next 1st, under `r`. */
function routed(r: GameRules = rules, seed = 1): GameState {
  let s = setStock(newGame(r, seed, 'north'), 'north', 'gold', fixed(1000))
  const opened = applyCommand(s, r, 'north', {
    type: 'openRoute',
    partner: 'south',
    good: 'food',
    direction: 'sell',
  })
  if (!opened.ok) throw new Error(opened.refusal.reason)
  s = opened.state
  while (fromDayNumber(r.calendar, s.day).day !== 1) s = { ...s, day: s.day + 1 }
  return s
}

const pirateFleets = (s: GameState) =>
  Object.values(s.navy.fleets).filter((f) => f.country === PIRATES)

test("pirate waters are the zones of every country's sea routes that move something", () => {
  const s = routed()
  expect(pirateWaters(s, rules)).toEqual([
    { zone: 'north_sea', owners: ['north'] },
    { zone: 'north_deep', owners: ['north'] },
    { zone: 'south_sea', owners: ['north'] },
  ])
  const stopped = {
    ...s,
    trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, stopped: true })) },
  }
  expect(pirateWaters(stopped, rules)).toEqual([])
})

test('pirates and a convoy find a route that lands at a friendly port', () => {
  const landing = withLanding()
  let s = routed(landing)
  expect(pirateWaters(s, landing)).toEqual([{ zone: 'north_sea', owners: ['north'] }])
  s = addFleet(s, landing, 'fleet-9', 'north', 'north_sea', ['caravel'], 'e')
  const guarded = applyCommand(s, landing, 'north', {
    type: 'startConvoy',
    fleet: 'fleet-9',
    route: s.trade.routes[0]!.id,
  })
  if (!guarded.ok) throw new Error(guarded.refusal.reason)
  const [convoy] = Object.values(guarded.state.navy.operations)
  expect(operationZones(guarded.state, landing, convoy!)).toEqual(['north_sea'])
})

test('pirates roll only on the 1st', () => {
  const sure = chanceRules(ONE)
  const s = routed(sure)
  expect(pirateFleets(spawnPiratesDay({ ...s, day: s.day + 1 }, sure))).toHaveLength(0)
  expect(pirateFleets(spawnPiratesDay(s, sure))).toHaveLength(1)
})

test('the chance falls with dominance: 5% at 0, 2.5% at 25, none at 50', () => {
  expect(spawnChance(rules, 0)).toBe(percent(5))
  expect(spawnChance(rules, fixed(25))).toBe(percent(2.5))
  expect(spawnChance(rules, fixed(50))).toBe(0)
  expect(spawnChance(rules, fixed(80))).toBe(0)
})

test('one pirate fleet per 10 zones of a body of water, at least one, one per zone', () => {
  const sure = chanceRules(ONE)
  const s = spawnPiratesDay(routed(sure), sure)
  expect(pirateFleets(s).map((f) => f.place)).toEqual(['north_sea'])
  // Next month the cap is still full.
  let later = { ...s, day: s.day + 1 }
  while (fromDayNumber(sure.calendar, later.day).day !== 1) later = { ...later, day: later.day + 1 }
  expect(pirateFleets(spawnPiratesDay(later, sure))).toHaveLength(1)
})

test('no pirates where dominance is 50 or more', () => {
  const sure = chanceRules(ONE)
  const s = routed(sure)
  const held = {
    ...s,
    navy: { ...s.navy, dominance: { north: { north_sea: fixed(50), north_deep: fixed(60) } } },
  }
  expect(pirateFleets(spawnPiratesDay(held, sure)).map((f) => f.place)).toEqual(['south_sea'])
})

test("a pirate fleet's size comes from a die: 1-2 two ships, 3-4 three, 5-6 four", () => {
  const sure = chanceRules(ONE)
  const sizes = new Set<number>()
  for (let seed = 1; seed <= 30; seed++) {
    const fleet = pirateFleets(spawnPiratesDay(routed(sure, seed), sure))[0]!
    sizes.add(fleet.ships.length)
  }
  expect([...sizes].sort()).toEqual([2, 3, 4])
})

test("pirates spawn beside another country's standing fleet", () => {
  const sure = chanceRules(ONE)
  const s = addFleet(routed(sure), sure, 'fleet-1', 'south', 'north_sea', ['caravel'], 'c')
  expect(pirateFleets(spawnPiratesDay(s, sure)).map((f) => f.place)).toEqual(['north_sea'])
})

test('the player hears where pirates appeared', () => {
  const sure = chanceRules(ONE)
  const s = spawnPiratesDay(routed(sure), sure)
  expect(notices(s)).toContainEqual(
    expect.objectContaining({
      notice: 'piratesAppeared',
      zone: 'north_sea',
      ships: pirateFleets(s)[0]!.ships.length,
    }),
  )
})

test('the same seed gives the same pirates', () => {
  const half = chanceRules(percent(50))
  for (const seed of [1, 2, 3]) {
    const a = spawnPiratesDay(routed(half, seed), half)
    const b = spawnPiratesDay(routed(half, seed), half)
    expect(a.navy.fleets).toEqual(b.navy.fleets)
    expect(a.dice).toEqual(b.dice)
  }
})

/** South (an AI) with a food route to north by sea and north with none, on the next 1st, under `r`. */
function southRouted(r: GameRules = rules): GameState {
  let s = setStock(newGame(r, 1, 'north'), 'south', 'gold', fixed(1000))
  s = setStock(s, 'south', 'food', fixed(100_000))
  const opened = applyCommand(s, r, 'south', {
    type: 'openRoute',
    partner: 'north',
    good: 'food',
    direction: 'sell',
  })
  if (!opened.ok) throw new Error(opened.refusal.reason)
  s = opened.state
  while (fromDayNumber(r.calendar, s.day).day !== 1) s = { ...s, day: s.day + 1 }
  return s
}

test("pirates roll on an AI country's sea routes; the player doesn't hear of them", () => {
  const sure = chanceRules(ONE)
  const s = spawnPiratesDay(southRouted(sure), sure)
  expect(pirateFleets(s).map((f) => f.place)).toEqual(['north_sea'])
  expect(notices(s).filter((n) => n.notice === 'piratesAppeared')).toEqual([])
})

test("a zone crossed by several countries' routes rolls by the highest dominance there", () => {
  const sure = chanceRules(ONE)
  let s = southRouted(sure)
  const north = routed(sure)
  s = { ...s, trade: { ...s.trade, routes: [...s.trade.routes, ...north.trade.routes] } }
  expect(pirateWaters(s, sure)[0]).toEqual({ zone: 'north_sea', owners: ['south', 'north'] })
  const held = {
    ...s,
    navy: {
      ...s.navy,
      dominance: {
        north: { north_sea: fixed(60), north_deep: fixed(60), south_sea: fixed(60) },
        south: { north_sea: fixed(10), north_deep: fixed(10), south_sea: fixed(10) },
      },
    },
  }
  expect(pirateFleets(spawnPiratesDay(held, sure))).toEqual([])
})

// Sinking cargo.

/** `routed()` on the next day divisible by 7, its route at 2 merchants and relationship 100 (30 gold a month, need 6), with `caravel` and `carrack` cargo ships and `edit` applied to the route. */
function sinking(caravel: number, carrack = 0, edit: Partial<Route> = {}): GameState {
  let s = routed()
  while (s.day % 7 !== 0) s = { ...s, day: s.day + 1 }
  const routes = s.trade.routes.map(
    (r) => ({ ...r, merchants: 2, relationship: fixed(100), ...edit }) as Route,
  )
  return {
    ...s,
    trade: { ...s.trade, routes },
    navy: { ...s.navy, merchant: { ...s.navy.merchant, north: { caravel, carrack, galleon: 0 } } },
  }
}

const merchant = (s: GameState) => s.navy.merchant.north!
const line = (s: GameState, stock: 'gold' | 'food' | 'goods', name: string) =>
  (s.countries.north!.month[stock] as Record<string, number>)[name] ?? 0
/** A week of the 30-gold route over its need of 6, × `cargo`. */
const weekShare = (cargo = 1) => roundDiv(roundDiv(fixed(30) * 7, 30) * cargo, 6)

test('three pirate ships sink two cargo ships a week', () => {
  const s = addPirateFleet(sinking(4), rules, 'north_deep', 3)
  expect(merchant(sinkCargoDay(s, rules))).toEqual({ caravel: 2, carrack: 0, galleon: 0 })
  expect(merchant(sinkCargoDay({ ...s, day: s.day + 1 }, rules))).toEqual({
    caravel: 4,
    carrack: 0,
    galleon: 0,
  })
})

test("a sunk ship on a buy route loses its share of a week of the route's value as gold", () => {
  const s = addPirateFleet(sinking(4, 0, { direction: 'buy' }), rules, 'north_deep', 2)
  const after = sinkCargoDay(s, rules)
  expect(line(after, 'gold', 'pirates')).toBe(-weekShare())
  expect(after.countries.north!.stock.gold).toBe(s.countries.north!.stock.gold - weekShare())
  const route = after.trade.routes[0]!
  expect(cargoLoss(s, rules, route, 2)).toEqual({ stock: 'gold', amount: weekShare(2) })
})

test('a sunk ship on a sell route loses the goods it carried', () => {
  let s = sinking(4, 0, { good: 'goods', direction: 'sell' } as Partial<Route>)
  s = setStock(s, 'north', 'goods', fixed(100))
  s = addPirateFleet(s, rules, 'north_deep', 2)
  const units = ratio(weekShare(), rules.trade.values.goods)
  const after = sinkCargoDay(s, rules)
  expect(line(after, 'goods', 'pirates')).toBe(-units)
  expect(after.countries.north!.stock.goods).toBe(fixed(100) - units)
})

test('a luxury sell route loses gold', () => {
  const s = addPirateFleet(
    sinking(4, 0, { good: 'luxuries', direction: 'sell' } as Partial<Route>),
    rules,
    'north_deep',
    2,
  )
  expect(line(sinkCargoDay(s, rules), 'gold', 'pirates')).toBe(-weekShare())
})

test('pirates sink caravels, then carracks, then galleons', () => {
  const s0 = sinking(0)
  const merchant = { ...s0.navy.merchant, north: { caravel: 0, carrack: 1, galleon: 1 } }
  const s = addPirateFleet({ ...s0, navy: { ...s0.navy, merchant } }, rules, 'north_deep', 6)
  expect(merchant0(sinkCargoDay(s, rules))).toEqual({ caravel: 0, carrack: 0, galleon: 0 })
})
const merchant0 = (s: GameState) => s.navy.merchant.north!

test('caravels sink before carracks', () => {
  const s = addPirateFleet(sinking(1, 2), rules, 'north_deep', 4)
  const after = sinkCargoDay(s, rules)
  expect(merchant(after)).toEqual({ caravel: 0, carrack: 1, galleon: 0 })
  // One caravel (cargo 1) and one carrack (cargo 2) of the sell route's food.
  expect(line(after, 'food', 'pirates')).toBe(
    -ratio(weekShare(1), rules.trade.values.food) - ratio(weekShare(2), rules.trade.values.food),
  )
})

test('with no cargo ships left pirates sink nothing', () => {
  const s = addPirateFleet(sinking(0), rules, 'north_deep', 4)
  const after = sinkCargoDay(s, rules)
  expect(merchant(after)).toEqual({ caravel: 0, carrack: 0, galleon: 0 })
  expect(notices(after).filter((n) => n.notice === 'piratesSank')).toEqual([])
})

test('pirates in a battle sink nothing', () => {
  let s = addPirateFleet(sinking(4), rules, 'north_deep', 2)
  s = addFleet(s, rules, 'fleet-1', 'north', 'north_deep', ['caravel'])
  s = navalBattleDay(s, rules, new Set())
  expect(Object.keys(s.navy.battles)).toHaveLength(1)
  expect(merchant(sinkCargoDay(s, rules))).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
})

test('the most valuable route crossing the zone is hit', () => {
  let s = sinking(4, 0, { relationship: fixed(20) })
  const food = s.trade.routes[0]!
  const goods = {
    ...food,
    id: 'route-9',
    good: 'goods',
    direction: 'buy',
    relationship: fixed(100),
  } as Route
  s = { ...s, trade: { ...s.trade, routes: [food, goods] } }
  s = addPirateFleet(s, rules, 'north_deep', 2)
  const after = sinkCargoDay(s, rules)
  expect(line(after, 'gold', 'pirates')).toBeLessThan(0)
  expect(line(after, 'food', 'pirates')).toBe(0)
})

test('one notice a week names the zone where most sank', () => {
  let s = addPirateFleet(sinking(10), rules, 'north_sea', 2)
  s = addPirateFleet(s, rules, 'south_sea', 4)
  const after = sinkCargoDay(s, rules)
  const sank = notices(after).filter((n) => n.notice === 'piratesSank')
  expect(sank).toEqual([
    expect.objectContaining({ notice: 'piratesSank', zone: 'south_sea', ships: 3 }),
  ])
})

test('pirates sink the cargo of the route with the most capacity through their zone, whoever owns it', () => {
  let s = southRouted()
  while (s.day % 7 !== 0) s = { ...s, day: s.day + 1 }
  const routes = s.trade.routes.map(
    (r) => ({ ...r, merchants: 2, relationship: fixed(100) }) as Route,
  )
  s = {
    ...s,
    trade: { ...s.trade, routes },
    navy: {
      ...s.navy,
      merchant: { ...s.navy.merchant, south: { caravel: 4, carrack: 0, galleon: 0 } },
    },
  }
  const after = sinkCargoDay(addPirateFleet(s, rules, 'north_deep', 2), rules)
  expect(after.navy.merchant.south).toEqual({ caravel: 3, carrack: 0, galleon: 0 })
  expect((after.countries.south!.month.food as Record<string, number>).pirates).toBeLessThan(0)
  expect(notices(after).filter((n) => n.notice === 'piratesSank')).toEqual([])
})

test("cargo ships pirates sink count in their owner's record", () => {
  const s = sinkCargoDay(addPirateFleet(sinking(4), rules, 'north_deep', 3), rules)
  expect(s.records.north!.ships.cargoLost).toBe(2)
  expect(s.records.north!.ships.lost).toBe(0)
})

// Middleman routes (Phase 20b): north between south, over the deep, and east on the north sea.
const ends = twoSeaMiddlemanRules()
const between = (): GameState => {
  const s = withMiddleman(middlemanWorld(ends, 'north'), ['north', 'south', 'east'])
  const merchant = { ...s.navy.merchant, north: { caravel: 4, carrack: 0, galleon: 0 } }
  return { ...s, day: s.day - (s.day % 7), navy: { ...s.navy, merchant } }
}

test('pirates find a middleman route at either end', () => {
  expect(pirateWaters(between(), ends)).toEqual([
    { zone: 'north_sea', owners: ['north'] },
    { zone: 'north_deep', owners: ['north'] },
    { zone: 'south_sea', owners: ['north'] },
  ])
  for (const zone of ['north_sea', 'south_sea']) {
    const s = addPirateFleet(between(), ends, zone, 2)
    expect(merchant(sinkCargoDay(s, ends)).caravel, zone).toBe(3)
  }
})

test('a ship sunk on a middleman route loses its share of a week in gold', () => {
  const s = addPirateFleet(between(), ends, 'south_sea', 2)
  const after = sinkCargoDay(s, ends)
  // A week of 30 gold a month over its need of 12.
  const share = roundDiv(roundDiv(fixed(30) * 7, 30), 12)
  expect(cargoLoss(s, ends, s.trade.routes[0]!, 1)).toEqual({ stock: 'gold', amount: share })
  expect(after.countries.north!.stock.gold).toBe(s.countries.north!.stock.gold - share)
  expect(after.countries.north!.stock.minerals).toBe(s.countries.north!.stock.minerals)
})
