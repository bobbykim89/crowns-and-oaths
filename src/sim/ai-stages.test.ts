import { expect, test } from 'vitest'
import { aiDay } from './ai'
import type { AiProfile, AiStage, StageCondition } from './ai-rules'
import { stageOf } from './ai-rules'
import { stageConditionHolds, stageStep } from './ai-stages'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import {
  setStability,
  testProfile,
  testRules,
  TEST_AI_RULES,
  withProvince,
  withWar,
} from './test-rules'

const stage = (id: string, edit: Partial<AiStage> = {}): AiStage => ({
  id,
  claims: [],
  targets: { only: null, busyOnly: false, first: [] },
  next: [],
  ...edit,
})

/** South calm until its stability has held at 50 or more for three thinks, then bold. */
const staged = testProfile('southern', {
  stages: [
    stage('calm', {
      next: [{ to: 'bold', months: 3, when: [{ kind: 'stabilityAtLeast', points: fixed(50) }] }],
    }),
    stage('bold'),
  ],
})

function aiWith(profiles: readonly AiProfile[]): GameRules {
  const base = testRules()
  const ids = new Set(profiles.map((p) => p.id))
  const kept = TEST_AI_RULES.profiles.filter((p) => !ids.has(p.id))
  return { ...base, ai: { ...TEST_AI_RULES, profiles: [...kept, ...profiles] } }
}

const r = aiWith([staged])

/** Thinks for south at these stabilities, one a month: its stage after each. */
function thinks(s: GameState, stabilities: readonly number[]): { stages: string[]; s: GameState } {
  const stages: string[] = []
  for (const points of stabilities) {
    s = stageStep(setStability(s, 'south', fixed(points)), r, 'south')
    stages.push(stageOf(s, r, 'south')!.id)
  }
  return { stages, s }
}

const holds = (s: GameState, rules: GameRules, c: StageCondition) =>
  stageConditionHolds(s, rules, 'south', c)

test('an exit changes the stage at the think its conditions have held for its months, not before', () => {
  const { stages, s } = thinks(newGame(r, 1, null), [60, 60, 60])
  expect(stages).toEqual(['calm', 'calm', 'bold'])
  const changes = s.log.filter((e) => e.kind === 'stageChanged')
  expect(changes).toEqual([
    {
      day: s.day,
      kind: 'stageChanged',
      country: 'south',
      profile: 'southern',
      from: 'calm',
      to: 'bold',
    },
  ])
  expect(s.factions.south!.stage).toEqual({ id: 'bold', held: [] })
})

test('the count goes back to 0 the first month a condition fails', () => {
  const { stages, s } = thinks(newGame(r, 1, null), [60, 60, 40, 60, 60])
  expect(stages).toEqual(['calm', 'calm', 'calm', 'calm', 'calm'])
  expect(s.factions.south!.stage).toEqual({ id: 'calm', held: [2] })
})

test('a profile without stages takes no step', () => {
  const plain = aiWith([testProfile('southern')])
  const s = newGame(plain, 1, null)
  expect(stageStep(s, plain, 'south')).toBe(s)
})

test('of: a named country’s conditions; a country gone or landless never meets them', () => {
  const s = newGame(r, 1, null)
  const northAtWar: StageCondition = {
    kind: 'of',
    country: 'north',
    conditions: [{ kind: 'atWar', is: true }],
  }
  expect(holds(s, r, northAtWar)).toBe(false)
  const war = withWar(s, ['north'], ['south'])
  expect(holds(war, r, northAtWar)).toBe(true)
  let landless = war
  for (const p of ['a', 'b', 'e']) landless = withProvince(landless, p, { owner: 'south' })
  expect(holds(landless, r, northAtWar)).toBe(false)
  const gone: StageCondition = { ...northAtWar, country: 'atlantis' }
  expect(holds(war, r, gone)).toBe(false)
})

test('of with ifGone: a country gone or landless reads as that value', () => {
  const s = newGame(r, 1, null)
  const northAtPeace: StageCondition = {
    kind: 'of',
    country: 'north',
    conditions: [{ kind: 'atWar', is: false }],
    ifGone: true,
  }
  expect(holds(s, r, northAtPeace)).toBe(true)
  expect(holds(withWar(s, ['north'], ['south']), r, northAtPeace)).toBe(false)
  let landless = withWar(s, ['north'], ['south'])
  for (const p of ['a', 'b', 'e']) landless = withProvince(landless, p, { owner: 'south' })
  expect(holds(landless, r, northAtPeace)).toBe(true)
  expect(holds(s, r, { ...northAtPeace, country: 'atlantis' })).toBe(true)
})

test('builtPerProvince: buildings and infrastructure levels, averaged over its land', () => {
  const condition: StageCondition = { kind: 'builtPerProvince', atLeast: fixed(2.5) }
  const built = (c: string[], infrastructure: number) => {
    let s = withProvince(newGame(r, 1, null), 'd', {
      owner: 'south',
      buildings: [],
      infrastructure: 0,
    })
    s = withProvince(s, 'c', { buildings: c, infrastructure })
    return holds(s, r, condition)
  }
  expect(built(['royal_palace', 'farm', 'market'], 2)).toBe(true)
  expect(built(['royal_palace', 'farm', 'market'], 1)).toBe(false)
  const landless = withProvince(newGame(r, 1, null), 'c', { owner: 'north' })
  expect(holds(landless, r, condition)).toBe(false)
})

test('lostWar: a peace within the months that the other side won', () => {
  const s0 = newGame(r, 1, null)
  const lost = {
    ...s0,
    log: [
      {
        day: s0.day,
        kind: 'peace' as const,
        war: { attacker: 'north', defender: 'south' },
        sides: { attackers: ['north'], defenders: ['south'] },
        winner: 'north',
        provinces: [],
      },
    ],
  }
  const twelve: StageCondition = { kind: 'lostWar', months: 12 }
  expect(holds(lost, r, twelve)).toBe(true)
  expect(holds({ ...lost, day: lost.day + monthsToDays(r, 12) + 1 }, r, twelve)).toBe(false)
  const won = { ...lost, log: [{ ...lost.log[0]!, winner: 'south' }] }
  expect(holds(won, r, twelve)).toBe(false)
  const white = { ...lost, log: [{ ...lost.log[0]!, winner: null }] }
  expect(holds(white, r, twelve)).toBe(false)
})

test('federationAtWar: whether any member is fighting', () => {
  const s0 = newGame(r, 1, null)
  const s = { ...s0, diplomacy: { ...s0.diplomacy, federation: ['north'] } }
  expect(holds(s, r, { kind: 'federationAtWar', is: false })).toBe(true)
  const war = withWar(s, ['north'], ['south'])
  expect(holds(war, r, { kind: 'federationAtWar', is: true })).toBe(true)
  expect(holds(war, r, { kind: 'federationAtWar', is: false })).toBe(false)
})

test('ownsHomeRegion: every province of the region its starting capital stands in', () => {
  const s = newGame(r, 1, null)
  expect(holds(s, r, { kind: 'ownsHomeRegion' })).toBe(false)
  expect(holds(withProvince(s, 'd', { owner: 'south' }), r, { kind: 'ownsHomeRegion' })).toBe(true)
})

test('the player’s country never changes stage', () => {
  let s = setStability(newGame(r, 1, 'south', { ai: true }), 'south', fixed(80))
  for (let i = 0; i < 120; i++) s = aiDay({ ...s, day: s.day + 1 }, r)
  expect(stageOf(s, r, 'south')!.id).toBe('calm')
})

// Phase 18g: an AI entering a stage whose claims cover the player's land makes the claim-on-us card.
const claiming = (calmClaims: readonly string[]) =>
  aiWith([
    testProfile('southern', {
      stages: [
        stage('calm', {
          claims: calmClaims,
          next: [
            { to: 'bold', months: 1, when: [{ kind: 'stabilityAtLeast', points: fixed(50) }] },
          ],
        }),
        stage('bold', { claims: ['west'] }),
      ],
    }),
  ])

test("an AI entering a stage whose claims cover the player's land makes the claim-on-us card", () => {
  const rules = claiming([])
  const s = stageStep(setStability(newGame(rules, 1, 'north'), 'south', fixed(80)), rules, 'south')
  expect(stageOf(s, rules, 'south')!.id).toBe('bold')
  expect(s.countries.north!.headlines).toEqual([
    { day: s.day, kind: 'claimOnUs', country: 'south' },
  ])
})

test('an AI already holding an old claim on the player makes none', () => {
  const rules = claiming(['west'])
  const s = stageStep(setStability(newGame(rules, 1, 'north'), 'south', fixed(80)), rules, 'south')
  expect(stageOf(s, rules, 'south')!.id).toBe('bold')
  expect(s.countries.north!.headlines).toEqual([])
})
