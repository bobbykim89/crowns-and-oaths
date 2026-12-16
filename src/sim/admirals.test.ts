import { expect, test } from 'vitest'
import { admiralFactor, admiralSalary } from './admirals'
import { daysInYear } from './calendar'
import { applyCommand, type Command } from './commands'
import { nextFloat, seedDice, type DiceState } from './dice'
import { ageOf } from './dynasty'
import { fixed, ONE, percent, roundDiv } from './fixed'
import { newGame, type GameState } from './game'
import type { Commander } from './military'
import { dockWarship, fleetsOf, withFleets } from './navy'
import { onNextFirst, runDays, testRules, withMilitaryPort } from './test-rules'

const rules = testRules()
const year = daysInYear(rules.calendar)
const north = (s: GameState) => s.countries.north!

/** North with a military port at e and two one-caravel fleets docked there. */
function game(): GameState {
  let s = withMilitaryPort(newGame(rules, 1, 'north'), 'e')
  s = dockWarship(s, rules, 'north', 'e', 'caravel')
  const first = fleetsOf(s, 'north')[0]!
  s = withFleets(s, { [first.id]: { ...first, path: ['north_sea'] } })
  s = dockWarship(s, rules, 'north', 'e', 'caravel')
  const [a, b] = fleetsOf(s, 'north')
  return withFleets(s, { [a!.id]: { ...a!, path: [] }, [b!.id]: b! })
}
const ok = (state: GameState, command: Command, country = 'north') => {
  const result = applyCommand(state, rules, country, command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}
const refusal = (state: GameState, command: Command, country = 'north') => {
  const result = applyCommand(state, rules, country, command)
  return result.ok ? null : result.refusal.reason
}
const admiral = (id: string, offense: number, defense: number, born: number): Commander => ({
  id,
  given: 'aldo',
  family: 'venn',
  offense,
  defense,
  born,
})
const withAdmirals = (state: GameState, list: Commander[]): GameState => ({
  ...state,
  navy: { ...state.navy, admirals: { ...state.navy.admirals, north: list } },
})
const fleet = (s: GameState, n: number) => fleetsOf(s, 'north')[n - 1]!

const candidates = (s: GameState, country = 'north') => s.navy.admiralCandidates[country] ?? []

test('three admiral candidates roll on the start date and each 1 January, for the player', () => {
  const g = game()
  expect(candidates(g)).toHaveLength(3)
  for (const c of candidates(g)) {
    expect(c.id).toMatch(/^admiral-/)
    expect(c.offense).toBeGreaterThanOrEqual(1)
    expect(c.offense).toBeLessThanOrEqual(6)
    expect(c.defense).toBeGreaterThanOrEqual(1)
    expect(c.defense).toBeLessThanOrEqual(6)
    expect(ageOf(rules, c, g.day)).toBeGreaterThanOrEqual(20)
    expect(ageOf(rules, c, g.day)).toBeLessThanOrEqual(35)
  }
  const next = runDays({ ...g, day: g.day + year - 1 }, 1)
  expect(candidates(next)).toHaveLength(3)
  expect(candidates(next).map((c) => c.id)).not.toEqual(candidates(g).map((c) => c.id))
  const february = onNextFirst(g, rules)
  expect(candidates(runDays({ ...february, day: february.day - 1 }, 1))).toEqual(candidates(g))
})

test("every landed country gets three admiral candidates, the player's rolled first", () => {
  const id = (c: Commander) => Number(c.id.replace(/\D/g, ''))
  const asNorth = newGame(rules, 1, 'north')
  expect(candidates(asNorth, 'south')).toHaveLength(3)
  expect(id(candidates(asNorth, 'north')[2]!)).toBeLessThan(id(candidates(asNorth, 'south')[0]!))
  const asSouth = newGame(rules, 1, 'south')
  expect(id(candidates(asSouth, 'south')[2]!)).toBeLessThan(id(candidates(asSouth, 'north')[0]!))
  // With no player every landed country still rolls.
  expect(candidates(newGame(rules, 1, null), 'north')).toHaveLength(3)
})

test('an AI country hires an admiral from its own candidates', () => {
  const g = game()
  const theirs = candidates(g, 'south')[0]!
  const s = ok(g, { type: 'hireAdmiral', candidate: theirs.id }, 'south')
  expect(s.navy.admirals.south!.map((c) => c.id)).toEqual([theirs.id])
  expect(candidates(s, 'south')).toHaveLength(2)
  expect(refusal(g, { type: 'hireAdmiral', candidate: candidates(g)[0]!.id }, 'south')).toBe(
    'ui.navy.refusal.noCandidate',
  )
})

test('hiring, assigning, swapping, unassigning and dismissing an admiral', () => {
  const g = game()
  const [first, second] = candidates(g)
  let s = ok(g, { type: 'hireAdmiral', candidate: first!.id })
  s = ok(s, { type: 'hireAdmiral', candidate: second!.id })
  expect(s.navy.admirals.north!.map((c) => c.id)).toEqual([first!.id, second!.id])
  expect(candidates(s)).toHaveLength(1)
  expect(refusal(s, { type: 'hireAdmiral', candidate: first!.id })).toBe(
    'ui.navy.refusal.noCandidate',
  )
  s = ok(s, { type: 'assignAdmiral', admiral: first!.id, fleet: fleet(s, 1).id })
  expect(fleet(s, 1).admiral).toBe(first!.id)
  // The second to fleet 1 swaps: the first goes where the second was (nowhere).
  s = ok(s, { type: 'assignAdmiral', admiral: second!.id, fleet: fleet(s, 1).id })
  expect(fleet(s, 1).admiral).toBe(second!.id)
  s = ok(s, { type: 'assignAdmiral', admiral: first!.id, fleet: fleet(s, 2).id })
  s = ok(s, { type: 'assignAdmiral', admiral: second!.id, fleet: fleet(s, 2).id })
  expect(fleet(s, 2).admiral).toBe(second!.id)
  expect(fleet(s, 1).admiral).toBe(first!.id)
  s = ok(s, { type: 'unassignAdmiral', admiral: first!.id })
  expect(fleet(s, 1).admiral).toBeNull()
  expect(refusal(s, { type: 'unassignAdmiral', admiral: first!.id })).toBe(
    'ui.navy.refusal.notAssigned',
  )
  s = ok(s, { type: 'dismissAdmiral', admiral: second!.id })
  expect(fleet(s, 2).admiral).toBeNull()
  expect(s.navy.admirals.north!.map((c) => c.id)).toEqual([first!.id])
  expect(refusal(s, { type: 'dismissAdmiral', admiral: second!.id })).toBe(
    'ui.navy.refusal.noAdmiral',
  )
  expect(
    refusal(s, { type: 'assignAdmiral', admiral: first!.id, fleet: fleet(s, 1).id }, 'south'),
  ).toBe('ui.navy.refusal.noAdmiral')
})

test('the salary is 0.5 gold a month a point, paid daily as the line Admirals', () => {
  const a = admiral('admiral-x', 3, 2, 0)
  expect(admiralSalary(rules, a)).toBe(fixed(2.5))
  const s = runDays(withAdmirals(game(), [a]), 1)
  expect(north(s).month.gold.admirals).toBe(-roundDiv(fixed(2.5), 30))
})

/** The first seed whose first roll passes `want`. */
const diceWhere = (want: (first: number) => boolean): DiceState => {
  for (let seed = 1; ; seed++) {
    const dice = seedDice(seed)
    if (want(nextFloat(dice)[0])) return dice
  }
}

test("an admiral's death leaves the fleet without one, with a notice", () => {
  const g = game()
  // Sixty today: death 2% + 10 × 1% = 12%.
  const old = admiral('admiral-x', 3, 3, g.day - 60 * year)
  let s = withAdmirals(g, [old])
  s = withFleets(s, { [fleet(s, 1).id]: { ...fleet(s, 1), admiral: old.id } })
  const dies = runDays({ ...s, dice: diceWhere((a) => a < 0.12) }, 1)
  expect(dies.navy.admirals.north).toEqual([])
  expect(fleet(dies, 1).admiral).toBeNull()
  expect(north(dies).pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'admiralGone',
    country: 'north',
    admiral: old,
    how: 'died',
  })
})

test('an admiral adds 10% a point: offense to attack, defense to defense', () => {
  let s = withAdmirals(game(), [admiral('admiral-x', 3, 2, 0)])
  expect(admiralFactor(s, rules, fleet(s, 1), 'attack')).toBe(ONE)
  s = withFleets(s, { [fleet(s, 1).id]: { ...fleet(s, 1), admiral: 'admiral-x' } })
  expect(admiralFactor(s, rules, fleet(s, 1), 'attack')).toBe(ONE + percent(30))
  expect(admiralFactor(s, rules, fleet(s, 1), 'defense')).toBe(ONE + percent(20))
})
