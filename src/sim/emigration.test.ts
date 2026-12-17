import { expect, test } from 'vitest'
import { emigrationYear } from './emigration'
import { fixed, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { cedeProvince } from './ownership'
import { runDays, setRevolt, setStability, withColonies, withProvince } from './test-rules'

// Emigration: each 1 January the player's mainland loses a share of its people to its colonies.

const rules: GameRules = withColonies((r) => {
  r.factions.emigration = {
    faction: 'leon',
    share: percent(0.2),
    belowStability: fixed(40),
    times: 2,
  }
})

/** North (Leon, the player): mainland a 150,000, b 100,000, e 105,000; colony d 150,000. */
const start = (player = 'north'): GameState =>
  setStability(newGame(rules, 1, player), 'north', fixed(50))

const people = (s: GameState) =>
  Object.values(s.provinces).reduce((sum, p) => sum + p.population, 0)

const notices = (s: GameState) => s.countries.north!.pending.filter((p) => p.kind === 'notice')

test('each 1 January 0.2% of the mainland moves to the colonies', () => {
  const s = start()
  const after = emigrationYear(s, rules)
  expect(after.provinces.a!.population).toBe(150_000 - 300)
  expect(after.provinces.b!.population).toBe(100_000 - 200)
  expect(after.provinces.e!.population).toBe(105_000 - 210)
  expect(after.provinces.d!.population).toBe(150_000 + 710)
  expect(people(after)).toBe(people(s))
  expect(notices(after)).toMatchObject([{ notice: 'emigrated', country: 'north', people: 710 }])
})

test('below stability 40 twice as many leave', () => {
  const after = emigrationYear(setStability(start(), 'north', fixed(39)), rules)
  expect(after.provinces.d!.population).toBe(150_000 + 1_420)
})

test('the emigrants spread over the colonies by population', () => {
  // g settled with 40,000: d takes 150/190 of the 710, g the rest.
  const s = withProvince(start(), 'g', { owner: 'north', colony: true })
  const after = emigrationYear(s, rules)
  expect(after.provinces.d!.population - 150_000).toBe(561)
  expect(after.provinces.g!.population - 40_000).toBe(149)
  expect(people(after)).toBe(people(s))
})

test('nobody moves without colonies, or without a mainland', () => {
  const noColonies = cedeProvince(start(), rules, 'd', 'south')
  expect(emigrationYear(noColonies, rules)).toEqual(noColonies)
  let onlyColonies = start()
  for (const p of ['b', 'e', 'a']) onlyColonies = cedeProvince(onlyColonies, rules, p, 'south')
  expect(emigrationYear(onlyColonies, rules)).toEqual(onlyColonies)
})

test("an AI Leon's people emigrate on 1 January, and the player hears nothing of it", () => {
  const ai = start('south')
  const after = emigrationYear(ai, rules)
  expect(after.provinces.d!.population).toBeGreaterThan(ai.provinces.d!.population)
  expect(people(after)).toBe(people(ai))
  expect(after.countries.south!.pending).toEqual([])
  expect(after.countries.north!.pending).toEqual(ai.countries.north!.pending)
})

test('colonies in revolt take nobody; with all in revolt, nobody moves', () => {
  const s = setRevolt(withProvince(start(), 'g', { owner: 'north', colony: true }), 'd')
  const after = emigrationYear(s, rules)
  expect(after.provinces.d!.population).toBe(150_000)
  expect(after.provinces.g!.population).toBe(40_000 + 710)
  const allRisen = setRevolt(start(), 'd')
  expect(emigrationYear(allRisen, rules)).toEqual(allRisen)
})

test('a mainland province in revolt sends nobody, and one of 1 person loses nobody', () => {
  const s = withProvince(setRevolt(start(), 'b'), 'e', { population: 1 })
  const after = emigrationYear(s, rules)
  expect(after.provinces.b!.population).toBe(100_000)
  expect(after.provinces.e!.population).toBe(1)
  expect(after.provinces.d!.population).toBe(150_000 + 300)
  expect(people(after)).toBe(people(s))
})

test('emigration comes each 1 January, not before', () => {
  const s = start()
  const emigrated = (x: GameState) => notices(x).some((p) => p.notice === 'emigrated')
  expect(emigrated(runDays(s, 364, rules))).toBe(false)
  expect(emigrated(runDays(s, 366, rules))).toBe(true)
})
