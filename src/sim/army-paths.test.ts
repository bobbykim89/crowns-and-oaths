import { expect, test } from 'vitest'
import { armyMobility, findPath, mayEnter, retreatTarget, stepDays } from './army-paths'
import { emptyLedger } from './economy-state'
import { fixed, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import type { Army, Regiment } from './military'
import {
  seironeRules,
  testRules,
  treaty,
  withProvince,
  withHeritage,
  withRules,
  withTreaty,
  withWar,
} from './test-rules'

const rules = testRules()
/** A new game with every province at infrastructure 1, so only the tests' own roads count. */
const game = (r: GameRules = rules): GameState => {
  const g = newGame(r, 1, 'north')
  const provinces = Object.fromEntries(
    Object.entries(g.provinces).map(([k, p]) => [k, { ...p, infrastructure: 1 }]),
  )
  return { ...g, provinces }
}

let next = 1
const regiment = (unit: string, soldiers = 1000): Regiment => ({
  id: `regiment-t${next++}`,
  unit,
  soldiers: fixed(soldiers),
  mercenary: null,
})
const army = (units: string[], province = 'a', country = 'north'): Army => ({
  id: 'army-t',
  country,
  number: 1,
  province,
  regiments: units.map((u) => regiment(u)),
  commander: null,
  morale: 0,
  path: [],
  progress: 0,
  retreating: false,
})
const withInfrastructure = (state: GameState, key: string, level: number): GameState => ({
  ...state,
  provinces: { ...state.provinces, [key]: { ...state.provinces[key]!, infrastructure: level } },
})
/** b is mountains, and knights lose half their mobility there. */
const mountainous = withRules((r) => {
  r.provinces.find((p) => p.key === 'b')!.terrain = 'mountains'
  const knight = r.military.units.find((u) => u.id === 'knight')!
  knight.terrain = { mountains: { attack: 0, defense: 0, mobility: percent(-50) } }
})

test('days to enter a province follow mobility and terrain', () => {
  const g = game(mountainous)
  expect(stepDays(g, mountainous, army(['spear']), 'a')).toBe(10)
  expect(stepDays(g, mountainous, army(['spear']), 'b')).toBe(20)
  expect(armyMobility(g, mountainous, army(['knight']), 'b')).toBe(fixed(2.5))
  expect(stepDays(g, mountainous, army(['knight']), 'b')).toBe(40)
  // Infrastructure 3 in the province entered: 50 ÷ (5 × 1.10) = 9.09, so 10.
  const roads = withInfrastructure(g, 'd', 3)
  expect(armyMobility(roads, mountainous, army(['spear']), 'd')).toBe(fixed(5.5))
  expect(stepDays(roads, mountainous, army(['spear']), 'd')).toBe(10)
  // Hills cost 1.5: 50 × 1.5 ÷ 5 = 15.
  expect(stepDays(game(), rules, army(['spear']), 'b')).toBe(15)
})

test('an army moves at its slowest regiment, sped by engineers', () => {
  const g = game()
  expect(armyMobility(g, rules, army(['spear', 'knight']), 'a')).toBe(fixed(5))
  expect(armyMobility(g, rules, army(['levy', 'knight']), 'a')).toBe(fixed(4))
  expect(stepDays(g, rules, army(['levy', 'knight']), 'a')).toBe(13)
  // Two engineers: +10%, on the slowest regiment (the engineers' own 4).
  const engineered = army(['spear', 'knight', 'engineer', 'engineer'])
  expect(armyMobility(g, rules, engineered, 'a')).toBe(fixed(4.4))
  expect(stepDays(g, rules, engineered, 'a')).toBe(12)
  // Six engineers stop at the +25% cap.
  const capped = army(['engineer', 'engineer', 'engineer', 'engineer', 'engineer', 'engineer'])
  expect(armyMobility(g, rules, capped, 'a')).toBe(fixed(5))
})

test('a food shortage slows an army: 5% for each 10% short', () => {
  /** North's last month 0..100% short of food. */
  const short = (g: GameState, share: number): GameState => {
    const north = g.countries.north!
    const ledger = emptyLedger()
    const month = {
      ...ledger,
      food: { ...ledger.food, eaten: fixed(-(100 - share)) },
      foodUnmet: fixed(share),
    }
    return { ...g, countries: { ...g.countries, north: { ...north, lastMonth: month } } }
  }
  expect(armyMobility(short(game(), 0), rules, army(['spear']), 'a')).toBe(fixed(5))
  // 25% short counts as 20%: −10%.
  expect(armyMobility(short(game(), 25), rules, army(['spear']), 'a')).toBe(fixed(4.5))
  expect(stepDays(short(game(), 25), rules, army(['spear']), 'a')).toBe(12)
  expect(armyMobility(short(game(), 100), rules, army(['spear']), 'a')).toBe(fixed(2.5))
})

test("coal speeds a burner's armies", () => {
  const seirone = seironeRules()
  const g = game(seirone)
  const north = g.countries.north!
  const met = {
    ...g,
    countries: {
      ...g.countries,
      north: {
        ...north,
        lastMonth: {
          ...emptyLedger(),
          coal: { ...emptyLedger().coal, burned: -fixed(1) },
          coalWanted: fixed(1),
        },
      },
    },
  }
  expect(armyMobility(met, seirone, army(['spear']), 'a')).toBe(fixed(5.5))
  // Not yet a month: met, so the same.
  expect(armyMobility(g, seirone, army(['spear']), 'a')).toBe(fixed(5.5))
  expect(armyMobility(g, rules, army(['spear']), 'a')).toBe(fixed(5))
})

test('the fastest path goes around slow ground', () => {
  // d and e become neighbours: a→b→e crosses b, a→d→e goes round it.
  const linked = (terrain: string) =>
    withRules((r) => {
      r.provinces.find((p) => p.key === 'b')!.terrain = terrain
      r.provinces.find((p) => p.key === 'd')!.neighbors.push('e')
      r.provinces.find((p) => p.key === 'e')!.neighbors.push('d')
    })
  const slow = linked('mountains')
  expect(findPath(game(slow), slow, army(['spear']), 'e')).toEqual({ path: ['d', 'e'], days: 20 })
  // Both 20 days: the tie goes to the province first in map order (b before d).
  const even = linked('plains')
  expect(findPath(game(even), even, army(['spear']), 'e')).toEqual({ path: ['b', 'e'], days: 20 })
  expect(findPath(game(), rules, army(['spear']), 'a')).toEqual({ path: [], days: 0 })
})

test("allies' and unowned land are open; other countries' closed", () => {
  const g = game()
  expect(mayEnter(g, rules, 'north', 'a')).toBe(true)
  expect(mayEnter(g, rules, 'north', 'd')).toBe(true)
  expect(mayEnter(g, rules, 'north', 'c')).toBe(false)
  expect(mayEnter(g, rules, 'north', 'nowhere')).toBe(false)
  expect(findPath(g, rules, army(['spear']), 'c')).toBeNull()
  const allied = withTreaty(g, treaty('alliance', 'south', 'north', g.day))
  expect(mayEnter(allied, rules, 'north', 'c')).toBe(true)
  expect(findPath(allied, rules, army(['spear']), 'c')).toEqual({
    path: ['d', 'c'],
    days: 10 + 13,
  })
  const federated = withRules((r) => {
    r.start.relations.federation = ['north', 'south']
  })
  expect(mayEnter(game(federated), federated, 'north', 'c')).toBe(true)
})

test("an army may march into the enemy's land at war, and not before", () => {
  const s = newGame(rules, 1, 'north')
  expect(mayEnter(s, rules, 'north', 'c')).toBe(false)
  expect(mayEnter(withWar(s, ['north'], ['south']), rules, 'north', 'c')).toBe(true)
  expect(mayEnter(withWar(s, ['north'], ['south']), rules, 'south', 'a')).toBe(true)
})

test('a beaten army retreats to land its side holds, not to an occupied province', () => {
  const s = withWar(newGame(rules, 1, 'north'), ['north'], ['south'])
  const army: Army = {
    id: 'army-1',
    country: 'north',
    number: 1,
    province: 'd',
    regiments: [],
    commander: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
  }
  expect(retreatTarget(s, rules, army, 'd')).toBe('a')
  // a held by south: the nearest land north holds is b, through a.
  expect(retreatTarget(withProvince(s, 'a', { occupier: 'south' }), rules, army, 'd')).toBe('b')
})

test('Explorers: terrain movement costs 10% less, never below plains', () => {
  // A spear at mobility 1, so the days are 50 × the terrain cost.
  const slow = (edit: (r: GameRules) => void = () => {}) =>
    withRules((r) => {
      r.military.units.find((u) => u.id === 'spear')!.mobility = fixed(1)
      edit(r)
    })
  const explorers = (r: GameRules) =>
    withHeritage(r, 'north', [{ stat: 'army.terrainCost', amount: percent(-10), regions: null }])
  const days = (r: GameRules, to: string) => stepDays(game(r), r, army(['spear']), to)
  // Hills 1.5: 75 days, and 1.35: ⌈67.5⌉ = 68.
  expect(days(slow(), 'b')).toBe(75)
  expect(days(explorers(slow()), 'b')).toBe(68)
  // Mountains 2: 100, and 1.8: 90.
  const mountains = slow((r) => {
    r.provinces.find((p) => p.key === 'b')!.terrain = 'mountains'
  })
  expect(days(mountains, 'b')).toBe(100)
  expect(days(explorers(mountains), 'b')).toBe(90)
  // Plains never go below plains; a terrain with no cost listed stays at 50 too.
  expect(days(explorers(slow()), 'a')).toBe(50)
  const unlisted = slow((r) => {
    r.provinces.find((p) => p.key === 'a')!.terrain = 'swamp'
  })
  expect(days(explorers(unlisted), 'a')).toBe(50)
})
