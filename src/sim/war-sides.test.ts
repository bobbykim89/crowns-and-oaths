import { expect, test } from 'vitest'
import { hasTreaty, relationOf } from './diplomacy'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import {
  FEDERATION_METER,
  treaty,
  withEast,
  withFaction,
  withMeter,
  withPower,
  withRelation,
  withTreaty,
  withWar,
} from './test-rules'
import { monthsToDays } from './modifiers'
import { makePeace } from './peace'
import { truceBetween, warDay, withTruces } from './war'
import { warCommandRefusal } from './war-commands'
import { declareWar, warSides } from './war-sides'

/** North, south, east and west: west has no land and no ruler. North at 20 with south. */
type RulesEdit = NonNullable<Parameters<typeof withEast>[0]>
const fourRules = (edit: RulesEdit = () => {}) =>
  withEast((r) => {
    r.countries.push('west')
    r.military.countryRoster.west = 'test'
    edit(r)
  })
const start = (r: GameRules) =>
  withPower(withRelation(newGame(r, 1, 'north'), 'north', 'south', 20), 'north', 100)
const tie = (s: GameState, kind: 'alliance' | 'defensivePact', a: string, b: string) =>
  withTreaty(s, treaty(kind, a, b, s.day))

test("the target's defensive-pact partners join it", () => {
  const r = fourRules()
  const s = tie(start(r), 'defensivePact', 'south', 'east')
  expect(warSides(s, r, 'north', 'south')).toEqual({
    attackers: ['north'],
    defenders: ['south', 'east'],
    refused: [],
    neutral: [],
  })
})

test('attacking a Federation member brings every member', () => {
  const r = fourRules((x) => {
    x.start.relations.federation = ['south', 'east', 'west']
  })
  expect(warSides(start(r), r, 'north', 'south').defenders).toEqual(['south', 'east', 'west'])
})

test('a country tied to both leaders stays out', () => {
  const r = fourRules()
  const s = tie(tie(start(r), 'alliance', 'north', 'east'), 'defensivePact', 'south', 'east')
  expect(warSides(s, r, 'north', 'south')).toEqual({
    attackers: ['north'],
    defenders: ['south'],
    refused: [],
    neutral: ['east'],
  })
})

test("the player's allies answer by the joining factors; one at 60 joins, one at 40 refuses", () => {
  const r = fourRules()
  let s = tie(tie(start(r), 'alliance', 'north', 'east'), 'alliance', 'north', 'west')
  s = withRelation(withRelation(s, 'north', 'east', 60), 'north', 'west', 40)
  expect(warSides(s, r, 'north', 'south')).toEqual({
    attackers: ['north', 'east'],
    defenders: ['south'],
    refused: [{ country: 'west', caller: 'north' }],
    neutral: [],
  })
  // A defensive pact with the caller adds 20: west at 40 then joins.
  const pacted = tie(s, 'defensivePact', 'north', 'west')
  expect(warSides(pacted, r, 'north', 'south').attackers).toEqual(['north', 'east', 'west'])
})

test('an ally who refuses breaks the alliance and loses 30 with its caller', () => {
  const r = fourRules()
  let s = tie(start(r), 'alliance', 'north', 'west')
  s = withRelation(withRelation(s, 'north', 'west', 40), 'east', 'west', 55)
  const after = declareWar(s, r, 'north', 'south')
  expect(hasTreaty(after, r, 'alliance', 'north', 'west')).toBe(false)
  expect(relationOf(after, 'north', 'west')).toBe(fixed(10))
  // No breaking penalty with anyone else.
  expect(relationOf(after, 'east', 'west')).toBe(fixed(55))
  expect(after.war.wars[0]!.sides).toEqual({ attackers: ['north'], defenders: ['south'] })
})

test('an ally with a pact on the other side gets −50 and refuses', () => {
  const r = fourRules()
  // West stands with south; east, allied to north at 80 (+30), is pacted with west (−50).
  let s = tie(start(r), 'defensivePact', 'south', 'west')
  s = tie(tie(s, 'alliance', 'north', 'east'), 'defensivePact', 'east', 'west')
  s = withRelation(s, 'north', 'east', 80)
  const sides = warSides(s, r, 'north', 'south')
  expect(sides.defenders).toEqual(['south', 'west'])
  expect(sides.attackers).toEqual(['north'])
  expect(sides.refused).toEqual([{ country: 'east', caller: 'north' }])
})

test("the tooltip's sides are the war's sides", () => {
  const r = fourRules()
  let s = tie(tie(start(r), 'alliance', 'north', 'east'), 'defensivePact', 'south', 'west')
  s = withRelation(s, 'north', 'east', 70)
  const before = warSides(s, r, 'north', 'south')
  const after = declareWar(s, r, 'north', 'south')
  expect(after.war.wars[0]!.sides).toEqual({
    attackers: before.attackers,
    defenders: before.defenders,
  })
  expect(after.war.wars[0]).toMatchObject({ attacker: 'north', defender: 'south', since: s.day })
})

test('an allied member refuses below relation 50 or dominance 40', () => {
  // North is Seirone, in a federation with east and west, and allied with east.
  const r = withFaction(
    fourRules((x) => {
      x.start.relations.federation = ['north', 'east', 'west']
    }),
    'north',
    'seirone',
    [FEDERATION_METER],
  )
  const allied = (relation: number, dominance: number) =>
    withMeter(
      withRelation(tie(start(r), 'alliance', 'north', 'east'), 'north', 'east', relation),
      'north',
      'federationDominance',
      fixed(dominance),
    )
  const refused = [{ country: 'east', caller: 'north' }]
  expect(warSides(allied(49, 50), r, 'north', 'south').refused).toEqual(refused)
  expect(warSides(allied(50, 40), r, 'north', 'south').attackers).toEqual(['north', 'east'])
  expect(warSides(allied(50, 39), r, 'north', 'south').refused).toEqual(refused)
  // The alliance breaks as any refusal's does, and dominance falls 5.
  const after = declareWar(allied(49, 50), r, 'north', 'south')
  expect(hasTreaty(after, r, 'alliance', 'north', 'east')).toBe(false)
  expect(after.factions.north!.meters.federationDominance!.value).toBe(fixed(45))
  // A Seirone without the meter calls its members as any country calls its allies.
  const plain = fourRules((x) => {
    x.start.relations.federation = ['north', 'east', 'west']
  })
  const s = withRelation(tie(start(plain), 'alliance', 'north', 'east'), 'north', 'east', 49)
  expect(warSides(s, plain, 'north', 'south').attackers).toEqual(['north', 'east'])
})

test('the Reclaim pledge brings every allied member into the war on Aidmir', () => {
  // North is Seirone, allied with east (its "Sarga"); the pledge names south as its "Aidmir".
  const meter = {
    ...FEDERATION_METER,
    triggers: FEDERATION_METER.triggers.map((t) =>
      t.kind === 'membersRefuse'
        ? { ...t, pledge: { flag: 'federation_pledge', against: 'south' } }
        : t,
    ),
  }
  const r = withFaction(
    fourRules((x) => {
      x.start.relations.federation = ['north', 'east']
    }),
    'north',
    'seirone',
    [meter],
  )
  const base = withRelation(tie(start(r), 'alliance', 'north', 'east'), 'north', 'east', 10)
  const pledged: GameState = {
    ...base,
    countries: {
      ...base.countries,
      north: { ...base.countries.north!, flags: ['federation_pledge'] },
    },
  }
  // Without the pledge east refuses at 10; with it, east joins the war on south.
  expect(warSides(base, r, 'north', 'south').refused).toEqual([
    { country: 'east', caller: 'north' },
  ])
  expect(warSides(pledged, r, 'north', 'south').attackers).toEqual(['north', 'east'])
  // A war on anyone else doesn't use it.
  expect(warSides(pledged, r, 'north', 'west').refused).toEqual([
    { country: 'east', caller: 'north' },
  ])
  // The pledge is spent once the war on south is declared; no dominance is lost.
  const after = declareWar(pledged, r, 'north', 'south')
  expect(after.war.wars[0]).toMatchObject({ attacker: 'north', defender: 'south' })
  expect(after.countries.north!.flags).toEqual([])
  expect(after.factions.north!.meters.federationDominance!.value).toBe(fixed(50))
  expect(hasTreaty(after, r, 'alliance', 'north', 'east')).toBe(true)
})

test('a peace starts a 5-year truce across the sides, and a declaration or claim under it is refused', () => {
  const r = fourRules()
  const war = withWar(start(r), ['north', 'west'], ['south'])
  const s = makePeace(war, r, 'north', { war: 'war-1', provinces: [], terms: [] })
  const until = s.day + monthsToDays(r, 60)
  expect(truceBetween(s, 'north', 'south')?.until).toBe(until)
  expect(truceBetween(s, 'south', 'west')?.until).toBe(until)
  expect(truceBetween(s, 'north', 'west')).toBeNull()
  const south = withPower(withRelation(s, 'south', 'north', 0), 'south', 100)
  expect(warCommandRefusal(south, r, 'south', { type: 'declareWar', target: 'north' })).toEqual({
    reason: 'ui.war.refusal.truce',
    params: { date: String(until) },
  })
  expect(
    warCommandRefusal(south, r, 'south', { type: 'justifyClaim', target: 'north' })?.reason,
  ).toBe('ui.war.refusal.truce')
  // The truce lapses on its last day.
  const later = warDay({ ...south, day: until }, r)
  expect(truceBetween(later, 'north', 'south')).toBeNull()
  expect(later.war.truces).toEqual([])
})

test('a truce does not stop a call to arms, and joining ends it', () => {
  const r = fourRules()
  const s = withTruces(tie(start(r), 'defensivePact', 'south', 'west'), r, ['west'], ['north'])
  expect(warSides(s, r, 'north', 'south').defenders).toContain('west')
  const after = declareWar(s, r, 'north', 'south')
  expect(truceBetween(after, 'west', 'north')).toBeNull()
})

test('an ally at war with a country on its own side stays out without penalty', () => {
  const r = fourRules()
  let s = tie(tie(start(r), 'alliance', 'north', 'east'), 'alliance', 'north', 'west')
  s = withRelation(withRelation(s, 'north', 'east', 100), 'north', 'west', 100)
  const fighting = withWar(s, ['west'], ['east'])
  const sides = warSides(fighting, r, 'north', 'south')
  expect(sides.attackers).toEqual(['north', 'east'])
  expect(sides.neutral).toEqual(['west'])
  expect(sides.refused).toEqual([])
  expect(hasTreaty(declareWar(fighting, r, 'north', 'south'), r, 'alliance', 'north', 'west')).toBe(
    true,
  )
  // Called against a country it fights beside elsewhere, or one it already fights, it stays out too.
  const t = withRelation(tie(start(r), 'alliance', 'north', 'west'), 'north', 'west', 100)
  expect(warSides(withWar(t, ['west', 'south'], ['east']), r, 'north', 'south').neutral).toEqual([
    'west',
  ])
  expect(warSides(withWar(t, ['west'], ['south']), r, 'north', 'south').neutral).toEqual(['west'])
  // A defensive-pact partner of the target who fights beside the attacker elsewhere stays out.
  const pact = withWar(tie(start(r), 'defensivePact', 'south', 'west'), ['north', 'west'], ['east'])
  expect(warSides(pact, r, 'north', 'south')).toMatchObject({
    defenders: ['south'],
    neutral: ['west'],
  })
})

test('declaring on a country you fight beside elsewhere is refused', () => {
  const r = fourRules()
  const s = withWar(start(r), ['north', 'south'], ['east'])
  expect(warCommandRefusal(s, r, 'north', { type: 'declareWar', target: 'south' })?.reason).toBe(
    'ui.war.refusal.otherWar',
  )
})
