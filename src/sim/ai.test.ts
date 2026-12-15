import { expect, test } from 'vitest'
import { aiCountries, aiDay, thinksToday } from './ai'
import { isFriend, isRival, profileOf } from './ai-rules'
import { fromDayNumber } from './calendar'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import {
  addArmy,
  onlyArmies,
  setStock,
  testRules,
  withEast,
  withPower,
  withRelation,
} from './test-rules'

const rules = testRules()
/** North the player, the AI on; south thinks on day 2 of each month (index 1). */
const game = () => newGame(rules, 1, 'north', { ai: true })
const dayOfMonth = (s: GameState) => fromDayNumber(rules.calendar, s.day).day
/** `s` moved to the day before south's next think. */
const eveOfSouth = (s: GameState): GameState => {
  let day = s.day + 1
  while (fromDayNumber(rules.calendar, day).day !== 2) day++
  return { ...s, day: day - 1 }
}

test('a new game starts with the AI off unless asked', () => {
  expect(newGame(rules, 1, 'north').ai).toBe(false)
  expect(game().ai).toBe(true)
})

test('each AI country thinks once a month, on its own day: its place in the list, mod 28, + 1', () => {
  let s = game()
  const days: number[] = []
  for (let i = 0; i < monthsToDays(rules, 1); i++) {
    s = { ...s, day: s.day + 1 }
    if (thinksToday(s, rules, 'south')) days.push(dayOfMonth(s))
  }
  expect(days).toEqual([2])
})

test('the AI is every landed country but the player and the sleeping', () => {
  const r = withEast() // east holds nothing
  expect(aiCountries(newGame(r, 1, 'north', { ai: true }), r)).toEqual(['south'])
  expect(aiCountries(newGame(r, 1, null, { ai: true }), r)).toEqual(['north', 'south'])
})

test('with the AI off nothing thinks', () => {
  const off = eveOfSouth(setStock(newGame(rules, 1, 'north'), 'south', 'gold', -fixed(10)))
  const next = { ...off, day: off.day + 1 }
  expect(aiDay(next, rules)).toBe(next)
})

test('a think in debt disbands mercenaries first, then the weakest regiment', () => {
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy', 'knight'])
  s = addArmy(s, rules, 'army-2', 'south', 'c', ['sellsword'], {})
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-2': {
          ...s.military.armies['army-2']!,
          regiments: s.military.armies['army-2']!.regiments.map((r) => ({
            ...r,
            mercenary: { ends: s.day + 300, totalDays: 0 },
          })),
        },
      },
    },
  }
  s = setStock(s, 'south', 'gold', -fixed(10))
  const first = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(first.military.armies['army-2']).toBeUndefined()
  expect(first.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['levy', 'knight'])
  // Still in debt at the next think: the levy, the weaker, goes.
  const again = aiDay({ ...eveOfSouth(first), day: eveOfSouth(first).day + 1 }, rules)
  expect(again.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['knight'])
})

test('the game day runs the AI', () => {
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy', 'knight'])
  s = setStock(s, 'south', 'gold', -fixed(1000))
  const after = advanceDay(eveOfSouth(s), rules)
  expect(after.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['knight'])
})

test('a profile comes from the countries table, else a dormant country rebel_state, else its faction, else defensive', () => {
  expect(profileOf(rules, 'north').id).toBe('defensive')
  expect(profileOf(rules, 'south').id).toBe('southern')
  const p = profileOf(rules, 'south')
  expect(isRival(rules, p, 'north')).toBe(true)
  expect(isFriend(rules, p, 'north')).toBe(false)
})

test('a think takes the war moves: south starts souring its relationship with north, its rival', () => {
  const s = withRelation(withPower(onlyArmies(game(), []), 'south', 50), 'south', 'north', 50)
  const after = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(after.diplomacy.actions).toContainEqual({ from: 'south', to: 'north', kind: 'damage' })
})
