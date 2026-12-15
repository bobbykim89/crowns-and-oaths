import { expect, test } from 'vitest'
import { armyDue, armyOrder, recruitMoves } from './ai-armies'
import { aiDay } from './ai'
import { emptyLedger } from './economy-state'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { REBELS } from './military'
import { addArmy, onlyArmies, setStock, testRules, withRules, withWar } from './test-rules'

const rules = testRules()

/** No armies, no player, the AI on. */
const empty = (r: GameRules = rules): GameState => onlyArmies(newGame(r, 1, null, { ai: true }), [])
const army = (s: GameState, id: string) => s.military.armies[id]!

/** `country`'s last month earning `tax` gold in taxes. */
function earning(s: GameState, country: string, tax: number): GameState {
  const ledger = emptyLedger()
  const here = s.countries[country]!
  const lastMonth = { ...ledger, gold: { ...ledger.gold, tax: fixed(tax) } }
  return { ...s, countries: { ...s.countries, [country]: { ...here, lastMonth } } }
}

test('an army retreats from a stronger enemy two provinces away to its nearest own province', () => {
  // South's levy stands in d (unowned); north's knights wait in a, a step away, and a war runs.
  let s = withWar(empty(), ['north'], ['south'])
  s = addArmy(s, rules, 'army-1', 'south', 'd', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['knight', 'knight'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'c',
  })
  // A weaker enemy is no reason to run.
  const weak = addArmy(withWar(empty(), ['north'], ['south']), rules, 'army-1', 'south', 'd', [
    'knight',
  ])
  const t = addArmy(weak, rules, 'army-2', 'north', 'e', ['levy'])
  expect(armyOrder(t, rules, army(t, 'army-1'))).not.toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'c',
  })
})

test('an army attacks rebels in its own land', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  s = addArmy(s, rules, 'army-2', REBELS, 'e', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
  // Rebels it isn't 1.2 times as strong as are left alone.
  const strong = addArmy(s, rules, 'army-3', REBELS, 'e', ['knight', 'knight'])
  expect(armyOrder(strong, rules, army(strong, 'army-1'))).not.toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
})

test('an army retakes its own occupied land', () => {
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['knight'])
  s = { ...s, provinces: { ...s.provinces, e: { ...s.provinces.e!, occupier: 'south' } } }
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
})

test('an army besieges the enemy capital first', () => {
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-1', 'south', 'd', ['knight', 'knight'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'a',
  })
  // The capital first even where it weighs no more than plain land and lies further off.
  const flat = withRules((x) => (x.military.war.weights.capital = 1))
  let far = withWar(empty(flat), ['south'], ['north'])
  far = addArmy(far, flat, 'army-1', 'south', 'e', ['knight', 'knight'])
  expect(armyOrder(far, flat, army(far, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'a',
  })
  // Standing in it, it stays to besiege.
  const there = addArmy(withWar(empty(), ['south'], ['north']), rules, 'army-1', 'south', 'a', [
    'knight',
  ])
  expect(armyOrder(there, rules, army(there, 'army-1'))).toBeNull()
})

test('in peace an army stands near its strongest rival, or else at its capital', () => {
  // South holds c and d; d borders north, its rival.
  const r = withRules((x) => {
    x.start.owners.d = 'south'
    x.start.population.d = 1000
  })
  const s = addArmy(empty(r), r, 'army-1', 'south', 'c', ['levy'])
  expect(armyOrder(s, r, army(s, 'army-1'))).toEqual({ type: 'moveArmy', army: 'army-1', to: 'd' })
  // North, defensive, has no rival: home to its capital.
  const t = addArmy(empty(), rules, 'army-2', 'north', 'b', ['levy'])
  expect(armyOrder(t, rules, army(t, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'a',
  })
  const home = addArmy(empty(), rules, 'army-2', 'north', 'a', ['levy'])
  expect(armyOrder(home, rules, army(home, 'army-2'))).toBeNull()
})

test('two idle armies of a country in one province merge', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({ type: 'mergeArmies', army: 'army-1' })
})

test('the AI recruits under its upkeep share and stops at it', () => {
  // Income 10 a month: south may spend 4 (40%) on upkeep. Spears give the most strength for their gold.
  let s = setStock(earning(empty(), 'south', 10), 'south', 'gold', fixed(1000))
  const moves = recruitMoves(s, rules, 'south').filter((m) => m.type === 'recruit')
  expect(moves[0]).toEqual({ type: 'recruit', province: 'c', unit: 'spear' })
  // Three knights already cost 4.5 a month.
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['knight', 'knight', 'knight'])
  expect(recruitMoves(s, rules, 'south').some((m) => m.type === 'recruit')).toBe(false)
  // Nor while the gold would fall below the reserve: a levy costs 10, and 6 months of a levy's upkeep is 1.2.
  let poor = addArmy(earning(empty(), 'south', 10), rules, 'army-1', 'south', 'c', ['levy'])
  poor = setStock(poor, 'south', 'gold', fixed(11))
  expect(recruitMoves(poor, rules, 'south').some((m) => m.type === 'recruit')).toBe(false)
})

test('the AI hires its best candidate for its largest army without a commander', () => {
  let s = setStock(empty(), 'south', 'gold', fixed(1000))
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy'])
  s = addArmy(s, rules, 'army-2', 'south', 'c', ['levy', 'levy'])
  const best = [...s.military.candidates.south!].sort(
    (a, b) => b.offense + b.defense - (a.offense + a.defense),
  )[0]!
  const moves = recruitMoves(s, rules, 'south')
  expect(moves).toContainEqual({ type: 'hireCommander', candidate: best.id })
  expect(moves).toContainEqual({ type: 'assignCommander', commander: best.id, army: 'army-2' })
})

test('an army is reconsidered every few days by its number, and when it arrives', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['levy'])
  const a = army(s, 'army-1')
  const due = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((i) =>
    armyDue({ ...s, day: s.day + i }, rules, a),
  )
  expect(due.length).toBe(2)
  expect(due[1]! - due[0]!).toBe(rules.ai.armyEveryDays)
  // Marching to b, it is due the day it arrives.
  s = {
    ...s,
    military: { ...s.military, armies: { 'army-1': { ...a, path: ['b'], progress: 1000 } } },
  }
  const next = advanceDay(s, rules)
  expect(army(next, 'army-1').province).toBe('b')
  expect(next.military.due).toContain('army-1')
})

test('the AI day moves its due armies', () => {
  // North's army in b, due today, goes home to its capital a.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'b', ['levy'])
  while (!armyDue(s, rules, army(s, 'army-1'))) s = { ...s, day: s.day + 1 }
  const after = aiDay(s, rules)
  expect(army(after, 'army-1').path).toEqual(['a'])
})
