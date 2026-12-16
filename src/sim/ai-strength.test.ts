import { expect, test } from 'vitest'
import { strengthOf } from './ai-strength'
import { mulWide } from './fixed'
import { newGame } from './game'
import { addArmy, onlyArmies, testRules } from './test-rules'

const rules = testRules()

test('strength weighs soldiers by the average of their attack and defense', () => {
  let s = onlyArmies(newGame(rules, 1, 'north'), [])
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'knight'])
  s = addArmy(s, rules, 'army-2', 'south', 'c', ['levy'])
  const size = rules.military.regimentSize
  // A levy 2/2 weighs 2 a soldier; a knight 10/7, 8.5.
  const levy = mulWide(size, 2_000_000)
  const knight = mulWide(size, 8_500_000)
  expect(strengthOf(s, rules, ['north'])).toBe(levy + knight)
  expect(strengthOf(s, rules, ['north', 'south'])).toBe(levy + knight + levy)
  expect(strengthOf(s, rules, [])).toBe(0)
})
