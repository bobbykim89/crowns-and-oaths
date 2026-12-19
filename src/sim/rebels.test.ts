import { expect, test } from 'vitest'
import { NO_TARGETS } from './decisions'
import { applyEffects } from './event-effects'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { maxMorale, REBELS, type Army } from './military'
import { monthsToDays } from './modifiers'
import { breakawayDay, endRevolt, rebelsDay } from './rebels'
import { localStability } from './stability'
import {
  addArmy,
  addBattle,
  onlyArmies,
  setRevolt,
  testRules,
  withModifier,
  withProvince,
} from './test-rules'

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

test("rebels rise in every country's provinces in revolt; the player hears only of its own", () => {
  const south = rebelsDay(setRevolt(empty(), 'c'), rules)
  expect(rebelsIn(south, 'c')).toHaveLength(1)
  expect(notices(south)).toEqual([])
  const nobody = rebelsDay({ ...setRevolt(empty(), 'a'), player: null }, rules)
  expect(rebelsIn(nobody, 'a')).toHaveLength(1)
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

/** Rebels in `province`, in revolt, who rose `months` ago. */
function risenFor(s: GameState, province: string, months: number): GameState {
  const raised = rebelsDay(setRevolt(s, province), rules)
  const [army] = rebelsIn(raised, province)
  const rose = raised.day - monthsToDays(rules, months)
  return {
    ...raised,
    military: {
      ...raised.military,
      armies: { ...raised.military.armies, [army!.id]: { ...army!, rose } },
    },
  }
}

test('rebels record the day they rose', () => {
  const s = rebelsDay(setRevolt(empty(), 'b'), rules)
  expect(rebelsIn(s, 'b')[0]!.rose).toBe(s.day)
})

test('rebels unbeaten for 6 months take a core province as unowned land', () => {
  const early = breakawayDay(risenFor(empty(), 'b', 6), rules)
  expect(early.provinces.b!.owner).toBeNull()
  expect(early.provinces.b!.revolt).toBe(false)
  expect(early.provinces.b!.conquest).toEqual(expect.objectContaining({ from: 'north' }))
  expect(rebelsIn(early, 'b')).toEqual([])
  // A day short of 6 months, nothing happens.
  const s = risenFor(empty(), 'b', 6)
  const short = breakawayDay({ ...s, day: s.day - 1 }, rules)
  expect(short.provinces.b!.owner).toBe('north')
  expect(rebelsIn(short, 'b')).toHaveLength(1)
})

test('a conquered province breaks back to the country it was taken from, as its core', () => {
  const taken = withProvince(empty(), 'b', {
    conquest: { from: 'south', integrateOn: 99_999, integration: null },
  })
  const s = breakawayDay(risenFor(taken, 'b', 6), rules)
  expect(s.provinces.b!.owner).toBe('south')
  expect(s.provinces.b!.conquest).toBeNull()
})

test("rebels in battle don't break away until it ends", () => {
  let s = addArmy(risenFor(empty(), 'b', 7), rules, 'army-90', 'north', 'b', ['levy'])
  const rebels = rebelsIn(s, 'b')[0]!
  s = addBattle(s, ['army-90'], [rebels.id])
  const fighting = breakawayDay(s, rules)
  expect(fighting.provinces.b!.owner).toBe('north')
  expect(rebelsIn(fighting, 'b')).toHaveLength(1)
})

test("rebels never take a country's last province", () => {
  const alone = withProvince(withProvince(empty(), 'b', { owner: 'south' }), 'e', {
    owner: 'south',
  })
  const s = breakawayDay(risenFor(alone, 'a', 12), rules)
  expect(s.provinces.a!.owner).toBe('north')
  expect(rebelsIn(s, 'a')).toHaveLength(1)
})

test('the player hears the province break away', () => {
  const s = breakawayDay(risenFor(empty(), 'b', 6), rules)
  expect(notices(s).at(-1)).toEqual(
    expect.objectContaining({ notice: 'brokeAway', province: 'b', to: null }),
  )
  // Breaking away runs each day after the battles.
  const raised = risenFor(empty(), 'e', 6)
  expect(advanceDay(raised, rules).provinces.e!.owner).toBeNull()
})
