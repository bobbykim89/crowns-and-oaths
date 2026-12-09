import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { cedeProvince } from './ownership'
import { testRules, withClaim, withPower, withRelation, withRules } from './test-rules'
import { claimCost, hasClaim, warDay } from './war'

const rules = testRules()
const start = () => newGame(rules, 1, 'north')

/** North justifying a claim on south with `daysLeft` to go. */
function justifying(state: GameState, daysLeft: number): GameState {
  return {
    ...state,
    war: { ...state.war, justifying: { country: 'north', on: 'south', daysLeft } },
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
  expect(day.war.justifying).toEqual({ country: 'north', on: 'south', daysLeft: 1 })
  expect(day.war.claims).toEqual([])
  const done = warDay(day, rules)
  expect(done.countries.north!.diplomaticPower).toBe(fixed(9.5))
  expect(done.war.justifying).toBeNull()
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
  expect(day.war.justifying).toEqual({ country: 'north', on: 'south', daysLeft: 5 })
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
