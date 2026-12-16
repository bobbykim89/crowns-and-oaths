import { expect, test } from 'vitest'
import { rivalOf } from './ai-rules'
import { hasTreaty, relationOf } from './diplomacy'
import { NO_TARGETS as NONE } from './decisions'
import { applyEffects } from './event-effects'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { coalitionDay, formCoalition } from './kush-coalition'
import { cedeProvince } from './ownership'
import { kushRules, testRules, withFaction, withRules } from './test-rules'

const rules = kushRules()
const start = () => newGame(rules, 1, 'north')
const take = (s: GameState, ...provinces: string[]) =>
  provinces.reduce((g, p) => cedeProvince(g, rules, p, 'north'), s)

test('the coalition forms past 1.5× the starting provinces', () => {
  const s = start()
  // North started with 2: 3 is not past 3, 4 is.
  const three = coalitionDay(take(s, 'e'), rules)
  expect(three.factions.north!.coalition).toBe(false)
  expect(relationOf(three, 'south', 'north')).toBe(relationOf(s, 'south', 'north'))
  const four = coalitionDay(take(s, 'e', 'd'), rules)
  expect(four.factions.north!.coalition).toBe(true)
  expect(relationOf(four, 'south', 'north')).toBe(relationOf(s, 'south', 'north') - fixed(20))
  expect(relationOf(four, 'east', 'north')).toBe(relationOf(s, 'east', 'north') - fixed(20))
  // The two that border each other sign a defensive pact.
  expect(hasTreaty(four, rules, 'defensivePact', 'south', 'east')).toBe(true)
  expect(hasTreaty(four, rules, 'defensivePact', 'south', 'north')).toBe(false)
  expect(four.countries.north!.pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'coalition',
    country: 'north',
  })
})

test('it forms once', () => {
  const once = coalitionDay(take(start(), 'e', 'd'), rules)
  const twice = coalitionDay(once, rules)
  expect(relationOf(twice, 'south', 'north')).toBe(relationOf(once, 'south', 'north'))
  expect(twice.diplomacy.treaties).toEqual(once.diplomacy.treaties)
  expect(twice.countries.north!.pending).toEqual(once.countries.north!.pending)
  expect(formCoalition(once, rules, 'north')).toBe(once)
})

test('a non-Kush player never triggers it', () => {
  const r = withFaction(rules, 'north', 'muberk', [])
  const s = newGame(r, 1, 'north')
  const grown = ['e', 'd'].reduce((g, p) => cedeProvince(g, r, p, 'north'), s)
  expect(coalitionDay(grown, r).factions.north!.coalition).toBe(false)
  // Nor a game with no coalition rule.
  const plain = testRules()
  expect(coalitionDay(newGame(plain, 1, 'north'), plain)).toEqual(newGame(plain, 1, 'north'))
})

test('Claim the Kush Throne forms it, growth later does not again, and the Empire still forms', () => {
  const source = { from: 'decision' as const, id: 'claim_kush_throne' }
  const s = start()
  const claimed = applyEffects(s, rules, 'north', NONE, [{ kind: 'coalition' }], source).state
  expect(claimed.factions.north!.coalition).toBe(true)
  expect(relationOf(claimed, 'south', 'north')).toBe(relationOf(s, 'south', 'north') - fixed(20))
  // Doubling its land later moves nothing again.
  const grown = coalitionDay(take(claimed, 'e', 'd'), rules)
  expect(relationOf(grown, 'south', 'north')).toBe(relationOf(claimed, 'south', 'north'))
  // The Empire's effects still apply, and its style outlasts losing a region.
  const empire = applyEffects(
    grown,
    rules,
    'north',
    NONE,
    [
      { kind: 'style', name: 'kush_empire', titles: 'kushEmpire' },
      { kind: 'bonus', stat: 'manpower', amount: fixed(0.1) },
    ],
    { from: 'decision', id: 'form_kush_empire' },
  ).state
  expect(empire.countries.north!.style).toEqual({ name: 'kush_empire', titles: 'kushEmpire' })
  expect(empire.factions.north!.bonuses.manpower).toBe(fixed(0.1))
  const lost = cedeProvince(empire, rules, 'd', 'south')
  expect(lost.countries.north!.style).toEqual({ name: 'kush_empire', titles: 'kushEmpire' })
})

/** East made an outsider (of Aidmir's faction), holding the first `n` of d, e and b besides its own f. */
function aidmirWith(n: number): { s: GameState; r: GameRules } {
  const r = withFaction(rules, 'east', 'aidmir', [])
  const s = ['d', 'e', 'b']
    .slice(0, n)
    .reduce((g, p) => cedeProvince(g, r, p, 'east'), newGame(r, 1, 'north'))
  return { s, r }
}

test('the coalition forms against an outsider holding 3 Kush provinces it did not start with', () => {
  const two = aidmirWith(2)
  expect(coalitionDay(two.s, two.r).factions.east?.coalition).toBe(false)
  const three = aidmirWith(3)
  const after = coalitionDay(three.s, three.r)
  expect(after.factions.east?.coalition).toBe(true)
  expect(relationOf(after, 'north', 'east')).toBe(relationOf(three.s, 'north', 'east') - fixed(20))
  expect(after.log.at(-1)).toMatchObject({ kind: 'coalition', against: 'east' })
  // North, a Kush kingdom, hears of it as news of the world.
  expect(after.countries.north!.pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'world',
    entry: { kind: 'coalition', against: 'east' },
  })
})

test('the coalition forms against an AI Kush kingdom past 1.5 times its start', () => {
  // South started with c alone: c and d are past 1.5.
  const grown = cedeProvince(start(), rules, 'd', 'south')
  const after = coalitionDay(grown, rules)
  expect(after.factions.south!.coalition).toBe(true)
  expect(relationOf(after, 'north', 'south')).toBe(relationOf(grown, 'north', 'south') - fixed(20))
})

test("a coalition's target is every Kush kingdom's rival", () => {
  const { s, r } = aidmirWith(3)
  expect(rivalOf(s, r, 'north', 'east')).toBe(false)
  const after = coalitionDay(s, r)
  expect(rivalOf(after, r, 'north', 'east')).toBe(true)
  expect(rivalOf(after, r, 'south', 'east')).toBe(true)
  expect(rivalOf(after, r, 'east', 'east')).toBe(false)
})

test('a Kush player hears of a coalition it joins even far from its target', () => {
  // East's f made an island: east, the player, borders no one.
  const r = withRules((x) => {
    Object.assign(x, JSON.parse(JSON.stringify(rules)))
    x.provinces.find((p) => p.key === 'f')!.neighbors = []
    const c = x.provinces.find((p) => p.key === 'c')!
    c.neighbors = c.neighbors.filter((n) => n !== 'f')
  })
  const grown = cedeProvince(newGame(r, 1, 'east'), r, 'd', 'south')
  expect(coalitionDay(grown, r).countries.east!.pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'world',
    entry: { kind: 'coalition', against: 'south' },
  })
})
