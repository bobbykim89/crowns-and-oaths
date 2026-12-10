import { expect, test } from 'vitest'
import { dominanceDay, dominanceOf, navalPower } from './dominance'
import { fixed, ONE } from './fixed'
import { newGame, type GameState } from './game'
import type { Fleet } from './navy'
import { addFleet, withSeaLane, withWar } from './test-rules'

const rules = withSeaLane()

function start(): GameState {
  return newGame(rules, 1, 'north')
}

function withDominance(state: GameState, zone: string, points: number): GameState {
  return {
    ...state,
    navy: { ...state.navy, dominance: { ...state.navy.dominance, [zone]: fixed(points) } },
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
  expect(dominanceOf(days(s, 1), 'north_sea')).toBe(fixed(5))
  expect(dominanceOf(days(s, 2), 'north_sea')).toBe(fixed(10))
  expect(dominanceOf(days(s, 20), 'north_sea')).toBe(100 * ONE)
  expect(dominanceOf(days(s, 25), 'north_sea')).toBe(100 * ONE)
})

test("with a hostile fleet the target is the player's share of power", () => {
  let s = withWar(start(), ['north'], ['south'])
  s = addFleet(s, rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  expect(dominanceOf(days(withDominance(s, 'north_sea', 48), 1), 'north_sea')).toBe(fixed(50))
  expect(dominanceOf(days(withDominance(s, 'north_sea', 60), 1), 'north_sea')).toBe(fixed(55))
})

test('dominance falls 2 a day with no player fleet', () => {
  const s = withDominance(start(), 'north_sea', 30)
  expect(dominanceOf(days(s, 1), 'north_sea')).toBe(fixed(28))
  expect(dominanceOf(days(s, 3), 'north_sea')).toBe(fixed(24))
})

test('dominance falls faster with hostile ships and stops at 0', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withDominance(s, 'north_sea', 7)
  expect(dominanceOf(days(s, 1), 'north_sea')).toBe(fixed(2))
  const gone = days(s, 2)
  expect(dominanceOf(gone, 'north_sea')).toBe(0)
  expect(gone.navy.dominance).not.toHaveProperty('north_sea')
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
