import { expect, test } from 'vitest'
import { daysInYear, fromDayNumber } from './calendar'
import {
  hasTreaty,
  isFederation,
  powerGain,
  relationOf,
  withRelationChange,
  type Treaty,
} from './diplomacy'
import { diplomacyDay } from './diplomacy-day'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import {
  editDynasty,
  runDays,
  testRules,
  withAdvisor,
  withEast,
  withRulerTrait,
  withRules,
} from './test-rules'

// North's queen starts Reserved (−20% diplomatic power); south has no ruler, so its refill is the base.
const rules = testRules()
const YEAR = daysInYear(rules.calendar)
const game = (r: GameRules = rules) => newGame(r, 1, 'north')
const withExterior = () =>
  withRules((r) => {
    r.advisors.types.push({
      id: 'exterior',
      stabilityPerStat: 0,
      taxPerStat: 0,
      corruptionCutPerStat: 0,
      powerPerStat: percent(4),
    })
  })

function withPower(state: GameState, country: string, power: number): GameState {
  const here = state.countries[country]!
  return {
    ...state,
    countries: { ...state.countries, [country]: { ...here, diplomaticPower: fixed(power) } },
  }
}

function withTreaty(state: GameState, treaty: Treaty): GameState {
  return {
    ...state,
    diplomacy: { ...state.diplomacy, treaties: [...state.diplomacy.treaties, treaty] },
  }
}

/** The same state on the next 1st of a month. */
function onNextFirst(state: GameState, r: GameRules = rules): GameState {
  let day = state.day + 1
  while (fromDayNumber(r.calendar, day).day !== 1) day++
  return { ...state, day }
}

const embassy = (from: string, to: string, since: number): Treaty => ({
  kind: 'embassy',
  from,
  to,
  since,
  until: null,
  rulers: null,
})

test('every pair starts at its value, the same from both sides', () => {
  const g = game(withEast())
  expect(relationOf(g, 'north', 'east')).toBe(fixed(20))
  expect(relationOf(g, 'east', 'north')).toBe(fixed(20))
  expect(relationOf(g, 'south', 'east')).toBe(fixed(70))
  expect(g.countries.north!.diplomaticPower).toBe(fixed(50))
  expect(g.diplomacy.treaties).toEqual([])
  expect(g.diplomacy.actions).toEqual([])
})

test('power refills 0.5 a day up to 100', () => {
  const g = game()
  expect(runDays(g, 10, rules).countries.south!.diplomaticPower).toBe(fixed(55))
  const full = advanceDay(withPower(g, 'south', 99.8), rules)
  expect(full.countries.south!.diplomaticPower).toBe(fixed(100))
})

test('the ruler, the chief of exterior and embassies raise the refill', () => {
  const r = withExterior()
  const g = game(r)
  // Reserved: −20% of 0.5.
  expect(powerGain(g, r, 'north')).toEqual({
    base: fixed(0.5),
    ruler: fixed(-0.1),
    advisor: 0,
    embassies: 0,
    total: fixed(0.4),
  })
  const tyrant = withRulerTrait(g, 'north', 'tyrant')
  expect(powerGain(tyrant, r, 'north').ruler).toBe(fixed(-0.1))
  const advised = withAdvisor(withRulerTrait(g, 'north', 'pious'), 'north', 'exterior', 2)
  expect(powerGain(advised, r, 'north')).toMatchObject({ ruler: 0, advisor: fixed(0.04) })
  const embassies = withTreaty(advised, embassy('north', 'south', g.day))
  expect(powerGain(embassies, r, 'north')).toMatchObject({
    embassies: fixed(0.025),
    total: fixed(0.565),
  })
  // South's embassy doesn't count for north.
  expect(
    powerGain(withTreaty(advised, embassy('south', 'north', g.day)), r, 'north').embassies,
  ).toBe(0)
  // A regency: no trait effect.
  const young = editDynasty(g, 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, born: g.day - 10 * YEAR },
  }))
  expect(powerGain(young, r, 'north').ruler).toBe(0)
})

test('on the 1st each relationship moves 1 toward its baseline', () => {
  const g = game()
  const above = onNextFirst(withRelationChange(g, 'north', 'south', fixed(5)))
  expect(relationOf(diplomacyDay(above, rules), 'north', 'south')).toBe(fixed(54))
  const below = onNextFirst(withRelationChange(g, 'north', 'south', fixed(-2.5)))
  expect(relationOf(diplomacyDay(below, rules), 'north', 'south')).toBe(fixed(48.5))
  const close = onNextFirst(withRelationChange(g, 'north', 'south', fixed(-0.5)))
  expect(relationOf(diplomacyDay(close, rules), 'north', 'south')).toBe(fixed(50))
  // Not on other days.
  const midMonth = { ...withRelationChange(g, 'north', 'south', fixed(5)), day: g.day + 9 }
  expect(relationOf(diplomacyDay(midMonth, rules), 'north', 'south')).toBe(fixed(55))
})

test('a relationship stays within 0 and 100', () => {
  const g = game()
  expect(relationOf(withRelationChange(g, 'north', 'south', fixed(80)), 'north', 'south')).toBe(
    fixed(100),
  )
  expect(relationOf(withRelationChange(g, 'south', 'north', fixed(-80)), 'north', 'south')).toBe(0)
})

test('Federation members start with embassies both ways and count as pact and union', () => {
  const r = withRules((x) => {
    x.start.relations.federation = ['north', 'south']
  })
  const g = game(r)
  expect(isFederation(r, 'north', 'south')).toBe(true)
  expect(hasTreaty(g, r, 'embassy', 'north', 'south')).toBe(true)
  expect(hasTreaty(g, r, 'embassy', 'south', 'north')).toBe(true)
  for (const kind of ['defensivePact', 'customsUnion'] as const) {
    expect(hasTreaty(g, r, kind, 'north', 'south')).toBe(true)
    expect(hasTreaty(g, r, kind, 'south', 'north')).toBe(true)
  }
  expect(hasTreaty(g, r, 'alliance', 'north', 'south')).toBe(false)
  expect(isFederation(rules, 'north', 'south')).toBe(false)
  expect(hasTreaty(game(), rules, 'embassy', 'north', 'south')).toBe(false)
})
