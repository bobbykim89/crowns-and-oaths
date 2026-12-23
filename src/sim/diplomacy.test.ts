import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { applyCommand, type Command } from './commands'
import {
  hasTreaty,
  improveBlockedUntil,
  insultAgainOn,
  isFederation,
  powerGain,
  relationOf,
  withRelationChange,
} from './diplomacy'
import { diplomacyDay } from './diplomacy-day'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import {
  withWar,
  withRelation,
  editDynasty,
  onNextFirst,
  runDays,
  testRules,
  treaty,
  withAdvisor,
  withEast,
  withPower,
  withRulerTrait,
  withRules,
  withTreaty,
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
      tradePerStat: 0,
    })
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
  const embassies = withTreaty(advised, treaty('embassy', 'north', 'south', g.day))
  expect(powerGain(embassies, r, 'north')).toMatchObject({
    embassies: fixed(0.025),
    total: fixed(0.565),
  })
  // South's embassy doesn't count for north.
  expect(
    powerGain(withTreaty(advised, treaty('embassy', 'south', 'north', g.day)), r, 'north')
      .embassies,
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
  expect(isFederation(g, 'north', 'south')).toBe(true)
  expect(hasTreaty(g, r, 'embassy', 'north', 'south')).toBe(true)
  expect(hasTreaty(g, r, 'embassy', 'south', 'north')).toBe(true)
  for (const kind of ['defensivePact', 'customsUnion'] as const) {
    expect(hasTreaty(g, r, kind, 'north', 'south')).toBe(true)
    expect(hasTreaty(g, r, kind, 'south', 'north')).toBe(true)
  }
  expect(hasTreaty(g, r, 'alliance', 'north', 'south')).toBe(false)
  expect(isFederation(game(), 'north', 'south')).toBe(false)
  expect(hasTreaty(game(), rules, 'embassy', 'north', 'south')).toBe(false)
})

function act(state: GameState, command: Command, r: GameRules = rules): GameState {
  const result = applyCommand(state, r, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}
const improve: Command = { type: 'relationAction', target: 'south', action: 'improve' }
const damage: Command = { type: 'relationAction', target: 'south', action: 'damage' }
// A pious queen: no diplomacy effect, so north's refill is the base 0.5.
const pious = (r: GameRules = rules) => withRulerTrait(game(r), 'north', 'pious')

test('improving costs 0.5 power a day and adds 0.25 until 100', () => {
  const s = runDays(act(pious(), improve), 4, rules)
  expect(relationOf(s, 'north', 'south')).toBe(fixed(51))
  expect(s.countries.north!.diplomaticPower).toBe(fixed(50))
  expect(s.diplomacy.actions).toEqual([{ from: 'north', to: 'south', kind: 'improve' }])
  const nearly = withRelationChange(s, 'north', 'south', fixed(48.9))
  const full = advanceDay(nearly, rules)
  expect(relationOf(full, 'north', 'south')).toBe(fixed(100))
  expect(full.diplomacy.actions).toEqual([])
})

test('damaging lowers it until 0; starting one replaces the other', () => {
  const s = act(act(pious(), improve), damage)
  expect(s.diplomacy.actions).toEqual([{ from: 'north', to: 'south', kind: 'damage' }])
  const after = runDays(s, 4, rules)
  expect(relationOf(after, 'north', 'south')).toBe(fixed(49))
  const low = advanceDay(withRelationChange(after, 'north', 'south', fixed(-48.9)), rules)
  expect(relationOf(low, 'north', 'south')).toBe(0)
  expect(low.diplomacy.actions).toEqual([])
  const stopped = act(act(pious(), improve), {
    type: 'relationAction',
    target: 'south',
    action: 'stop',
  })
  expect(stopped.diplomacy.actions).toEqual([])
})

test("an action that can't pay its day stops, and power never goes below zero", () => {
  const r = withRules((x) => {
    x.diplomacy.power.perDay = 0
  })
  const broke = withPower(act(pious(r), improve, r), 'north', 0.3)
  const after = advanceDay(broke, r)
  expect(after.diplomacy.actions).toEqual([])
  expect(relationOf(after, 'north', 'south')).toBe(fixed(50))
  expect(after.countries.north!.diplomaticPower).toBe(fixed(0.3))
})

test('the drift waits while an action runs either way', () => {
  const s = withRelationChange(act(pious(), improve), 'north', 'south', fixed(5))
  const first = diplomacyDay(onNextFirst(s), rules)
  expect(relationOf(first, 'north', 'south')).toBe(fixed(55.25))
  // South's action toward north counts too.
  const theirs = {
    ...withRelationChange(pious(), 'north', 'south', fixed(5)),
  }
  const busy: GameState = {
    ...theirs,
    diplomacy: { ...theirs.diplomacy, actions: [{ from: 'south', to: 'north', kind: 'damage' }] },
  }
  expect(relationOf(diplomacyDay(onNextFirst(busy), rules), 'north', 'south')).toBe(fixed(54.75))
})

test('relation actions are refused with their reasons', () => {
  const g = pious()
  const refusal = (state: GameState, command: Command) => {
    const result = applyCommand(state, rules, 'north', command)
    expect(result.ok).toBe(false)
    if (result.ok) return null
    return result.refusal
  }
  expect(refusal(g, { type: 'relationAction', target: 'north', action: 'improve' })).toEqual({
    reason: 'ui.diplomacy.self',
    params: {},
  })
  expect(refusal(g, { type: 'relationAction', target: 'nowhere', action: 'improve' })).toEqual({
    reason: 'ui.diplomacy.unknownCountry',
    params: {},
  })
  expect(refusal(act(g, improve), improve)?.reason).toBe('ui.diplomacy.alreadyRunning')
  expect(refusal(g, { type: 'relationAction', target: 'south', action: 'stop' })?.reason).toBe(
    'ui.diplomacy.notRunning',
  )
  const top = withRelationChange(g, 'north', 'south', fixed(50))
  expect(refusal(top, improve)?.reason).toBe('ui.diplomacy.atLimit')
  const bottom = withRelationChange(g, 'north', 'south', fixed(-50))
  expect(refusal(bottom, damage)?.reason).toBe('ui.diplomacy.atLimit')
})

test("relationships between enemies don't drift during the war", () => {
  const s = withRelation(game(), 'north', 'south', 0)
  // Baseline 50: in peace the 1st moves it up; at war it stays at 0.
  expect(relationOf(diplomacyDay(onNextFirst(s), rules), 'north', 'south')).toBeGreaterThan(0)
  const war = withWar(s, ['north'], ['south'])
  expect(relationOf(diplomacyDay(onNextFirst(war), rules), 'north', 'south')).toBe(0)
})

// Insults: 20 power for -20 at once; the insulted can't improve with the insulter for 6 months, and the
// insulter waits 12 months to insult them again.
const insult = (target = 'south'): Command => ({ type: 'insult', target })
const as = (state: GameState, country: string, command: Command) => {
  const result = applyCommand(state, rules, country, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}
const refusalOf = (state: GameState, country: string, command: Command) => {
  const result = applyCommand(state, rules, country, command)
  return result.ok ? null : result.refusal
}
const later = (state: GameState, days: number): GameState => ({ ...state, day: state.day + days })

test('an insult costs 20 power and drops the relationship by 20, never below 0', () => {
  const s = act(pious(), insult())
  expect(relationOf(s, 'north', 'south')).toBe(fixed(30))
  expect(s.countries.north!.diplomaticPower).toBe(fixed(30))
  const low = act(withRelationChange(pious(), 'north', 'south', fixed(-38)), insult())
  expect(relationOf(low, 'north', 'south')).toBe(0)
})

test("an insult stops the target's improve toward the insulter, and the target can't improve for 6 months", () => {
  const improving = as(pious(), 'south', {
    type: 'relationAction',
    target: 'north',
    action: 'improve',
  })
  const s = act(improving, insult())
  expect(s.diplomacy.actions).toEqual([])
  const until = s.day + monthsToDays(rules, 6)
  expect(improveBlockedUntil(s, rules, 'south', 'north')).toBe(until)
  const back: Command = { type: 'relationAction', target: 'north', action: 'improve' }
  expect(refusalOf(s, 'south', back)).toEqual({
    reason: 'ui.diplomacy.insultedUs',
    params: { date: String(until) },
  })
  expect(refusalOf(later(s, until - s.day - 1), 'south', back)?.reason).toBe(
    'ui.diplomacy.insultedUs',
  )
  expect(refusalOf(later(s, until - s.day), 'south', back)).toBeNull()
  expect(improveBlockedUntil(later(s, until - s.day), rules, 'south', 'north')).toBeNull()
  // The insulter may still improve, and the insulted may improve with anyone else.
  expect(refusalOf(s, 'north', improve)).toBeNull()
  expect(improveBlockedUntil(s, rules, 'north', 'south')).toBeNull()
  const east = withEast()
  const e = act(game(east), insult(), east)
  const toEast: Command = { type: 'relationAction', target: 'east', action: 'improve' }
  expect(applyCommand(e, east, 'south', toEast).ok).toBe(true)
})

test('insulting the same country again waits 12 months, after the block has ended', () => {
  const s = act(withPower(pious(), 'north', 100), insult())
  const again = s.day + monthsToDays(rules, 12)
  expect(insultAgainOn(s, rules, 'north', 'south')).toBe(again)
  const seven = later(s, monthsToDays(rules, 7))
  expect(refusalOf(seven, 'north', insult())).toEqual({
    reason: 'ui.diplomacy.insultedRecently',
    params: { date: String(again) },
  })
  expect(refusalOf(later(s, again - s.day), 'north', insult())).toBeNull()
  // Another target is free.
  expect(insultAgainOn(s, rules, 'south', 'north')).toBeNull()
})

test('an insult is refused at war, at 0, and without the power', () => {
  expect(refusalOf(withWar(pious(), ['north'], ['south']), 'north', insult())?.reason).toBe(
    'ui.diplomacy.atWar',
  )
  const zero = withRelationChange(pious(), 'north', 'south', fixed(-50))
  expect(refusalOf(zero, 'north', insult())?.reason).toBe('ui.diplomacy.atLimit')
  expect(refusalOf(withPower(pious(), 'north', 19), 'north', insult())?.reason).toBe(
    'ui.diplomacy.notEnoughPower',
  )
  expect(refusalOf(pious(), 'north', insult('north'))?.reason).toBe('ui.diplomacy.self')
})

test('insulting the player gives them the insulted headline', () => {
  const s = as(pious(), 'south', insult('north'))
  expect(s.countries.north!.headlines.at(-1)).toEqual({
    day: s.day,
    kind: 'insulted',
    country: 'south',
    until: s.day + monthsToDays(rules, 6),
  })
  expect(act(pious(), insult()).countries.north!.headlines).toEqual([])
})

test('insults whose wait has passed are dropped on the 1st', () => {
  const s = act(pious(), insult())
  expect(s.diplomacy.insults).toEqual([{ from: 'north', to: 'south', day: s.day }])
  const kept = diplomacyDay(onNextFirst(later(s, monthsToDays(rules, 10))), rules)
  expect(kept.diplomacy.insults).toHaveLength(1)
  const gone = diplomacyDay(onNextFirst(later(s, monthsToDays(rules, 12))), rules)
  expect(gone.diplomacy.insults).toEqual([])
})
