import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { newGame } from './game'
import { factionOf, hasRegionalMeter, isDormant, metersOf, whoMatches } from './faction-rules'
import { BOND_METER, REGIONAL_METER, testRules, withFaction } from './test-rules'

const mood = {
  id: 'mood',
  min: 0,
  max: fixed(100),
  start: fixed(40),
  drift: 0,
  inputs: [],
  bands: [{ from: 0, effects: [] }],
  triggers: [],
}

test('a country of a faction has its meters, starting from data', () => {
  const rules = withFaction(testRules(), 'north', 'testers', [mood])
  expect(factionOf(rules, 'north')).toBe('testers')
  expect(factionOf(rules, 'south')).toBeNull()
  expect(metersOf(rules, 'north').map((m) => m.id)).toEqual(['mood'])
  expect(metersOf(rules, 'south')).toEqual([])
  const game = newGame(rules, 1, 'north')
  expect(game.factions.north!.meters.mood).toEqual({ value: fixed(40), lean: null })
  expect(game.factions.north!.bonuses).toEqual({})
  expect(game.factions.south!.meters).toEqual({})
})

test("a scenario's start for a country wins over the meter's", () => {
  const rules = withFaction(testRules(), 'north', 'testers', [mood], { north: { mood: fixed(70) } })
  expect(newGame(rules, 1, 'north').factions.north!.meters.mood!.value).toBe(fixed(70))
})

test('a dormant country starts with no provinces and its meters at their start', () => {
  const rules = withFaction(testRules(), 'rebelland', 'testers', [mood], {}, ['rebelland'])
  const game = newGame(rules, 1, 'north')
  expect(Object.values(game.provinces).some((p) => p.owner === 'rebelland')).toBe(false)
  expect(game.countries.rebelland!.capital).toBeNull()
  expect(game.factions.rebelland!.meters.mood!.value).toBe(fixed(40))
})

test('a dormant country sleeps while it holds no province, and only a dormant one', () => {
  const rules = withFaction(testRules(), 'rebelland', 'testers', [mood], {}, ['rebelland'])
  const game = newGame(rules, 1, 'north')
  expect(isDormant(game, rules, 'rebelland')).toBe(true)
  expect(isDormant(game, rules, 'north')).toBe(false)
  const key = Object.keys(game.provinces).find((k) => game.provinces[k]!.owner === 'north')!
  const woken = {
    ...game,
    provinces: { ...game.provinces, [key]: { ...game.provinces[key]!, owner: 'rebelland' } },
  }
  expect(isDormant(woken, rules, 'rebelland')).toBe(false)
})

test('who names a country or its faction', () => {
  const rules = withFaction(testRules(), 'north', 'testers', [])
  expect(whoMatches(rules, null, 'south')).toBe(true)
  expect(whoMatches(rules, ['testers'], 'north')).toBe(true)
  expect(whoMatches(rules, ['testers'], 'south')).toBe(false)
  expect(whoMatches(rules, ['south'], 'south')).toBe(true)
})

test("a sleeping country rolls no advisor candidates, so the start's dice are as without it", () => {
  const rules = withFaction(testRules(), 'rebelland', 'testers', [mood], {}, ['rebelland'])
  const game = newGame(rules, 1, 'north')
  expect(Object.values(game.countries.rebelland!.candidates).flat()).toEqual([])
  expect(game.dice).toEqual(newGame(testRules(), 1, 'north').dice)
})

test('only a faction with a regional meter has one', () => {
  let rules = withFaction(testRules(), 'north', 'masters', [mood, REGIONAL_METER])
  rules = withFaction(rules, 'south', 'settlers', [BOND_METER])
  expect(hasRegionalMeter(rules, 'north')).toBe(true)
  expect(hasRegionalMeter(rules, 'south')).toBe(false)
  expect(hasRegionalMeter(rules, 'east')).toBe(false)
})
