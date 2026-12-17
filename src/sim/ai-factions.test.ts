import { expect, test } from 'vitest'
import { attacksOf, meterTargetOf, temperamentOf } from './ai-factions'
import type { AiProfile, MeterTarget, Temperament } from './ai-rules'
import { fixed, percent } from './fixed'
import { newGame, type GameRules } from './game'
import { testProfile, testRules, TEST_AI_RULES, withTemperament, withWar } from './test-rules'

const calm: Temperament = {
  id: 'calm',
  chance: percent(0),
  pactsWithNeighbours: true,
  decisions: [],
}
const bold: Temperament = {
  id: 'bold',
  chance: percent(100),
  attacks: 'rivalsAndNeighbours',
  pactsWithNeighbours: false,
  decisions: [],
}

/** North and south both use `kingdom`, whose temperaments are calm (never) and bold (always). */
function kingdoms(profile: Partial<AiProfile> = {}): GameRules {
  const kingdom = testProfile('kingdom', {
    attacks: 'rivals',
    habits: { temperament: { kinds: [calm, bold] } },
    ...profile,
  })
  return {
    ...testRules(),
    ai: {
      ...TEST_AI_RULES,
      profiles: [...TEST_AI_RULES.profiles, kingdom],
      countries: { north: 'kingdom', south: 'kingdom' },
    },
  }
}

test('temperaments roll from their own dice', () => {
  const rules = kingdoms()
  const on = newGame(rules, 1, 'north', { ai: true })
  // Every AI country whose profile has temperaments gets one, by its chances; the player gets none.
  expect(on.factions.south!.temperament).toBe('bold')
  expect(on.factions.north!.temperament).toBeUndefined()
  expect(temperamentOf(on, rules, 'south')).toEqual(bold)
  expect(temperamentOf(on, rules, 'north')).toBeNull()
  expect(newGame(rules, 1, 'north', { ai: true }).factions).toEqual(on.factions)
  // With the AI off none is rolled, and the game's own dice are the same as with it on.
  const off = newGame(rules, 1, 'north')
  expect(off.factions.south!.temperament).toBeUndefined()
  expect(off.dice).toEqual(on.dice)
  // A country whose profile has none gets none.
  expect(newGame(testRules(), 1, null, { ai: true }).factions.south!.temperament).toBeUndefined()
})

test("a temperament's attacks rule stands in for its profile's", () => {
  const rules = kingdoms()
  const s = newGame(rules, 1, null)
  expect(attacksOf(s, rules, 'south')).toBe('rivals')
  expect(attacksOf(withTemperament(s, 'south', 'bold'), rules, 'south')).toBe('rivalsAndNeighbours')
  // Calm names no attacks rule: the profile's stands.
  expect(attacksOf(withTemperament(s, 'south', 'calm'), rules, 'south')).toBe('rivals')
})

test('the meter target is its war band while it is at war', () => {
  const rules = testRules()
  const target: MeterTarget = {
    id: 'casteRigidity',
    min: fixed(60),
    max: fixed(100),
    war: { min: fixed(0), max: fixed(40) },
  }
  const s = newGame(rules, 1, null)
  expect(meterTargetOf(s, 'south', target)).toEqual({ min: fixed(60), max: fixed(100) })
  const war = withWar(s, ['south'], ['north'])
  expect(meterTargetOf(war, 'south', target)).toEqual({ min: fixed(0), max: fixed(40) })
  const peaceOnly: MeterTarget = { id: target.id, min: target.min, max: target.max }
  expect(meterTargetOf(war, 'south', peaceOnly)).toEqual({ min: fixed(60), max: fixed(100) })
})
