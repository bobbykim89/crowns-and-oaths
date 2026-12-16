import { expect, test } from 'vitest'
import { settingMoves, wantedTaxLevel } from './ai-economy'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { addArmy, testRules, withEast, withProvince } from './test-rules'

const rules = testRules()
const game = () => newGame(rules, 1, 'north', { ai: true })

/** `country` at `stability`, on `taxLevel` if given. */
function at(s: GameState, country: string, stability: number, taxLevel?: string): GameState {
  const here = s.countries[country]!
  const changed = { ...here, stability: fixed(stability), taxLevel: taxLevel ?? here.taxLevel }
  return { ...s, countries: { ...s.countries, [country]: changed } }
}

const picks = (s: GameState, country: string) =>
  settingMoves(s, rules, country).flatMap((c) => (c.type === 'pickResearch' ? [c.project] : []))

test('the tax level follows stability: high from 60 with no revolt, low below 30, else moderate', () => {
  const s = game()
  expect(wantedTaxLevel(at(s, 'north', 60), rules, 'north')).toBe('high')
  expect(
    wantedTaxLevel(withProvince(at(s, 'north', 60), 'b', { revolt: true }), rules, 'north'),
  ).toBe('moderate')
  expect(wantedTaxLevel(at(s, 'north', 29), rules, 'north')).toBe('low')
  expect(wantedTaxLevel(at(s, 'north', 45), rules, 'north')).toBe('moderate')
})

test('settings set the tax level only when it differs', () => {
  const s = game()
  const taxes = (t: GameState) =>
    settingMoves(t, rules, 'south').filter((c) => c.type === 'setTaxLevel')
  expect(taxes(at(s, 'south', 45, 'moderate'))).toEqual([])
  expect(taxes(at(s, 'south', 70, 'moderate'))).toEqual([{ type: 'setTaxLevel', level: 'high' }])
})

test('an AI picks the cheapest open project in each category its profile works in', () => {
  expect(picks(game(), 'south')).toEqual(['crop_rotation_1'])
})

test('military joins the categories while a reachable rival is stronger', () => {
  const s = addArmy(game(), rules, 'army-1', 'north', 'a', Array<string>(10).fill('knight'))
  expect(picks(s, 'south')).toEqual(['crop_rotation_1', 'drill_1'])
})

test('a category with an active project gets no pick', () => {
  const s = game()
  const here = s.research.south!
  const busy = {
    ...s,
    research: { ...s.research, south: { ...here, active: { production: 'deep_mining_1' } } },
  }
  expect(picks(busy, 'south')).toEqual([])
})

test('a country with no land or a dormant one gets no settings', () => {
  const r = withEast((x) => {
    x.factions = { ...x.factions, dormant: ['east'] }
  })
  const s = newGame(r, 1, 'north', { ai: true })
  expect(settingMoves(s, r, 'east')).toEqual([])
})
