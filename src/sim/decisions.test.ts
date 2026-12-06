import { expect, test } from 'vitest'
import { decisionProblems } from './decisions'
import { fixed } from './fixed'
import { newGame } from './game'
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
