import { expect, test } from 'vitest'
import type { AiProfile } from './ai-rules'
import { readyForWar, warMoves, warTarget } from './ai-war'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import {
  addArmy,
  onlyArmies,
  setStability,
  setStock,
  testProfile,
  testRules,
  TEST_AI_RULES,
  withClaim,
  withEast,
  withHarbour,
  withPower,
  withRelation,
  withWar,
} from './test-rules'

const rules = testRules()

/**
 * South (the `southern` profile: rival north, attacks rivals and neighbours) with three knights in c against
 * one levy of north's in a, rich, steady and with power to spend; no player.
 */
function ready(r: GameRules = rules): GameState {
  let s = onlyArmies(newGame(r, 1, null), [])
  s = addArmy(s, r, 'army-1', 'south', 'c', ['knight', 'knight', 'knight'])
  s = addArmy(s, r, 'army-2', 'north', 'a', ['levy'])
  s = setStock(s, 'south', 'gold', fixed(1000))
  s = setStability(s, 'south', fixed(50))
  return withPower(s, 'south', 50)
}

/** South's war moves with its relationship to north at `points`, holding a claim on it or not. */
function movesAt(points: number, { claim = false } = {}, s: GameState = ready()) {
  let state = withRelation(s, 'south', 'north', points)
  if (claim) state = withClaim(state, 'south', 'north', state.day + 1000)
  return warMoves(state, rules, 'south')
}

/** `base` with these AI profiles added (replacing any of the same id) and these countries' profiles set. */
function aiWith(
  base: GameRules,
  profiles: readonly AiProfile[],
  countries: Record<string, string> = {},
): GameRules {
  const ids = new Set(profiles.map((p) => p.id))
  const kept = TEST_AI_RULES.profiles.filter((p) => !ids.has(p.id))
  return {
    ...base,
    ai: {
      ...TEST_AI_RULES,
      profiles: [...kept, ...profiles],
      countries: { ...TEST_AI_RULES.countries, ...countries },
    },
  }
}

const declares = (moves: readonly { type: string }[]) => moves.some((m) => m.type === 'declareWar')

test('the AI sours relations with its target until it can justify a claim, then declares when strong enough', () => {
  expect(warTarget(ready(), rules, 'south')).toBe('north')
  expect(movesAt(50)).toContainEqual({ type: 'relationAction', target: 'north', action: 'damage' })
  expect(movesAt(25, { claim: false })).toContainEqual({ type: 'justifyClaim', target: 'north' })
  expect(movesAt(25, { claim: true })).toContainEqual({ type: 'declareWar', target: 'north' })
  expect(declares(movesAt(25, { claim: false }))).toBe(false)
})

test('the AI does not declare when the target side is too strong, in debt, unsteady, losing a war, or under truce', () => {
  const strong = addArmy(ready(), rules, 'army-3', 'north', 'a', ['knight', 'knight', 'knight'])
  expect(readyForWar(strong, rules, 'south', 'north')).toBe(false)
  expect(declares(movesAt(25, { claim: true }, strong))).toBe(false)

  expect(readyForWar(ready(), rules, 'south', 'north')).toBe(true)
  const poor = setStock(ready(), 'south', 'gold', -fixed(10))
  expect(readyForWar(poor, rules, 'south', 'north')).toBe(false)
  const unsteady = setStability(ready(), 'south', fixed(29))
  expect(readyForWar(unsteady, rules, 'south', 'north')).toBe(false)

  const r = withEast()
  let losing = withWar(ready(r), ['east'], ['south'])
  losing = {
    ...losing,
    provinces: { ...losing.provinces, c: { ...losing.provinces.c!, occupier: 'east' } },
  }
  expect(readyForWar(losing, r, 'south', 'north')).toBe(false)

  const truce = ready()
  const under = {
    ...truce,
    war: { ...truce.war, truces: [{ a: 'north', b: 'south', until: truce.day + 100 }] },
  }
  expect(warTarget(under, rules, 'south')).toBeNull()
  expect(declares(movesAt(25, { claim: true }, under))).toBe(false)
})

test('a defensive profile never declares', () => {
  const r = aiWith(rules, [], { south: 'defensive' })
  const s = withClaim(withRelation(ready(r), 'south', 'north', 0), 'south', 'north', 1_000_000)
  expect(warTarget(s, r, 'south')).toBeNull()
  const moves = warMoves(s, r, 'south')
  expect(moves.filter((m) => m.type !== 'relationAction')).toEqual([])
})

test('a target with no land path is skipped', () => {
  // North's rival east holds only f, an island.
  const r = aiWith(
    withHarbour(),
    [testProfile('northern', { rivals: ['east'], attacks: 'rivals' })],
    {
      north: 'northern',
    },
  )
  expect(warTarget(newGame(r, 1, null), r, 'north')).toBeNull()
})

test('a bordering rival counts double: it outscores a neighbour holding as much land along the border', () => {
  // North (a, b) borders east at d and south at e, each one plain province: the rival's doubled border wins
  // on every seed, where a tie would go to the dice.
  const map = withEast((x) => {
    x.start.owners.d = 'east'
    x.start.owners.e = 'south'
  })
  const northern = testProfile('northern', { rivals: ['east'], attacks: 'rivalsAndNeighbours' })
  const r = aiWith(map, [northern], { north: 'northern' })
  for (let seed = 1; seed <= 12; seed++) {
    expect(warTarget(newGame(r, seed, null), r, 'north')).toBe('east')
  }
})

test('the AI improves its lowest friend below 70 while no damage runs', () => {
  const southern = testProfile('southern', {
    rivals: ['north'],
    friends: ['east'],
    attacks: 'rivalsAndNeighbours',
  })
  const r = aiWith(withEast(), [southern])
  let s = withRelation(withRelation(ready(r), 'south', 'east', 60), 'south', 'north', 20)
  expect(warMoves(s, r, 'south')).toContainEqual({
    type: 'relationAction',
    target: 'east',
    action: 'improve',
  })
  s = withRelation(s, 'south', 'east', 70)
  expect(warMoves(s, r, 'south').some((m) => m.type === 'relationAction')).toBe(false)
  // North at 50 needs souring: the damage goes first and no improve starts beside it.
  s = withRelation(withRelation(s, 'south', 'east', 60), 'south', 'north', 50)
  const moves = warMoves(s, r, 'south')
  expect(moves).toContainEqual({ type: 'relationAction', target: 'north', action: 'damage' })
  expect(moves).not.toContainEqual({ type: 'relationAction', target: 'east', action: 'improve' })
})
