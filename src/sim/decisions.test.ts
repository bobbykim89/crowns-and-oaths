import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { decisionProblems, monthsUntil } from './decisions'
import { fixed } from './fixed'
import { newGame } from './game'
import { monthsToDays } from './modifiers'
import { normal, setStability, setStock, testRules, withRules } from './test-rules'

const g = () => normal(newGame(testRules(), 1, 'north'))
const festival = testRules().decisions[0]!

test('a decision the country can take has no problems', () => {
  expect(decisionProblems(g(), testRules(), 'north', festival)).toEqual([])
})

test('every unmet reason is listed', () => {
  const rules = withRules((r) => {
    r.decisions[0]!.conditions = [{ kind: 'stabilityAtLeast', points: fixed(60) }] as never
  })
  const s = setStock(setStability(g(), 'north', fixed(40)), 'north', 'gold', 0)
  expect(decisionProblems(s, rules, 'north', rules.decisions[0]!).map((p) => p.reason)).toEqual([
    'ui.decision.conditions',
    'ui.event.needGold',
  ])
})

test('months left reads back the months that were set, and rounds part of a month up', () => {
  const rules = testRules()
  for (const months of [1, 6, 8, 12, 41, 60]) {
    expect(monthsUntil(rules, 100, 100 + monthsToDays(rules, months))).toBe(months)
  }
  expect(monthsUntil(rules, 100, 100 + monthsToDays(rules, 6) - 1)).toBe(6)
  expect(monthsUntil(rules, 100, 100 + monthsToDays(rules, 6) + 1)).toBe(7)
  expect(monthsUntil(rules, 100, 101)).toBe(1)
  expect(monthsUntil(rules, 100, 100)).toBe(0)
})

test("a once-only decision can't be taken twice, however long ago", () => {
  const once = { ...festival, once: true as const, cooldownMonths: 0 }
  expect(decisionProblems(g(), testRules(), 'north', once)).toEqual([])
  const taken = applyCommand(
    g(),
    withRules((r) => {
      r.decisions[0] = once as never
    }),
    'north',
    { type: 'takeDecision', decision: festival.id },
  )
  if (!taken.ok) throw new Error(taken.refusal.reason)
  const later = { ...taken.state, day: taken.state.day + 10_000 }
  expect(decisionProblems(later, testRules(), 'north', once).map((p) => p.reason)).toEqual([
    'ui.decision.taken',
  ])
})
