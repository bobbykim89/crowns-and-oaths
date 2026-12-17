import { expect, test } from 'vitest'
import { toNumber } from './fixed'
import { newGame } from './game'
import { provinceOutput } from './province-output'
import { normal, testRules, withBuildings } from './test-rules'

const rules = testRules()
const at = (difficulty: string, player = 'north') =>
  normal(newGame(rules, 1, player, { difficulty }))

test("a new game starts at the rules' default level", () => {
  expect(newGame(rules, 1, 'north').difficulty).toBe('journeyman')
})

test("Novice adds 20% to the player's production", () => {
  const easy = provinceOutput(at('novice'), rules, 'b')
  const even = provinceOutput(at('journeyman'), rules, 'b')
  // At base stability with no ruler, faction or coal term, the worked multiplier is 1: Novice makes it 1.2.
  expect(toNumber(easy.minerals)).toBeCloseTo(toNumber(even.minerals) * 1.2, 5)
  expect(toNumber(easy.goods)).toBeCloseTo(toNumber(even.goods) * 1.2, 5)
  const farmEasy = provinceOutput(at('novice'), rules, 'a')
  const farmEven = provinceOutput(at('journeyman'), rules, 'a')
  expect(toNumber(farmEasy.farming)).toBeCloseTo(toNumber(farmEven.farming) * 1.2, 5)
  expect(farmEasy.farmingParts.difficulty).toBeGreaterThan(0)
  expect(farmEven.farmingParts.difficulty).toBe(0)
})

test('difficulty changes what workshops make, not what they use', () => {
  const shop = (d: string) => provinceOutput(withBuildings(at(d), 'b', ['workshop']), rules, 'b')
  const easy = shop('novice')
  const even = shop('journeyman')
  expect(even.workshop.minerals).toBeGreaterThan(0)
  expect(easy.workshop.minerals).toBe(even.workshop.minerals)
  expect(toNumber(easy.workshop.goods)).toBeCloseTo(toNumber(even.workshop.goods) * 1.2, 5)
})

test("difficulty leaves the player's gold and the AI alone", () => {
  const hard = provinceOutput(at('master'), rules, 'b')
  const even = provinceOutput(at('journeyman'), rules, 'b')
  expect(hard.tax).toBe(even.tax)
  // South is not the player: its production is the same at every level.
  expect(provinceOutput(at('master'), rules, 'c')).toEqual(
    provinceOutput(at('journeyman'), rules, 'c'),
  )
})
