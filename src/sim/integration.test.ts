import { expect, test } from 'vitest'
import { newGame, type GameState } from './game'
import { integrationCost } from './integration'
import { monthsToDays } from './modifiers'
import { cedeProvince } from './ownership'
import { testRules, withProvince } from './test-rules'

const rules = testRules()
const start = (): GameState => newGame(rules, 1, 'north')

test('a province costs 1 gold per 2,000 people, at least 25, and 12 months plus 1 per 25,000', () => {
  const cost = (population: number) =>
    integrationCost(withProvince(start(), 'b', { population }), rules, 'b')
  expect(cost(150_000)).toEqual({ gold: 75, months: 18 })
  expect(cost(10_000)).toEqual({ gold: 25, months: 12 })
  expect(cost(2_000_000)).toEqual({ gold: 1000, months: 92 })
  expect(cost(49_999)).toEqual({ gold: 25, months: 13 })
})

test('a province changing hands ends its integration, with no refund', () => {
  // South took b from north and is integrating it.
  let s = cedeProvince(start(), rules, 'b', 'south')
  const conquest = s.provinces.b!.conquest!
  s = withProvince(s, 'b', {
    conquest: { ...conquest, integration: { gold: 75, months: 18, days: 100 } },
  })
  const gold = s.countries.south!.stock.gold
  const later = { ...s, day: s.day + 400 }
  // Lost (left unowned here): no integration, a fresh wait, south's gold as it was.
  const lost = cedeProvince(later, rules, 'b', null)
  expect(lost.provinces.b!.conquest).toEqual({
    from: 'north',
    integrateOn: later.day + monthsToDays(rules, 5 * 12),
    integration: null,
  })
  expect(lost.countries.south!.stock.gold).toBe(gold)
  // Given back to north, whose core it was: a core again.
  expect(cedeProvince(later, rules, 'b', 'north').provinces.b!.conquest).toBeNull()
})
