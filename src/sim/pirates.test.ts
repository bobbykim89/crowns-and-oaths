import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { navalBattleDay } from './naval-battles'
import { maxFleetMorale, PIRATES, type NavalBattle } from './navy'
import { navyDay, rangeDay } from './navy-day'
import { addPirateFleet, navalHostile, piratesLeaveDay } from './pirates'
import { addFleet, withSeaLane, withWar } from './test-rules'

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
