import { expect, test } from 'vitest'
import { aiChoice, effectsScore } from './ai-choices'
import type { EventTargets } from './economy-state'
import type { Effect, GameEvent } from './event-rules'
import { fixed, percent } from './fixed'
import { newGame } from './game'
import { testRules } from './test-rules'

// South uses the `southern` profile (rival north) with the base game's default weights.
const rules = testRules()
const s = newGame(rules, 1, null, { ai: true })
const none: EventTargets = {
  province: null,
  building: null,
  advisorType: null,
  advisor: null,
  person: null,
  subject: null,
  matches: [],
}
const score = (effects: readonly Effect[]) => effectsScore(s, rules, 'south', effects, none)

test('stability counts its points, a relation its sign with a rival', () => {
  expect(score([{ kind: 'stability', points: fixed(2) }])).toBeCloseTo(2)
  expect(score([{ kind: 'relation', with: 'north', amount: fixed(10) }])).toBeCloseTo(-2)
  expect(score([])).toBe(0)
})

test('gold counts in months of tax, times the gold weight', () => {
  // The unit events and decisions price in; before the first month ends, a month at today's rate.
  expect(score([{ kind: 'gold', months: fixed(2) }])).toBeCloseTo(6)
  expect(score([{ kind: 'gold', months: fixed(-1) }])).toBeCloseTo(-3)
})

test("a gamble's outcomes count by their stated chances", () => {
  const gamble: Effect = {
    kind: 'gamble',
    outcomes: [
      { id: 'won', chance: percent(50), effects: [{ kind: 'stability', points: fixed(4) }] },
      { id: 'lost', chance: percent(50), effects: [{ kind: 'stability', points: fixed(-2) }] },
    ],
  }
  expect(score([gamble])).toBeCloseTo(1)
})

test('the best allowed option wins, and a tie goes to the default', () => {
  const event: GameEvent = {
    id: 'pick',
    scope: 'country',
    who: null,
    conditions: [],
    weight: 0,
    cooldownMonths: 0,
    defaultOption: 'second',
    options: [
      { id: 'first', effects: [{ kind: 'stability', points: fixed(1) }] },
      { id: 'second', effects: [{ kind: 'stability', points: fixed(1) }] },
      {
        id: 'barred',
        effects: [{ kind: 'stability', points: fixed(9) }],
        conditions: [{ kind: 'flag', id: 'never', is: true }],
      },
    ],
  }
  expect(aiChoice(s, rules, 'south', event, none).id).toBe('second')
  const better = {
    ...event,
    options: [
      ...event.options
        .slice(0, 1)
        .map((o) => ({ ...o, effects: [{ kind: 'stability' as const, points: fixed(3) }] })),
      ...event.options.slice(1),
    ],
  }
  expect(aiChoice(s, rules, 'south', better, none).id).toBe('first')
})

test('the AI weighs an Estrangement by its stated chance', () => {
  const estrangement: Effect = {
    kind: 'estrangement',
    targets: ['north'],
    chance: percent(60),
    convoyChance: percent(10),
    relation: fixed(-25),
    exposed: fixed(-20),
    claimBelow: fixed(30),
    success: { id: 'estranged', effects: [{ kind: 'stability', points: fixed(4) }] },
    failure: { id: 'exposed', effects: [{ kind: 'stability', points: fixed(-2) }] },
  }
  // 60% of 4, and 40% of -2.
  expect(score([estrangement])).toBeCloseTo(1.6)
})
