import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { fromDayNumber } from './calendar'
import { fixed, ONE, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { navalBattleDay } from './naval-battles'
import { maxFleetMorale, PIRATES, type NavalBattle } from './navy'
import { navyDay, rangeDay } from './navy-day'
import {
  addPirateFleet,
  navalHostile,
  pirateWaters,
  piratesLeaveDay,
  spawnChance,
  spawnPiratesDay,
} from './pirates'
import { addFleet, setStock, withSeaLane, withWar } from './test-rules'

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

test('pirates fight the player and nobody else', () => {
  const s = start()
  expect(navalHostile(s, PIRATES, 'north')).toBe(true)
  expect(navalHostile(s, 'north', PIRATES)).toBe(true)
  expect(navalHostile(s, PIRATES, 'south')).toBe(false)
  expect(navalHostile(s, PIRATES, PIRATES)).toBe(false)
  expect(navalHostile(s, 'north', 'south')).toBe(false)
  expect(navalHostile(withWar(s, ['north'], ['south']), 'north', 'south')).toBe(true)
})

test("pirates ignore other countries' fleets", () => {
  let s = addFleet(start(), rules, 'fleet-1', 'south', 'north_sea', ['caravel'], 'c')
  s = addPirateFleet(s, rules, 'north_sea', 2)
  expect(days(s, 3).navy.battles).toEqual({})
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
    attacker: { fleets: ['fleet-1'], startHull: fixed(100), lostHull: 0, sunk: 0 },
    defender: { fleets: [pirate.id], startHull: fixed(50), lostHull: 0, sunk: 0 },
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

test("pirate waters are the zones of the player's sea routes that move something", () => {
  const s = routed()
  expect(pirateWaters(s, rules)).toEqual(['north_sea', 'north_deep', 'south_sea'])
  const stopped = {
    ...s,
    trade: { ...s.trade, routes: s.trade.routes.map((r) => ({ ...r, stopped: true })) },
  }
  expect(pirateWaters(stopped, rules)).toEqual([])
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
    navy: { ...s.navy, dominance: { north_sea: fixed(50), north_deep: fixed(60) } },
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
