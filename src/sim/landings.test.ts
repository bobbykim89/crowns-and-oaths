import { expect, test } from 'vitest'
import { applyCommand, commandRefusal, type Command } from './commands'
import { fixed, type Fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { cargoAway, cargoNeeded, daysToLand, landingOf, landingPath } from './landings'
import { addArmy, treaty, withSeaLane, withTreaty, withWar } from './test-rules'

// North (e, on north_sea) and south (c, on south_sea) at war; north's merchant fleet starts with 4 caravels.
const rules = withSeaLane()

/** Two deep zones west_a and west_b making a second, longer way from north_sea to south_sea. */
const west = withSeaLane((r) => {
  const deep = (key: string, neighbors: string[]) => ({
    key,
    kind: 'deep' as const,
    neighbors,
    touches: [],
    water: 'north_sea',
  })
  r.seas = [
    ...r.seas.map((z) =>
      z.key === 'north_sea' || z.key === 'south_sea'
        ? { ...z, neighbors: [...z.neighbors, z.key === 'north_sea' ? 'west_a' : 'west_b'] }
        : z,
    ),
    deep('west_a', ['north_sea', 'west_b']),
    deep('west_b', ['west_a', 'south_sea']),
  ]
})

/** North at war with south, with Army 1 (`units`, levies by default) in e. */
function start(units: string[] = ['levy', 'levy', 'levy'], r: GameRules = rules): GameState {
  const s = withWar(newGame(r, 1, 'north'), ['north'], ['south'])
  return addArmy(s, r, 'army-1', 'north', 'e', units)
}

function dominated(state: GameState, points: Record<string, number>, country = 'north'): GameState {
  const own: Record<string, Fixed> = {}
  for (const [zone, p] of Object.entries(points)) own[zone] = fixed(p)
  return {
    ...state,
    navy: { ...state.navy, dominance: { ...state.navy.dominance, [country]: own } },
  }
}

function apply(state: GameState, command: Command, r: GameRules = rules): GameState {
  const result = applyCommand(state, r, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const refusal = (state: GameState, command: Command, r: GameRules = rules) =>
  commandRefusal(state, r, 'north', command)

const land = (to: string): Command => ({ type: 'landArmy', army: 'army-1', to })

test('the landing path runs from a zone the start touches to one the target touches', () => {
  expect(landingPath(start(), rules, 'north', 'e', 'c')).toEqual([
    'north_sea',
    'north_deep',
    'south_sea',
  ])
})

test('the landing path keeps the weakest zone as strong as it can, then the fewest zones', () => {
  const s = start([], west)
  const strongWest = dominated(s, {
    north_deep: 20,
    west_a: 60,
    west_b: 60,
    north_sea: 100,
    south_sea: 100,
  })
  expect(landingPath(strongWest, west, 'north', 'e', 'c')).toEqual([
    'north_sea',
    'west_a',
    'west_b',
    'south_sea',
  ])
  expect(landingPath(s, west, 'north', 'e', 'c')).toEqual(['north_sea', 'north_deep', 'south_sea'])
})

test("a landing follows its own country's dominance, not the player's", () => {
  const s = start([], west)
  // South (an AI) holds the west way; the player, north, holds the short one.
  const both = dominated(
    dominated(s, { north_deep: 100, north_sea: 100, south_sea: 100 }),
    { north_deep: 20, west_a: 60, west_b: 60, north_sea: 100, south_sea: 100 },
    'south',
  )
  expect(landingPath(both, west, 'south', 'c', 'e')).toEqual([
    'south_sea',
    'west_b',
    'west_a',
    'north_sea',
  ])
  expect(landingPath(both, west, 'north', 'e', 'c')).toEqual([
    'north_sea',
    'north_deep',
    'south_sea',
  ])
})

test('a landing needs one cargo per 1,000 soldiers, rounded up', () => {
  const army = start().military.armies['army-1']!
  const fewer = {
    ...army,
    regiments: army.regiments.map((r, i) => (i === 2 ? { ...r, soldiers: fixed(500) } : r)),
  }
  expect(cargoNeeded(rules, army)).toBe(3)
  expect(cargoNeeded(rules, fewer)).toBe(3)
  expect(cargoNeeded(rules, { ...fewer, regiments: fewer.regiments.slice(1) })).toBe(2)
})

test('landing borrows caravels from the merchant fleet and puts the army at sea', () => {
  const s = apply(start(), land('c'))
  expect(s.navy.merchant.north).toEqual({ caravel: 1, carrack: 0, galleon: 0 })
  expect(s.military.armies['army-1']).toMatchObject({ province: 'north_sea', path: [] })
  expect(landingOf(s, 'army-1')).toMatchObject({
    country: 'north',
    from: 'e',
    to: 'c',
    at: 0,
    days: 0,
    zones: ['north_sea', 'north_deep', 'south_sea'],
    transports: { caravel: 3, carrack: 0, galleon: 0 },
  })
})

test('a landing short of cargo is refused with what it needs and what is free', () => {
  expect(refusal(start(Array(5).fill('levy')), land('c'))).toEqual({
    reason: 'ui.military.refusal.transports',
    params: { need: '5', free: '4' },
  })
})

test('carracks make up what the caravels lack', () => {
  const s0 = start()
  const s1 = {
    ...s0,
    navy: { ...s0.navy, merchant: { north: { caravel: 1, carrack: 2, galleon: 0 } } },
  }
  const s = apply(s1, land('c'))
  expect(s.navy.merchant.north).toEqual({ caravel: 0, carrack: 1, galleon: 0 })
  expect(landingOf(s, 'army-1')!.transports).toEqual({ caravel: 1, carrack: 1, galleon: 0 })
})

test('a landing borrows caravels, then carracks, then galleons', () => {
  const s0 = start(Array(4).fill('levy'))
  const merchant = { north: { caravel: 1, carrack: 1, galleon: 2 } }
  const s = apply({ ...s0, navy: { ...s0.navy, merchant } }, land('c'))
  expect(s.navy.merchant.north).toEqual({ caravel: 0, carrack: 0, galleon: 1 })
  expect(landingOf(s, 'army-1')!.transports).toEqual({ caravel: 1, carrack: 1, galleon: 1 })
  expect(cargoAway(s, rules, 'north')).toBe(4)
})

/** At peace, north's Army 1 on c, south's shore. */
const abroad = () => addArmy(newGame(rules, 1, 'north'), rules, 'army-1', 'north', 'c', ['spear'])
const ownedC = (s: GameState, owner: string | null): GameState => ({
  ...s,
  provinces: { ...s.provinces, c: { ...s.provinces.c!, owner } },
})

test("an army boards ships from an ally's shore as from its own", () => {
  const s = withTreaty(abroad(), treaty('alliance', 'north', 'south', 0))
  expect(refusal(s, land('e'))).toBeNull()
  const sailing = apply(s, land('e'))
  expect(landingOf(sailing, 'army-1')).toMatchObject({ from: 'c', to: 'e', days: 0 })
})

test('an army boards ships from a shore no one owns', () => {
  expect(refusal(ownedC(abroad(), null), land('e'))).toBeNull()
})

test("no army boards ships from an enemy's shore, even one it holds", () => {
  const s = withWar(abroad(), ['north'], ['south'])
  const held = {
    ...s,
    provinces: { ...s.provinces, c: { ...s.provinces.c!, occupier: 'north' } },
  }
  expect(refusal(s, land('e'))?.reason).toBe('ui.military.refusal.notFriendlyShore')
  expect(refusal(held, land('e'))?.reason).toBe('ui.military.refusal.notFriendlyShore')
})

test('a landing must start from a friendly shore, to a shore it may enter, across the same water', () => {
  const s = start()
  const inB = addArmy(s, rules, 'army-1', 'north', 'b', ['levy'])
  expect(refusal(inB, land('c'))?.reason).toBe('ui.military.refusal.notFriendlyShore')
  expect(refusal(s, land('d'))?.reason).toBe('ui.military.refusal.notShore')
  expect(refusal(s, land('e'))?.reason).toBe('ui.military.refusal.alreadyThere')
  const peace = { ...s, war: { ...s.war, wars: [] } }
  expect(refusal(peace, land('c'))).toEqual({
    reason: 'ui.military.refusal.closed',
    params: { province: 'c' },
  })
  // The south sea cut off into a body of water of its own.
  const apart = withSeaLane((r) => {
    r.seas = r.seas.map((z) =>
      z.key === 'south_sea'
        ? { ...z, neighbors: [], water: 'south_sea' }
        : z.key === 'north_deep'
          ? { ...z, neighbors: ['north_sea'] }
          : z,
    )
  })
  expect(refusal(start(undefined, apart), land('c'), apart)?.reason).toBe(
    'ui.military.refusal.noSeaPath',
  )
})

test('an army at sea refuses every order', () => {
  const s = apply(start(), land('c'))
  const orders: Command[] = [
    { type: 'moveArmy', army: 'army-1', to: 'b' },
    { type: 'stopArmy', army: 'army-1' },
    { type: 'splitArmy', army: 'army-1' },
    { type: 'mergeArmies', army: 'army-1' },
    { type: 'disbandArmy', army: 'army-1' },
    land('c'),
  ]
  for (const order of orders) {
    expect(refusal(s, order)?.reason).toBe('ui.military.refusal.atSea')
  }
})

test('a landing lands after the days left in its zone and every zone after it', () => {
  const landing = {
    id: 'landing-1',
    country: 'north',
    army: 'a',
    from: 'e',
    to: 'c',
    zones: ['north_sea', 'north_deep', 'south_sea'],
    at: 1,
    days: 5,
    transports: { caravel: 1, carrack: 0, galleon: 0 },
  }
  expect(daysToLand(rules, landing)).toBe(9)
  expect(daysToLand(rules, { ...landing, at: 0, days: 0 })).toBe(21)
})
