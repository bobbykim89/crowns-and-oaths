import { expect, test } from 'vitest'
import { aiChoice, effectsScore } from './ai-choices'
import type { EventTargets } from './economy-state'
import type { Effect, GameEvent } from './event-rules'
import { fixed, mul, percent } from './fixed'
import { applyCommand } from './commands'
import { pairKey } from './diplomacy-rules'
import { newGame, type GameState } from './game'
import { setStock, testRules, withSeaLane } from './test-rules'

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

test('a building lost counts as its price, so the AI repairs one it can pay for', () => {
  // An earthquake in south's capital: repair for half the office's gold, or lose it.
  const at: EventTargets = { ...none, province: 'c', building: 'tax_office' }
  const office = rules.buildings.find((b) => b.id === 'tax_office')!
  const price = office.cost.gold + mul(office.cost.goods, rules.trade.values.goods)
  const lose = effectsScore(s, rules, 'south', [{ kind: 'loseBuilding' }], at)
  expect(lose).toBeCloseTo(effectsScore(s, rules, 'south', [{ kind: 'gold', amount: -price }], at))
  const repair = effectsScore(
    s,
    rules,
    'south',
    [{ kind: 'gold', buildingShare: -percent(50) }],
    at,
  )
  expect(repair).toBeGreaterThan(lose)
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

// East, with no profile of its own (the defensive one: no friends or rivals), beside a sea lane: north holds e
// on north_sea, south holds c on south_sea, and south sells food to north by sea. No shore has a defense.
const lane = withSeaLane((r) => {
  r.countries.push('east')
  r.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
  r.military.countryRoster.east = 'test'
  r.start.dynasties.east = {
    house: null,
    ruler: { given: 'gus', sex: 'male', age: 45, regnal: 1, trait: 'pious' },
    spouse: { given: 'fay', age: 40 },
    children: [],
  }
  r.start.owners.d = 'east'
  r.start.relations.value[pairKey('north', 'east')] = fixed(20)
  r.start.relations.value[pairKey('south', 'east')] = fixed(70)
})

function laned(): GameState {
  const s = setStock(
    setStock(newGame(lane, 1, null), 'south', 'gold', fixed(1000)),
    'south',
    'food',
    fixed(100_000),
  )
  const command = { type: 'openRoute', partner: 'north', good: 'food', direction: 'sell' } as const
  const result = applyCommand(s, lane, 'south', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const eastScore = (state: GameState, effects: readonly Effect[]) =>
  effectsScore(state, lane, 'east', effects, none)

const raiders = (over: Partial<Extract<Effect, { kind: 'raiders' }>> = {}): Effect => ({
  kind: 'raiders',
  targets: ['north', 'south'],
  chance: percent(70),
  taxMonths: 3,
  relation: fixed(-20),
  claimBelow: fixed(0),
  success: { id: 'plundered', effects: [] },
  failure: { id: 'caught', effects: [] },
  ...over,
})

test('the AI counts the plunder the Raiders would bring home', () => {
  const s = laned()
  expect(eastScore(s, [raiders({ taxMonths: 0 })])).toBeCloseTo(0)
  expect(eastScore(s, [raiders()])).toBeGreaterThan(0)
})

test('the AI counts the claim a caught raid would give against it', () => {
  const s = laned()
  // Each shore undefended: caught 30% of the time, and then the target gains a claim on it (-15).
  const safe = eastScore(s, [raiders()])
  expect(eastScore(s, [raiders({ claimBelow: fixed(101) })])).toBeCloseTo(safe - 0.3 * 15)
  // With nothing to strike, the Raiders score nothing.
  expect(eastScore(s, [raiders({ targets: ['east'] })])).toBe(0)
})

const estrangement = (over: Partial<Extract<Effect, { kind: 'estrangement' }>> = {}): Effect => ({
  kind: 'estrangement',
  targets: ['north', 'south'],
  chance: percent(60),
  convoyChance: percent(10),
  relation: fixed(-25),
  exposed: fixed(-20),
  claimBelow: fixed(30),
  success: { id: 'estranged', effects: [{ kind: 'stability', points: fixed(4) }] },
  failure: { id: 'exposed', effects: [{ kind: 'stability', points: fixed(-2) }] },
  ...over,
})

test('the AI weighs an Estrangement by its stated chance and the claims a failure gives', () => {
  const s = laned()
  // South, the only one with a moving sea route, is the victim, dressed as north. 60% of +4; 40% of -2 and
  // north's claim (east and north at 20, less 20, fall below 30): 2.4 + 0.4 × (-2 - 15).
  expect(eastScore(s, [estrangement()])).toBeCloseTo(-4.4)
  // A convoy on south's route: 10% of +4 and 90% of -17.
  const route = s.trade.routes.find((r) => r.owner === 'south')!.id
  const convoy = {
    id: 'operation-1',
    country: 'south',
    kind: 'convoy' as const,
    zones: [],
    route,
    fleets: [],
    victims: [],
  }
  const guarded = { ...s, navy: { ...s.navy, operations: { 'operation-1': convoy } } }
  expect(eastScore(guarded, [estrangement()])).toBeCloseTo(-14.9)
  // With one target holding land there is nothing to strike: nothing is scored.
  expect(eastScore(s, [estrangement({ targets: ['north'] })])).toBe(0)
})
