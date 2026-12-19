import { expect, test } from 'vitest'
import { think } from './ai'
import { integrationMove } from './ai-integration'
import { emptyLedger } from './economy-state'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { setRevolt, setStock, testRules, withProvince } from './test-rules'

// The AI's integration: one a think, its most populous non-core it may start, keeping its gold reserve.

const rules = testRules()

/** North, with `gold` gold and last month's bills `bills`, holding a (100,000) and b (200,000) as non-cores past their wait. */
function holding(gold = 1_000, bills = 0): GameState {
  let s = newGame(rules, 1, null, { ai: true })
  const conquest = { from: 'south', integrateOn: s.day, integration: null }
  s = withProvince(s, 'a', { population: 100_000, conquest })
  s = withProvince(s, 'b', { population: 200_000, conquest })
  s = setStock(s, 'north', 'gold', fixed(gold))
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, upkeep: -fixed(bills) } }
  return { ...s, countries: { ...s.countries, north: { ...s.countries.north!, lastMonth } } }
}

const integrate = (province: string) => ({ type: 'integrateProvince', province })

test('the AI integrates its most populous non-core it may start', () => {
  expect(integrationMove(holding(), rules, 'north')).toEqual(integrate('b'))
})

test('the AI skips a non-core it may not start', () => {
  const s = holding()
  const conquest = s.provinces.b!.conquest!
  expect(integrationMove(withProvince(s, 'b', { occupier: 'south' }), rules, 'north')).toEqual(
    integrate('a'),
  )
  expect(integrationMove(setRevolt(s, 'b'), rules, 'north')).toEqual(integrate('a'))
  const later = withProvince(s, 'b', { conquest: { ...conquest, integrateOn: s.day + 30 } })
  expect(integrationMove(later, rules, 'north')).toEqual(integrate('a'))
})

test('the AI keeps its reserve', () => {
  // b costs 100 gold; 6 months of 10 gold bills is a 60 gold reserve.
  expect(integrationMove(holding(159, 10), rules, 'north')).toBeNull()
  expect(integrationMove(holding(160, 10), rules, 'north')).toEqual(integrate('b'))
})

test('one think starts one integration', () => {
  const s = think(holding(), rules, 'north')
  const running = ['a', 'b'].filter((p) => s.provinces[p]!.conquest?.integration)
  expect(running).toEqual(['b'])
})
