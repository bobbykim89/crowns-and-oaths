import { expect, test } from 'vitest'
import { armyOrder, reach } from './ai-armies'
import { landingOrder } from './ai-landings'
import { applyCommand, commandRefusal } from './commands'
import { newGame, type GameRules, type GameState } from './game'
import {
  addArmy,
  addBattle,
  addFleet,
  onlyArmies,
  treaty,
  withSeaLane,
  withTreaty,
  withWar,
} from './test-rules'

// North holds a, b and e (a shore on north_sea, its merchant fleet 4 caravels: 4 regiments' cargo); south holds c
// (on south_sea). Here d touches no one, so no land path joins them: north reaches south only by sea.
const rules = withSeaLane((r) => {
  for (const p of r.provinces) p.neighbors = p.neighbors.filter((n) => n !== 'd')
  r.provinces.find((p) => p.key === 'd')!.neighbors = []
})

/** North (an AI) at war with south, its Army 1 of `levies` levies in `at`, no other army. */
function war(at = 'e', levies = 3, r: GameRules = rules): GameState {
  const s = onlyArmies(withWar(newGame(r, 1, null, { ai: true }), ['north'], ['south']), [])
  return addArmy(s, r, 'army-1', 'north', at, Array<string>(levies).fill('levy'))
}

const order = (s: GameState, r: GameRules = rules) => armyOrder(s, r, s.military.armies['army-1']!)
/** Army 1's landing order (undefined: none), where it may march worked out as `armyOrder` does. */
const landing = (s: GameState, r: GameRules = rules) => {
  const army = s.military.armies['army-1']!
  return landingOrder(s, r, army, reach(s, r, army))
}

test("at war with no land path, an army on its own shore lands at the enemy's best shore province", () => {
  const s = war()
  const landing = order(s)
  expect(landing).toEqual({ type: 'landArmy', army: 'army-1', to: 'c' })
  expect(commandRefusal(s, rules, 'north', landing!)).toBeNull()
})

test('past the capital, a landing weighs a province against its voyage: a near one before a slightly heavier far one', () => {
  // South's capital d is held by north; c is 3 zones off, g (a little heavier) 4, by far_sea beyond south_sea.
  const r = withSeaLane((x) => {
    for (const p of x.provinces) p.neighbors = p.neighbors.filter((n) => n !== 'd')
    x.provinces.find((p) => p.key === 'd')!.neighbors = []
    x.provinces.push({
      key: 'g',
      terrain: 'plains',
      features: ['shore'],
      region: 'east',
      neighbors: [],
      waters: ['north_sea'],
      seaZones: ['far_sea'],
      luxury: null,
    })
    x.seas.push({
      key: 'far_sea',
      kind: 'coastal',
      neighbors: ['south_sea'],
      touches: ['g'],
      water: 'north_sea',
    })
    const south = x.seas.find((z) => z.key === 'south_sea')!
    south.neighbors = [...south.neighbors, 'far_sea']
    x.start.owners.d = 'south'
    x.start.owners.g = 'south'
    x.start.capitals.south = 'd'
    x.start.population.d = 10_000
    x.start.population.g = Math.round(x.start.population.c! * 1.05)
    x.start.infrastructure.g = x.start.infrastructure.c!
    x.start.buildings.g = [...(x.start.buildings.c ?? [])]
  })
  let s = war('e', 3, r)
  s = { ...s, provinces: { ...s.provinces, d: { ...s.provinces.d!, occupier: 'north' } } }
  expect(landing(s, r)).toEqual({ type: 'landArmy', army: 'army-1', to: 'c' })
})

test('an army off its shore marches to its nearest shore province first', () => {
  expect(order(war('a'))).toEqual({ type: 'moveArmy', army: 'army-1', to: 'e' })
})

test('an army too big for its transports splits', () => {
  expect(order(war('e', 5))).toEqual({ type: 'splitArmy', army: 'army-1' })
})

test('a one-regiment army too big stands', () => {
  const s = war('e', 1)
  const bare = {
    ...s,
    navy: { ...s.navy, merchant: { north: { caravel: 0, carrack: 0, galleon: 0 } } },
  }
  expect(landing(bare)).toBeUndefined()
  // Nor does a bigger one split when not one regiment would fit.
  const big = { ...bare, military: war('e', 3).military }
  expect(landing(big)).toBeUndefined()
})

test("no landing while a hostile fleet stands in the voyage's zones", () => {
  const s = addFleet(war(), rules, 'fleet-9', 'south', 'north_deep', ['caravel'])
  expect(landing(s)).toBeUndefined()
  // A docked hostile fleet doesn't stop it.
  const docked = addFleet(war(), rules, 'fleet-9', 'south', 'c', ['caravel'], 'c')
  expect(landing(docked)).toEqual({ type: 'landArmy', army: 'army-1', to: 'c' })
})

test('no landing on a province held by a stronger enemy army', () => {
  const s = addArmy(war('e', 1), rules, 'army-9', 'south', 'c', ['levy', 'levy', 'levy'])
  expect(landing(s)).toBeUndefined()
})

test('an army at sea or in battle gets no landing order', () => {
  const s = war()
  const result = applyCommand(s, rules, 'north', { type: 'landArmy', army: 'army-1', to: 'c' })
  if (!result.ok) throw new Error(result.refusal.reason)
  const atSea = result.state
  expect(landing(atSea)).toBeUndefined()
  const fighting = addBattle(
    addArmy(s, rules, 'army-9', 'south', 'e', ['levy']),
    ['army-9'],
    ['army-1'],
  )
  expect(landing(fighting)).toBeUndefined()
})

test('the halves of a split army land rather than merge back', () => {
  let s = war('e', 6)
  const split = applyCommand(s, rules, 'north', { type: 'splitArmy', army: 'army-1' })
  if (!split.ok) throw new Error(split.refusal.reason)
  s = split.state
  expect(order(s)).toEqual({ type: 'landArmy', army: 'army-1', to: 'c' })
})

test('with a land path, it marches as before', () => {
  const overland = withSeaLane()
  expect(order(war('e', 3, overland), overland)).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'c',
  })
})

/** At peace, north (an AI) allied with south, its Army 1 of `spears` spears in `at`, no other army. */
function abroad(at = 'c', spears = 3, r: GameRules = rules): GameState {
  const s = onlyArmies(newGame(r, 1, null, { ai: true }), [])
  const allied = withTreaty(s, treaty('alliance', 'north', 'south', s.day))
  return addArmy(allied, r, 'army-1', 'north', at, Array<string>(spears).fill('spear'))
}

test("an army left on an ally's shore with no land path home sails home", () => {
  const s = abroad()
  expect(order(s)).toEqual({ type: 'landArmy', army: 'army-1', to: 'e' })
  expect(commandRefusal(s, rules, 'north', order(s)!)).toBeNull()
})

test("an army inland in an ally's country marches to its shore to sail home", () => {
  const r = withSeaLane((x) => {
    for (const p of x.provinces) p.neighbors = p.neighbors.filter((n) => n !== 'd')
    x.provinces.find((p) => p.key === 'd')!.neighbors = ['c']
    x.provinces.find((p) => p.key === 'c')!.neighbors = ['d']
    x.start.owners.d = 'south'
  })
  expect(order(abroad('d', 3, r), r)).toEqual({ type: 'moveArmy', army: 'army-1', to: 'c' })
})

test('a stranded army too big for its transports splits, and the halves sail rather than merge', () => {
  const s = abroad('c', 5)
  expect(order(s)).toEqual({ type: 'splitArmy', army: 'army-1' })
  const split = applyCommand(s, rules, 'north', order(s)!)
  if (!split.ok) throw new Error(split.refusal.reason)
  expect(order(split.state)).toEqual({ type: 'landArmy', army: 'army-1', to: 'e' })
})

test('a stranded army waits for a hostile fleet to leave its voyage', () => {
  const s = addFleet(abroad(), rules, 'fleet-9', 'pirates', 'north_deep', ['caravel'])
  expect(order(s)).toBeNull()
})

test('an army that can march home does not sail', () => {
  const walk = withSeaLane((r) => {
    r.provinces.find((p) => p.key === 'c')!.neighbors = ['a']
    r.provinces.find((p) => p.key === 'a')!.neighbors = ['b', 'c', 'd']
  })
  expect(order(abroad('c', 3, walk), walk)?.type).not.toBe('landArmy')
})

test('a stranded army does not split for a shore a hostile army holds, to merge again', () => {
  const s = addArmy(abroad('c', 5), rules, 'army-2', 'rebels', 'e', Array<string>(2).fill('spear'))
  expect(order(s)).toBeNull()
})

test('an army at war stays on the enemy land it took rather than sail home', () => {
  // c, south's, held by north; d beside it is no one's, a shore on the south sea.
  const r = withSeaLane((x) => {
    for (const p of x.provinces) p.neighbors = p.neighbors.filter((n) => n !== 'd')
    x.provinces.find((p) => p.key === 'd')!.neighbors = ['c']
    x.provinces.find((p) => p.key === 'c')!.neighbors = ['d']
    x.seas.find((z) => z.key === 'south_sea')!.touches.push('d')
  })
  const s = war('c', 3, r)
  const held = {
    ...s,
    provinces: { ...s.provinces, c: { ...s.provinces.c!, occupier: 'north' } },
  }
  expect(s.provinces.d!.owner).toBeNull()
  expect(order(held, r)).toBeNull()
})
