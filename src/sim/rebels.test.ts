import { expect, test } from 'vitest'
import { NO_TARGETS } from './decisions'
import { applyEffects } from './event-effects'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { maxMorale, REBELS, type Army } from './military'
import { monthsToDays } from './modifiers'
import { endRevolt, rebelsDay } from './rebels'
import { localStability } from './stability'
import { addArmy, onlyArmies, setRevolt, testRules, withModifier, withProvince } from './test-rules'

const rules = testRules()
const empty = () => onlyArmies(newGame(rules, 1, 'north'), [])
const rebelsIn = (s: GameState, province: string): Army[] =>
  Object.values(s.military.armies).filter((a) => a.country === REBELS && a.province === province)
const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice') as { notice: string }[]

test("a player's province in revolt raises rebels: 1 regiment per 10,000 people, at least 1", () => {
  const s = rebelsDay(setRevolt(withProvince(empty(), 'a', { population: 34_000 }), 'a'), rules)
  const [rebels, ...more] = rebelsIn(s, 'a')
  expect(more).toEqual([])
  expect(rebels!.regiments.map((r) => r.unit)).toEqual(['rebels', 'rebels', 'rebels'])
  expect(rebels!.regiments.every((r) => r.soldiers === fixed(1000))).toBe(true)
  expect(rebels!.morale).toBe(maxMorale(rules, rebels!))
  expect(rebels!.path).toEqual([])
  expect(notices(s)).toEqual([
    expect.objectContaining({ notice: 'rebelsRose', province: 'a', regiments: 3 }),
  ])
  // Raised once: the next day adds no more.
  expect(rebelsIn(rebelsDay(s, rules), 'a')).toHaveLength(1)
  const small = rebelsDay(setRevolt(withProvince(empty(), 'a', { population: 4_000 }), 'a'), rules)
  expect(rebelsIn(small, 'a')[0]!.regiments).toHaveLength(1)
})

test("no rebels rise in other countries' provinces, or with no player", () => {
  const south = rebelsDay(setRevolt(empty(), 'c'), rules)
  expect(rebelsIn(south, 'c')).toEqual([])
  const nobody = rebelsDay({ ...setRevolt(empty(), 'a'), player: null }, rules)
  expect(rebelsIn(nobody, 'a')).toEqual([])
})

test('rebels where the revolt ended by itself disband', () => {
  const s = addArmy(empty(), rules, 'army-5', REBELS, 'a', ['rebels'])
  expect(rebelsIn(rebelsDay(s, rules), 'a')).toEqual([])
})

test("an event's revolt raises rebels the next day", () => {
  const { state } = applyEffects(
    empty(),
    rules,
    'north',
    { ...NO_TARGETS, province: 'b' },
    [{ kind: 'revolt' }],
    { from: 'event', id: 'unrest' },
  )
  expect(state.provinces.b!.revolt).toBe(true)
  expect(rebelsIn(state, 'b')).toEqual([])
  expect(rebelsIn(advanceDay(state, rules), 'b')).toHaveLength(1)
})

test("ending a revolt drops the event's hold and adds +5 local stability for 12 months", () => {
  const held = withModifier(setRevolt(empty(), 'a'), 'north', {
    from: 'event',
    source: 'unrest',
    kind: 'localStability',
    amount: fixed(-20),
    province: 'a',
    until: 10_000,
    holdsRevolt: true,
  })
  const s = endRevolt(held, rules, 'a')
  expect(s.provinces.a!.revolt).toBe(false)
  const modifiers = s.countries.north!.modifiers
  expect(modifiers.find((m) => m.source === 'unrest')).toEqual({
    from: 'event',
    source: 'unrest',
    kind: 'localStability',
    amount: fixed(-20),
    province: 'a',
    until: 10_000,
  })
  expect(modifiers.find((m) => m.source === 'rebelsBeaten')).toEqual({
    from: 'military',
    source: 'rebelsBeaten',
    kind: 'localStability',
    amount: fixed(5),
    province: 'a',
    until: held.day + monthsToDays(rules, 12),
  })
  expect(s.provinces.a!.stability).toBe(localStability(s, rules, 'a'))
})
