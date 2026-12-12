import { expect, test } from 'vitest'
import { civilWarProvinces } from './civil-war'
import { newGame, type GameState } from './game'
import { testRules } from './test-rules'

const rules = testRules()

/** North owning `owned` (a its capital), the rest south's. */
function owning(owned: readonly string[]): GameState {
  const s = newGame(rules, 1, 'north')
  const provinces = { ...s.provinces }
  for (const key of ['a', 'b', 'c', 'd', 'e']) {
    provinces[key] = { ...provinces[key]!, owner: owned.includes(key) ? 'north' : 'south' }
  }
  return { ...s, provinces }
}

test('a civil war takes the third of provinces furthest from the capital', () => {
  // a's neighbors are b and d; b's e; d's c.
  expect(civilWarProvinces(owning(['a', 'b', 'e']), rules, 'north')).toEqual(['e'])
  // c and e both two steps away: the lower ID.
  expect(civilWarProvinces(owning(['a', 'b', 'c', 'd', 'e']), rules, 'north')).toEqual(['c'])
  // The path runs over the country's own provinces: e, cut off by south's b, is furthest.
  expect(civilWarProvinces(owning(['a', 'c', 'd', 'e']), rules, 'north')).toEqual(['e'])
})

test('a civil war never takes the capital', () => {
  expect(civilWarProvinces(owning(['a', 'b']), rules, 'north')).toEqual([])
  const s = owning(['a', 'b', 'e'])
  const far = {
    ...s,
    countries: { ...s.countries, north: { ...s.countries.north!, capital: 'e' } },
  }
  expect(civilWarProvinces(far, rules, 'north')).toEqual(['a'])
})
