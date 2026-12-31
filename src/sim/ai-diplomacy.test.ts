import { expect, test } from 'vitest'
import { aiDay } from './ai'
import { diplomacyMove, embargoMove, treatyWants } from './ai-diplomacy'
import type { AiProfile } from './ai-rules'
import { fromDayNumber } from './calendar'
import { hasTreaty } from './diplomacy'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { EMPTY_MONTH, type Route } from './trade'
import { signTreaty } from './treaties'
import {
  addArmy,
  onlyArmies,
  CONTENT,
  testProfile,
  testRules,
  TEST_AI_RULES,
  treaty,
  withEast,
  withPower,
  withProvince,
  withRelation,
  withTemperament,
  withTreaty,
  withWar,
} from './test-rules'

/** `base` with these AI profiles added (replacing any of the same id) and these countries' profiles set. */
function aiWith(
  base: GameRules,
  profiles: readonly AiProfile[],
  countries: Record<string, string> = {},
): GameRules {
  const ids = new Set(profiles.map((p) => p.id))
  const kept = TEST_AI_RULES.profiles.filter((p) => !ids.has(p.id))
  return {
    ...base,
    ai: {
      ...base.ai,
      profiles: [...kept, ...profiles],
      countries: { ...TEST_AI_RULES.countries, ...countries },
    },
  }
}

/** South at peace with everyone: no rivals, attacking no one. */
const peaceful = aiWith(testRules(), [testProfile('southern', { attacks: 'never' })])

/** South (power 100) bordering north at d, north with `knights` knights in a, relationship 50, no player. */
function bordered(r: GameRules, knights: number, player: string | null = null): GameState {
  let s = onlyArmies(newGame(r, 1, player, { ai: true }), [])
  s = withProvince(s, 'd', { owner: 'north' })
  if (knights > 0) s = addArmy(s, r, 'army-1', 'north', 'a', Array<string>(knights).fill('knight'))
  return withPower(withRelation(s, 'south', 'north', 50), 'south', 100)
}

const withEmbassy = (s: GameState, from: string, to: string) =>
  withTreaty(s, treaty('embassy', from, to, 0))

/** `s` on south's next think day (the 2nd of a month). */
function southsDay(s: GameState, r: GameRules): GameState {
  let day = s.day + 1
  while (fromDayNumber(r.calendar, day).day !== 2) day++
  return { ...s, day }
}

test('an AI proposes a non-aggression pact to a land neighbour too strong to fight, and the neighbour signs by the acceptance rule', () => {
  const s = bordered(peaceful, 10)
  expect(diplomacyMove(s, peaceful, 'south')).toEqual({
    type: 'propose',
    target: 'north',
    treaty: 'embassy',
  })
  const ready = withEmbassy(s, 'south', 'north')
  expect(diplomacyMove(ready, peaceful, 'south')).toEqual({
    type: 'propose',
    target: 'north',
    treaty: 'nonAggression',
  })
  const after = aiDay(southsDay(ready, peaceful), peaceful)
  expect(hasTreaty(after, peaceful, 'nonAggression', 'south', 'north')).toBe(true)
  const paid = signTreaty(ready, peaceful, 'south', 'north', 'nonAggression')
  expect(after.countries.south!.diplomaticPower).toBe(paid.countries.south!.diplomaticPower)
})

test('a neighbour it can beat, or one it means to fight, gets no pact', () => {
  let strong = bordered(peaceful, 0)
  strong = addArmy(strong, peaceful, 'army-2', 'south', 'c', Array<string>(10).fill('knight'))
  const pacts = (s: GameState, r: GameRules) =>
    treatyWants(s, r, 'south').filter((w) => w.treaty === 'nonAggression')
  expect(pacts(strong, peaceful)).toEqual([])
  const fighter = aiWith(testRules(), [testProfile('southern', { attacks: 'rivalsAndNeighbours' })])
  // Strong enough that north is within reach: a target, not a pact partner.
  const meansToFight = addArmy(
    bordered(fighter, 10),
    fighter,
    'army-2',
    'south',
    'c',
    Array<string>(10).fill('knight'),
  )
  expect(pacts(meansToFight, fighter)).toEqual([])
})

test('the holder of land it held at the start gets no pact, as a pact with it would be broken to declare', () => {
  const rules0 = testRules()
  const claims = aiWith(
    { ...rules0, start: { ...rules0.start, owners: { ...rules0.start.owners, d: 'south' } } },
    [testProfile('southern', { rivals: [], attacks: 'rivals' })],
  )
  // North holds d and is far too strong to reach: no target, so a pact would be asked for today.
  const s = bordered(claims, 10)
  expect(treatyWants(s, claims, 'south').filter((w) => w.treaty === 'nonAggression')).toEqual([])
})

/** East (a kingdom, holding d) and south both count north a rival; east is south's friend. */
const allies = aiWith(
  withEast((x) => {
    x.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
  }),
  [
    testProfile('southern', { friends: ['east'], rivals: ['north'] }),
    testProfile('eastern', { rivals: ['north'] }),
  ],
  { east: 'eastern' },
)

function friendsAt(points: number): GameState {
  let s = newGame(allies, 1, null, { ai: true })
  s = withProvince(s, 'd', { owner: 'east' })
  s = withEmbassy(withRelation(s, 'south', 'east', points), 'south', 'east')
  return withPower(s, 'south', 100)
}

test("friends sharing a rival are offered an alliance, a defensive pact when the alliance wouldn't be accepted", () => {
  expect(treatyWants(friendsAt(85), allies, 'south').slice(0, 2)).toEqual([
    { partner: 'east', treaty: 'alliance' },
    { partner: 'east', treaty: 'defensivePact' },
  ])
  expect(diplomacyMove(friendsAt(85), allies, 'south')).toEqual({
    type: 'propose',
    target: 'east',
    treaty: 'alliance',
  })
  expect(diplomacyMove(friendsAt(60), allies, 'south')).toEqual({
    type: 'propose',
    target: 'east',
    treaty: 'defensivePact',
  })
  const allied = withTreaty(friendsAt(85), treaty('alliance', 'south', 'east', 0))
  expect(treatyWants(allied, allies, 'south').filter((w) => w.partner === 'east')).toEqual([])
})

/** A route south owns selling food to `partner`. */
function routeTo(partner: string): Route {
  return {
    id: 'route-1',
    owner: 'south',
    merchants: 1,
    relationship: fixed(20),
    stopped: false,
    since: 0,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'international',
    partner,
    good: 'food',
    direction: 'sell',
  }
}

test('a trade partner not a rival is offered a customs union', () => {
  const r = aiWith(withEast(), [testProfile('southern', { rivals: ['north'] })])
  let s = withProvince(newGame(r, 1, null, { ai: true }), 'd', { owner: 'east' })
  s = withEmbassy(withRelation(s, 'south', 'east', 60), 'south', 'east')
  s = withPower(s, 'south', 100)
  s = {
    ...s,
    trade: {
      ...s.trade,
      routes: [routeTo('east'), { ...routeTo('north'), id: 'route-2' }],
      next: 3,
    },
  }
  expect(treatyWants(s, r, 'south')).toEqual([{ partner: 'east', treaty: 'customsUnion' }])
  expect(diplomacyMove(s, r, 'south')).toEqual({
    type: 'propose',
    target: 'east',
    treaty: 'customsUnion',
  })
})

test('it never proposes to a rival or a country it is at war with', () => {
  // North, south's rival, is a strong neighbour and a trade partner: no pact, no union.
  const rival = aiWith(testRules(), [testProfile('southern', { rivals: ['north'] })])
  let s = bordered(rival, 10)
  s = { ...s, trade: { ...s.trade, routes: [routeTo('north')], next: 2 } }
  expect(treatyWants(s, rival, 'south')).toEqual([])
  // East, a friend sharing the rival, at war with south: no alliance.
  const fighting = withWar(friendsAt(85), ['south'], ['east'])
  expect(treatyWants(fighting, allies, 'south').filter((w) => w.partner === 'east')).toEqual([])
})

test('an AI that embargoes rivals embargoes one below 30, once', () => {
  const r = testRules()
  let s = withPower(newGame(r, 1, null, { ai: true }), 'south', 100)
  s = withRelation(s, 'south', 'north', 20)
  expect(embargoMove(s, r, 'south')).toEqual({ type: 'embargo', target: 'north', on: true })
  expect(diplomacyMove(s, r, 'south')).toEqual({ type: 'embargo', target: 'north', on: true })
  const standing = withTreaty(s, treaty('embargo', 'south', 'north', 0))
  expect(embargoMove(standing, r, 'south')).toBeNull()
  expect(embargoMove(withRelation(s, 'south', 'north', 40), r, 'south')).toBeNull()
})

test('to the player it proposes through the dialog, once per kind a year', () => {
  const s = withEmbassy(bordered(peaceful, 10, 'north'), 'south', 'north')
  const asks = (t: GameState) =>
    t.countries.north!.pending.filter(
      (p) => p.kind === 'ask' && p.ask.kind === 'treaty' && p.ask.treaty === 'nonAggression',
    ).length
  const first = aiDay(southsDay(s, peaceful), peaceful)
  expect(asks(first)).toBe(1)
  expect(hasTreaty(first, peaceful, 'nonAggression', 'south', 'north')).toBe(false)
  const next = aiDay(southsDay(withPower(first, 'south', 100), peaceful), peaceful)
  expect(asks(next)).toBe(1)
  const yearOn = { ...next, day: first.day + monthsToDays(peaceful, 12) - 1 }
  expect(asks(aiDay(southsDay(withPower(yearOn, 'south', 100), peaceful), peaceful))).toBe(2)
})

test('a content kingdom wants a non-aggression pact with every neighbour', () => {
  const r = aiWith(testRules(), [
    testProfile('southern', {
      attacks: 'rivalsAndNeighbours',
      habits: { temperament: { kinds: [CONTENT] } },
    }),
  ])
  // North is weaker and a neighbour. South, rolled content at the start (its only temperament), wants a pact.
  const strong = addArmy(
    bordered(r, 1),
    r,
    'army-2',
    'south',
    'c',
    Array<string>(10).fill('knight'),
  )
  const pacts = (s: GameState) =>
    treatyWants(s, r, 'south').filter((w) => w.treaty === 'nonAggression')
  expect(strong.factions.south!.temperament).toBe('content')
  expect(pacts(strong)).toEqual([{ partner: 'north', treaty: 'nonAggression' }])
  // With no temperament it means to fight north, so no pact.
  const plain = withTemperament(strong, 'south', 'none')
  expect(pacts(plain)).toEqual([])
})
