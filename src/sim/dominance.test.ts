import { expect, test } from 'vitest'
import { dominanceDay, dominanceOf, navalPower } from './dominance'
import { fixed, mul, ONE, ratio } from './fixed'
import { newGame, type GameState } from './game'
import type { Fleet } from './navy'
import { addFleet, withSeaLane, withWar } from './test-rules'

const rules = withSeaLane()

function start(): GameState {
  return newGame(rules, 1, 'north')
}

function withDominance(
  state: GameState,
  zone: string,
  points: number,
  country = 'north',
): GameState {
  const own = { ...state.navy.dominance[country], [zone]: fixed(points) }
  return {
    ...state,
    navy: { ...state.navy, dominance: { ...state.navy.dominance, [country]: own } },
  }
}

function days(state: GameState, n: number): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = dominanceDay(s, rules)
  return s
}

test('naval power sums attack with terrain and hull', () => {
  let s = addFleet(start(), rules, 'fleet-1', 'north', 'north_deep', ['carrack', 'caravel'])
  const fleet = s.navy.fleets['fleet-1']!
  const half: Fleet = {
    ...fleet,
    ships: fleet.ships.map((x) => (x.type === 'carrack' ? { ...x, hull: x.hull / 2 } : x)),
  }
  s = { ...s, navy: { ...s.navy, fleets: { ...s.navy.fleets, 'fleet-1': half } } }
  // 8 × 1.1 × 0.5 + 3 × 1 × 1 = 7.4
  expect(navalPower(rules, [s.navy.fleets['fleet-1']!], 'north_deep')).toBe(fixed(7.4))
})

test("dominance rises 5 a day toward the player's share and stops there", () => {
  const s = addFleet(start(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  expect(dominanceOf(days(s, 1), 'north', 'north_sea')).toBe(fixed(5))
  expect(dominanceOf(days(s, 2), 'north', 'north_sea')).toBe(fixed(10))
  expect(dominanceOf(days(s, 20), 'north', 'north_sea')).toBe(100 * ONE)
  expect(dominanceOf(days(s, 25), 'north', 'north_sea')).toBe(100 * ONE)
})

test("with a hostile fleet the target is the player's share of power", () => {
  let s = withWar(start(), ['north'], ['south'])
  s = addFleet(s, rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  expect(dominanceOf(days(withDominance(s, 'north_sea', 48), 1), 'north', 'north_sea')).toBe(
    fixed(50),
  )
  expect(dominanceOf(days(withDominance(s, 'north_sea', 60), 1), 'north', 'north_sea')).toBe(
    fixed(55),
  )
})

test('dominance falls 2 a day with no player fleet', () => {
  const s = withDominance(start(), 'north_sea', 30)
  expect(dominanceOf(days(s, 1), 'north', 'north_sea')).toBe(fixed(28))
  expect(dominanceOf(days(s, 3), 'north', 'north_sea')).toBe(fixed(24))
})

test('dominance falls faster with hostile ships and stops at 0', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withDominance(s, 'north_sea', 7)
  expect(dominanceOf(days(s, 1), 'north', 'north_sea')).toBe(fixed(2))
  const gone = days(s, 2)
  expect(dominanceOf(gone, 'north', 'north_sea')).toBe(0)
  expect(gone.navy.dominance.north ?? {}).not.toHaveProperty('north_sea')
})

test('docked and retreating fleets hold no zone', () => {
  let s = addFleet(start(), rules, 'fleet-1', 'north', 'e', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'north', 'north_deep', ['caravel'], 'e', {
    retreating: true,
    path: ['north_sea'],
  })
  const after = days(s, 1)
  expect(after.navy.dominance).toEqual({})
})

test('every country with a fleet at sea gains dominance in its zone', () => {
  const s = addFleet(
    newGame(rules, 1, null),
    rules,
    'fleet-2',
    'south',
    'south_sea',
    ['caravel'],
    'c',
  )
  expect(dominanceOf(days(s, 1), 'south', 'south_sea')).toBe(fixed(5))
})

test('two countries at war in one zone each hold their own share', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = addFleet(s, rules, 'fleet-1', 'north', 'north_deep', ['carrack'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c')
  s = withDominance(withDominance(s, 'north_deep', 70), 'north_deep', 30, 'south')
  // North: 8 × 1.1 = 8.8 against 3, a share of about 74.6; south's about 25.4. Each moves 5 toward its own.
  const north = navalPower(rules, [s.navy.fleets['fleet-1']!], 'north_deep')
  const south = navalPower(rules, [s.navy.fleets['fleet-2']!], 'north_deep')
  const after = days(s, 1)
  expect(dominanceOf(after, 'north', 'north_deep')).toBe(
    mul(100 * ONE, ratio(north, north + south)),
  )
  expect(dominanceOf(after, 'south', 'north_deep')).toBe(
    mul(100 * ONE, ratio(south, north + south)),
  )
})

test('dominance is kept only where a country has sailed', () => {
  let s = addFleet(start(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = days(s, 1)
  const moved = s.navy.fleets['fleet-1']!
  s = { ...s, navy: { ...s.navy, fleets: { 'fleet-1': { ...moved, place: 'north_deep' } } } }
  s = days(s, 1)
  expect(Object.keys(s.navy.dominance.north ?? {}).sort()).toEqual(['north_deep', 'north_sea'])
  expect(s.navy.dominance.south).toBeUndefined()
})
