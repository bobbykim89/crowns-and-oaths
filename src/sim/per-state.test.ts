import { expect, test } from 'vitest'
import { newGame } from './game'
import { perState } from './per-state'
import { testRules } from './test-rules'

test('a figure is worked out once for each state, rules and country', () => {
  const calls: string[] = []
  const figure = perState((state, _rules, country) => {
    calls.push(country)
    return state.day
  })
  const rules = testRules()
  const a = newGame(rules, 1, 'north')
  const b = { ...a, day: a.day + 1 }
  expect([figure(a, rules, 'north'), figure(a, rules, 'north')]).toEqual([a.day, a.day])
  expect(calls).toEqual(['north'])
  expect(figure(b, rules, 'north')).toBe(b.day)
  expect(figure(a, rules, 'south')).toBe(a.day)
  figure(a, testRules(), 'north')
  figure(a, testRules(), 'north')
  expect(calls).toEqual(['north', 'north', 'south', 'north', 'north'])
})
