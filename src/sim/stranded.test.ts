import { expect, test } from 'vitest'
import { newGame, type GameRules, type GameState } from './game'
import { militaryDay } from './military-day'
import { isStranded } from './stranded'
import {
  addArmy,
  addBattle,
  onlyArmies,
  treaty,
  withSeaLane,
  withTreaty,
  withWar,
} from './test-rules'

// North holds a, b and e (a shore); south, its ally, holds c (a shore) and d. No land path joins the two.
const islands = (edit: (c: { neighbors: string[] }, d: { neighbors: string[] }) => void) =>
  withSeaLane((r) => {
    for (const p of r.provinces) p.neighbors = p.neighbors.filter((n) => n !== 'd' && n !== 'c')
    const at = (key: string) => r.provinces.find((p) => p.key === key)!
    at('c').neighbors = []
    at('d').neighbors = []
    r.start.owners.d = 'south'
    edit(at('c'), at('d'))
  })
/** d, inland, joined to c and its shore. */
const joined = islands((c, d) => {
  c.neighbors = ['d']
  d.neighbors = ['c']
})
/** d, inland, joined to nothing. */
const cutOff = islands(() => {})

/** North (the player) allied with south, its Army 1 of spears (no base unit) in `at`, no other army. */
function allied(r: GameRules, at: string, country = 'north'): GameState {
  const s = onlyArmies(newGame(r, 1, 'north'), [])
  const friends = withTreaty(s, treaty('alliance', 'north', 'south', s.day))
  return addArmy(friends, r, 'army-1', country, at, ['spear', 'spear'])
}
const army = (s: GameState) => s.military.armies['army-1']!
const stranded = (s: GameState, r: GameRules) => isStranded(s, r, army(s))
const withCargo = (s: GameState, caravel: number): GameState => ({
  ...s,
  navy: { ...s.navy, merchant: { ...s.navy.merchant, north: { caravel, carrack: 0, galleon: 0 } } },
})
const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice' && p.notice === 'broughtHome')

test('an army with no way home by land or sea goes home at once, and the player hears', () => {
  const s = militaryDay(allied(cutOff, 'd'), cutOff)
  expect(army(s)).toMatchObject({ province: 'a', path: [], progress: 0, retreating: false })
  expect(notices(s)).toEqual([
    expect.objectContaining({ army: 'army-1', number: 1, from: 'd', province: 'a' }),
  ])
})

test("another country's stranded army goes home without a notice", () => {
  const s = militaryDay(allied(cutOff, 'e', 'south'), withNoSouthShore(cutOff))
  expect(army(s).province).toBe('c')
  expect(notices(s)).toEqual([])
})

/** c no shore: south has none to sail home to. */
function withNoSouthShore(r: GameRules): GameRules {
  return { ...r, seas: r.seas.map((z) => ({ ...z, touches: z.touches.filter((p) => p !== 'c') })) }
}

test('an army that can reach a shore to sail home from stays', () => {
  for (const at of ['c', 'd']) {
    const s = allied(joined, at)
    expect(stranded(s, joined)).toBe(false)
    expect(army(militaryDay(s, joined)).province).toBe(at)
  }
})

test('ships away at sea still count as a way home; no ship at all does not', () => {
  const none = withCargo(allied(joined, 'c'), 0)
  expect(stranded(none, joined)).toBe(true)
  const returning = [{ country: 'north', caravel: 1, carrack: 0, galleon: 0, day: none.day + 9 }]
  expect(stranded({ ...none, navy: { ...none.navy, returning } }, joined)).toBe(false)
})

test("a shore on another sea than its country's is no way home", () => {
  const apart = {
    ...joined,
    seas: joined.seas.map((z) => (z.key === 'south_sea' ? { ...z, water: 'south_sea' } : z)),
  }
  expect(stranded(allied(apart, 'c'), apart)).toBe(true)
})

test('an army that can march to its own land stays', () => {
  const walk = islands((_, d) => {
    d.neighbors = ['a']
  })
  expect(stranded(allied(walk, 'd'), walk)).toBe(false)
  expect(stranded(allied(cutOff, 'a'), cutOff)).toBe(false)
})

test('an army that can march to an enemy at war stays to fight', () => {
  const r = { ...joined, seas: joined.seas.map((z) => ({ ...z, touches: [] })) }
  // d goes to east, with which north is at war, beside the ally's c.
  const s = allied(r, 'c')
  const split = { ...s, provinces: { ...s.provinces, d: { ...s.provinces.d!, owner: 'east' } } }
  expect(stranded(split, r)).toBe(true)
  expect(stranded(withWar(split, ['north'], ['east']), r)).toBe(false)
  // So does one that can march to its ally's land the enemy holds.
  const taken = { ...s, provinces: { ...s.provinces, d: { ...s.provinces.d!, occupier: 'east' } } }
  expect(stranded(withWar(taken, ['north'], ['east']), r)).toBe(false)
})

test('an army in a battle or retreating is not sent home yet', () => {
  const s = allied(cutOff, 'd')
  const fleeing = {
    ...s,
    military: {
      ...s.military,
      armies: { 'army-1': { ...army(s), retreating: true, path: ['c'] } },
    },
  }
  expect(stranded(fleeing, cutOff)).toBe(false)
  const fighting = addBattle(
    addArmy(s, cutOff, 'army-2', 'rebels', 'd', ['levy']),
    ['army-1'],
    ['army-2'],
  )
  expect(stranded(fighting, cutOff)).toBe(false)
})

/** At peace with no ally: d, inland and across the sea from the capital a, is north's own, beside south's c. */
function exclave(at: string): GameState {
  const s = allied(joined, at)
  return {
    ...s,
    provinces: { ...s.provinces, d: { ...s.provinces.d!, owner: 'north' } },
    diplomacy: { ...s.diplomacy, treaties: [] },
  }
}

test('a peace sends no army to a province of its own cut off from its capital', () => {
  const r = withNoSouthShore(joined)
  // c closed to north: d is the nearest of its own, but has no way on to the capital.
  expect(army(militaryDay(exclave('c'), r)).province).toBe('a')
})

test('a peace still sends an army to its own province across the sea with a shore to sail from', () => {
  const r = {
    ...joined,
    seas: joined.seas.map((z) =>
      z.key === 'south_sea' ? { ...z, touches: [...z.touches, 'd'] } : z,
    ),
  }
  expect(army(militaryDay(exclave('c'), r)).province).toBe('d')
})

test('an army in a cut-off province of its own stays to guard it', () => {
  const r = withNoSouthShore(joined)
  expect(army(militaryDay(exclave('d'), r)).province).toBe('d')
})
