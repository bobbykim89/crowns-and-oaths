import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { cedeProvince } from './ownership'
import { applyCommand } from './commands'
import {
  setStock,
  testRules,
  withClaim,
  withEast,
  withPower,
  withProvince,
  withRelation,
  withRules,
  withWar,
} from './test-rules'
import {
  atWar,
  claimCost,
  hasClaim,
  oldClaim,
  onSameSide,
  warBetween,
  warById,
  warDay,
} from './war'
import { warPoints } from './war-points'
import { endWar, makePeace } from './peace'

const rules = testRules()
const start = () => newGame(rules, 1, 'north')

/** North justifying a claim on south with `daysLeft` to go. */
function justifying(state: GameState, daysLeft: number): GameState {
  return {
    ...state,
    war: { ...state.war, justifying: [{ country: 'north', on: 'south', daysLeft }] },
  }
}

test('justifying a claim at 20 points costs 60 gold and takes 7 months', () => {
  const s = withRelation(start(), 'north', 'south', 20)
  expect(claimCost(s, rules, 'north', 'south')).toEqual({
    gold: fixed(60),
    days: monthsToDays(rules, 7),
  })
  // At 0 points: 20 gold and 3 months.
  expect(claimCost(withRelation(s, 'north', 'south', 0), rules, 'north', 'south')).toEqual({
    gold: fixed(20),
    days: monthsToDays(rules, 3),
  })
})

test('a justification pays 0.25 power a day and becomes a claim for 5 years', () => {
  const s = justifying(withPower(start(), 'north', 10), 2)
  const day = warDay(s, rules)
  expect(day.countries.north!.diplomaticPower).toBe(fixed(9.75))
  expect(day.war.justifying).toEqual([{ country: 'north', on: 'south', daysLeft: 1 }])
  expect(day.war.claims).toEqual([])
  const done = warDay(day, rules)
  expect(done.countries.north!.diplomaticPower).toBe(fixed(9.5))
  expect(done.war.justifying).toEqual([])
  expect(done.war.claims).toEqual([
    { country: 'north', on: 'south', until: s.day + monthsToDays(rules, 5 * 12) },
  ])
  expect(hasClaim(done, rules, 'north', 'south')).toBe(true)
  expect(hasClaim(done, rules, 'south', 'north')).toBe(false)
})

test('a justification pauses while the power is short', () => {
  const s = justifying(withPower(start(), 'north', 0.2), 5)
  const day = warDay(s, rules)
  expect(day.countries.north!.diplomaticPower).toBe(fixed(0.2))
  expect(day.war.justifying).toEqual([{ country: 'north', on: 'south', daysLeft: 5 }])
})

test('a claim lapses after 5 years', () => {
  const s = withClaim(start(), 'north', 'south', start().day + 1)
  expect(warDay(s, rules).war.claims).toHaveLength(1)
  const later = warDay({ ...s, day: s.day + 1 }, rules)
  expect(later.war.claims).toEqual([])
  expect(hasClaim(later, rules, 'north', 'south')).toBe(false)
})

test('Muberk-style historical claims hold while the target owns a province of the region', () => {
  const r = withRules((x) => {
    x.start.claims = [{ country: 'south', on: 'north', region: 'west' }]
  })
  let s = newGame(r, 1, 'north')
  expect(hasClaim(s, r, 'south', 'north')).toBe(true)
  expect(hasClaim(s, r, 'north', 'south')).toBe(false)
  s = cedeProvince(cedeProvince(s, r, 'a', 'south'), r, 'b', 'south')
  expect(hasClaim(s, r, 'south', 'north')).toBe(true)
  s = cedeProvince(s, r, 'e', 'south')
  expect(hasClaim(s, r, 'south', 'north')).toBe(false)
})

/** The test world with east and west as well: four countries, east and west with no land. */
function fourRules() {
  return withEast((r) => {
    r.countries.push('west')
    r.dynasty.realms.west = { government: 'kingdom', culture: 'test' }
    r.start.dynasties.west = {
      house: null,
      ruler: { given: 'gus', sex: 'male', age: 40, regnal: 1, trait: 'pious' },
      spouse: null,
      children: [],
    }
  })
}

test('two wars run at once, each with its own sides and points', () => {
  const r = fourRules()
  let s = newGame(r, 1, 'north')
  s = withWar(s, ['north'], ['south'])
  s = withWar(s, ['east'], ['west'])
  expect(s.war.wars.map((w) => [w.id, w.attacker, w.defender])).toEqual([
    ['war-1', 'north', 'south'],
    ['war-2', 'east', 'west'],
  ])
  expect(warBetween(s, 'north', 'south')?.id).toBe('war-1')
  expect(warBetween(s, 'south', 'north')?.id).toBe('war-1')
  expect(warBetween(s, 'north', 'east')).toBeNull()
  expect(warPoints(s, r, warById(s, 'war-2')!).total).toBe(0)
  expect(atWar(s, 'east', 'west')).toBe(true)
  expect(onSameSide(s, 'north', 'east')).toBe(false)
})

test('each country justifies its own claim at once', () => {
  const r = fourRules()
  let s = newGame(r, 1, 'north')
  s = withRelation(withRelation(s, 'north', 'south', 20), 'east', 'west', 20)
  s = setStock(setStock(s, 'north', 'gold', fixed(500)), 'east', 'gold', fixed(500))
  const justify = (state: GameState, country: string, target: string) => {
    const result = applyCommand(state, r, country, { type: 'justifyClaim', target })
    if (!result.ok) throw new Error(result.refusal.reason)
    return result.state
  }
  s = justify(justify(s, 'north', 'south'), 'east', 'west')
  expect(s.war.justifying.map((j) => j.country)).toEqual(['north', 'east'])
  const again = applyCommand(withRelation(s, 'north', 'west', 20), r, 'north', {
    type: 'justifyClaim',
    target: 'west',
  })
  expect(again.ok ? null : again.refusal.reason).toBe('ui.war.refusal.justifying')
})

test('an occupation stays while its occupier and owner are at war in any war', () => {
  const r = fourRules()
  let s = newGame(r, 1, 'north')
  // north fights south (war-1) and east (war-2); south occupies b; peace with east ends only war-2
  s = withWar(s, ['north'], ['south'])
  s = withWar(s, ['east'], ['north'])
  s = withProvince(s, 'b', { occupier: 'south' })
  s = withProvince(s, 'e', { occupier: 'east' })
  const after = endWar(s, r, 'war-2')
  expect(after.war.wars.map((w) => w.id)).toEqual(['war-1'])
  expect(after.provinces.b!.occupier).toBe('south')
  expect(after.provinces.e!.occupier).toBeNull()
})

test('a country holds an old claim on whoever holds land it held at the start, until it is back', () => {
  let s = start()
  expect(oldClaim(s, rules, 'south', 'north')).toBe(false)
  s = withProvince(s, 'c', { owner: 'north' })
  expect(oldClaim(s, rules, 'south', 'north')).toBe(true)
  expect(hasClaim(s, rules, 'south', 'north')).toBe(true)
  expect(oldClaim(s, rules, 'north', 'south')).toBe(false)
  s = withProvince(s, 'c', { owner: 'south' })
  expect(oldClaim(s, rules, 'south', 'north')).toBe(false)
  expect(hasClaim(s, rules, 'south', 'north')).toBe(false)
})

test('a stage’s claims give an old claim on the holder of land in those regions, only while in that stage', () => {
  const stage = (id: string, claims: readonly string[]) => ({
    id,
    claims,
    targets: { only: null, busyOnly: false, first: [] },
    next: [],
  })
  const staged: GameRules = {
    ...rules,
    ai: {
      ...rules.ai,
      profiles: rules.ai.profiles.map((p) =>
        p.id === 'southern'
          ? { ...p, stages: [stage('first', []), stage('reclaim', ['east'])] }
          : p,
      ),
    },
  }
  // North holds d, in the east, which south never held.
  const s = withProvince(start(), 'd', { owner: 'north' })
  expect(oldClaim(s, staged, 'south', 'north')).toBe(false)
  const reclaiming = {
    ...s,
    factions: {
      ...s.factions,
      south: { ...s.factions.south!, stage: { id: 'reclaim', held: [] } },
    },
  }
  expect(oldClaim(reclaiming, staged, 'south', 'north')).toBe(true)
})

test("a scenario claim's region is claimed from whoever holds it, not only the country first named", () => {
  const r = withEast((x) => {
    x.start.claims = [{ country: 'south', on: 'north', region: 'west' }]
  })
  let s = newGame(r, 1, 'north')
  s = withProvince(
    withProvince(withProvince(s, 'a', { owner: 'east' }), 'b', { owner: 'east' }),
    'e',
    {
      owner: 'east',
    },
  )
  expect(hasClaim(s, r, 'south', 'east')).toBe(true)
  // North holds none of the region now: no claim on it from the scenario (it has no land of south's either).
  expect(hasClaim(s, r, 'south', 'north')).toBe(false)
})

test('land a country took during the game gives it no old claim once lost', () => {
  const r = withEast()
  let s = newGame(r, 1, 'north')
  s = withProvince(s, 'a', { owner: 'south' })
  s = withProvince(s, 'a', { owner: 'east' })
  expect(oldClaim(s, r, 'south', 'east')).toBe(false)
  expect(oldClaim(s, r, 'north', 'east')).toBe(true)
})

test('a country that no longer exists holds no old claim', () => {
  const s = withProvince(start(), 'c', { owner: 'north' })
  const countries = { ...s.countries }
  delete countries.south
  expect(oldClaim({ ...s, countries }, rules, 'south', 'north')).toBe(false)
})

test('a peace wipes justified claims but not old claims', () => {
  let s = withProvince(start(), 'c', { owner: 'north' })
  s = withClaim(s, 'south', 'north', s.day + 1000)
  s = withWar(s, ['south'], ['north'])
  const war = s.war.wars[0]!
  const after = makePeace(s, rules, 'south', { war: war.id, provinces: [], terms: [] })
  expect(after.war.claims.some((c) => c.country === 'south')).toBe(false)
  expect(hasClaim(after, rules, 'south', 'north')).toBe(true)
})

// Phase 18g: the player hears of claims by card.
const headlinesOf = (s: GameState, c = 'north') => s.countries[c]!.headlines

test("the player's finished justification makes the justified card", () => {
  const done = warDay(justifying(withPower(start(), 'north', 10), 1), rules)
  expect(headlinesOf(done)).toEqual([{ day: done.day, kind: 'claimJustified', country: 'south' }])
})

test("an AI's finished justification on the player makes the claim-on-us card; one between AI countries none", () => {
  const s = withPower(start(), 'south', 10)
  const onUs = {
    ...s,
    war: { ...s.war, justifying: [{ country: 'south', on: 'north', daysLeft: 1 }] },
  }
  const done = warDay(onUs, rules)
  expect(headlinesOf(done)).toEqual([{ day: done.day, kind: 'claimOnUs', country: 'south' }])
  const ai = withPower(newGame(rules, 1, null), 'north', 10)
  expect(warDay(justifying(ai, 1), rules).countries.north!.headlines).toEqual([])
})
