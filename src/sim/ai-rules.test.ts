import { expect, test } from 'vitest'
import { attacksOf } from './ai-factions'
import {
  baseProfileOf,
  profileOf,
  rivalOf,
  stageOf,
  type AiProfile,
  type AiStage,
  type Temperament,
} from './ai-rules'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { testProfile, testRules, TEST_AI_RULES, withTemperament } from './test-rules'

const stage = (id: string, edit: Partial<AiStage> = {}): AiStage => ({
  id,
  claims: [],
  targets: { only: null, busyOnly: false, first: [] },
  next: [],
  ...edit,
})

const staged = testProfile('southern', {
  rivals: ['east'],
  attacks: 'rivals',
  stages: [
    stage('calm'),
    stage('bold', {
      rivals: ['north'],
      attacks: 'rivalsAndNeighbours',
      ratio: fixed(1.2),
      weights: { land: fixed(9) },
    }),
  ],
})

/** The test rules with these profiles (replacing any of the same id) and these countries' profiles. */
function aiWith(
  profiles: readonly AiProfile[],
  countries: Record<string, string> = {},
  edit: (r: GameRules) => GameRules = (r) => r,
): GameRules {
  const base = edit(testRules())
  const ids = new Set(profiles.map((p) => p.id))
  const kept = TEST_AI_RULES.profiles.filter((p) => !ids.has(p.id))
  return {
    ...base,
    ai: {
      ...TEST_AI_RULES,
      profiles: [...kept, ...profiles],
      countries: { ...TEST_AI_RULES.countries, ...countries },
    },
  }
}

const inStage = (s: GameState, country: string, id: string): GameState => ({
  ...s,
  factions: { ...s.factions, [country]: { ...s.factions[country]!, stage: { id, held: [] } } },
})

test('a country with no stage recorded is in its profile’s first stage', () => {
  const r = aiWith([staged])
  const s = newGame(r, 1, null)
  expect(stageOf(s, r, 'south')!.id).toBe('calm')
  expect(profileOf(s, r, 'south').rivals).toEqual(['east'])
})

test('a recorded stage’s overrides sit on top of the profile', () => {
  const r = aiWith([staged])
  const s = inStage(newGame(r, 1, null), 'south', 'bold')
  const p = profileOf(s, r, 'south')
  expect(p.rivals).toEqual(['north'])
  expect(p.attacks).toBe('rivalsAndNeighbours')
  expect(p.ratio).toBe(fixed(1.2))
  expect(p.weights.land).toBe(fixed(9))
  expect(p.weights.gold).toBe(baseProfileOf(r, 'south').weights.gold)
  expect(p.friends).toEqual(baseProfileOf(r, 'south').friends)
})

test('a stage id the data no longer has reads as the first stage', () => {
  const r = aiWith([staged])
  const s = inStage(newGame(r, 1, null), 'south', 'gone')
  expect(stageOf(s, r, 'south')!.id).toBe('calm')
  expect(profileOf(s, r, 'south').rivals).toEqual(['east'])
})

test('a profile without stages has no stage', () => {
  const r = aiWith([testProfile('southern', { rivals: ['north'] })])
  const s = newGame(r, 1, null)
  expect(stageOf(s, r, 'south')).toBeNull()
  expect(profileOf(s, r, 'south')).toEqual(baseProfileOf(r, 'south'))
})

test('a stage’s attacks overrides the temperament’s; without one the temperament’s holds', () => {
  const content: Temperament = {
    id: 'content',
    chance: fixed(1),
    attacks: 'rivals',
    pactsWithNeighbours: true,
    decisions: [],
  }
  const tempered = testProfile('southern', {
    attacks: 'rivalsAndNeighbours',
    habits: { temperament: { kinds: [content] } },
    stages: [stage('first'), stage('unifier', { attacks: 'rivalsAndNeighbours' })],
  })
  const r = aiWith([tempered])
  const s = withTemperament(newGame(r, 1, null), 'south', 'content')
  expect(attacksOf(s, r, 'south')).toBe('rivals')
  expect(attacksOf(inStage(s, 'south', 'unifier'), r, 'south')).toBe('rivalsAndNeighbours')
})

test('a stage naming its own faction as rivals doesn’t make the country its own rival', () => {
  const kingdom = testProfile('kingdom', {
    stages: [stage('first'), stage('unifier', { rivals: ['kush'] })],
  })
  const r = aiWith([kingdom], { south: 'kingdom', north: 'kingdom' }, (x) => ({
    ...x,
    factions: { ...x.factions, of: { ...x.factions.of, south: 'kush', north: 'kush' } },
  }))
  const s = inStage(newGame(r, 1, null), 'south', 'unifier')
  expect(rivalOf(s, r, 'south', 'south')).toBe(false)
  expect(rivalOf(s, r, 'south', 'north')).toBe(true)
  expect(rivalOf(newGame(r, 1, null), r, 'south', 'north')).toBe(false)
})

test('a stage’s priorities replace its profile’s', () => {
  const armed = { army: fixed(0.6), navy: 0, building: fixed(0.2), trade: fixed(0.2) }
  const r = aiWith([
    testProfile('southern', { stages: [stage('calm'), stage('bold', { priorities: armed })] }),
  ])
  const s = newGame(r, 1, null)
  expect(profileOf(s, r, 'south').priorities).toEqual(testProfile('southern').priorities)
  expect(profileOf(inStage(s, 'south', 'bold'), r, 'south').priorities).toEqual(armed)
})
