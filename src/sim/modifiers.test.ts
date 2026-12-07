import { expect, test } from 'vitest'
import type { Modifier } from './economy-state'
import { fixed, percent } from './fixed'
import { newGame } from './game'
import { modifierTotal, monthsToDays } from './modifiers'
import { normal, runDays, testRules, withModifier } from './test-rules'

const g = () => normal(newGame(testRules(), 1))

const festival = (until: number, amount = fixed(10)): Modifier => ({
  from: 'decision',
  source: 'royal_festival',
  kind: 'stabilityTarget',
  amount,
  province: null,
  until,
})

test('a month is a twelfth of the year in days', () => {
  expect(monthsToDays(testRules(), 12)).toBe(365)
  expect(monthsToDays(testRules(), 6)).toBe(183)
  expect(monthsToDays(testRules(), 1)).toBe(30)
})

test('a newer modifier from the same source replaces the older', () => {
  let s = withModifier(g(), 'north', festival(1000))
  s = withModifier(s, 'north', festival(2000))
  const north = s.countries.north!
  expect(north.modifiers).toHaveLength(1)
  expect(north.modifiers[0]!.until).toBe(2000)
  expect(modifierTotal(north, 'stabilityTarget', null)).toBe(fixed(10))
})

test('modifiers from different sources add up', () => {
  let s = withModifier(g(), 'north', festival(1000))
  s = withModifier(s, 'north', { ...festival(1000), from: 'event', source: 'peasant_unrest' })
  expect(modifierTotal(s.countries.north!, 'stabilityTarget', null)).toBe(fixed(20))
})

test('a modifier ends on the first 1st on or after its end day', () => {
  const start = g()
  // Ends on 21 January: it lasts through the 31st and is gone on 1 February.
  let s = withModifier(start, 'north', festival(start.day + 20))
  s = runDays(s, 30)
  expect(s.countries.north!.modifiers).toHaveLength(1)
  s = runDays(s, 1)
  expect(s.countries.north!.modifiers).toHaveLength(0)
})

test('a province modifier counts only for its province', () => {
  const s = withModifier(g(), 'north', {
    from: 'event',
    source: 'bandits',
    kind: 'tax',
    amount: percent(-50),
    province: 'b',
    until: 10_000_000,
  })
  const north = s.countries.north!
  expect(modifierTotal(north, 'tax', 'b')).toBe(percent(-50))
  expect(modifierTotal(north, 'tax', 'a')).toBe(0)
  expect(modifierTotal(north, 'tax', null)).toBe(0)
})

test('a new game records the player', () => {
  expect(newGame(testRules(), 1, 'north').player).toBe('north')
  expect(newGame(testRules(), 1).player).toBeNull()
})
