import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { advanceDay, currentDate, newGame, type GameState } from './game'
import { testRules } from './test-rules'

const rules = testRules()

/** Runs to the next 1 January. */
function toNewYear(state: GameState): GameState {
  let s = advanceDay(state, rules)
  while (!(currentDate(s, rules).month === 1 && currentDate(s, rules).day === 1)) {
    s = advanceDay(s, rules)
  }
  return s
}

const ids = (s: GameState, country: string) =>
  Object.values(s.countries[country]!.candidates).flatMap((list) => list.map((a) => a.id))

test('a new game offers 3 candidates per type to every country, with no one hired', () => {
  const s = newGame(rules, 1)
  for (const id of rules.countries) {
    const country = s.countries[id]!
    expect(country.advisors).toEqual({})
    expect(Object.keys(country.candidates)).toEqual(['interior', 'treasury', 'justice'])
    for (const [type, list] of Object.entries(country.candidates)) {
      expect(list).toHaveLength(3)
      for (const a of list) {
        expect(a.type).toBe(type)
        expect(rules.advisors.names.given).toContain(a.given)
        expect(rules.advisors.names.family).toContain(a.family)
      }
    }
  }
  expect(new Set(ids(s, 'north')).size).toBe(9)
})

test('candidates are the same for the same seed and differ for another', () => {
  expect(newGame(rules, 7).countries.north!.candidates).toEqual(
    newGame(rules, 7).countries.north!.candidates,
  )
  expect(newGame(rules, 7).countries.north!.candidates).not.toEqual(
    newGame(rules, 8).countries.north!.candidates,
  )
})

test('stats follow the chances over many seeds', () => {
  const counts = [0, 0, 0, 0, 0, 0]
  let total = 0
  for (let seed = 1; seed <= 2000; seed++) {
    for (const list of Object.values(newGame(rules, seed).countries.north!.candidates)) {
      for (const a of list) {
        expect(a.stat).toBeGreaterThanOrEqual(1)
        expect(a.stat).toBeLessThanOrEqual(5)
        counts[a.stat]!++
        total++
      }
    }
  }
  expect(counts[5]! / total).toBeGreaterThan(0.03)
  expect(counts[5]! / total).toBeLessThan(0.07)
  expect(counts[1]! / total).toBeGreaterThan(0.26)
  expect(counts[1]! / total).toBeLessThan(0.34)
})

test('1 January replaces the candidates but keeps the hired advisor', () => {
  const start = newGame(rules, 1)
  const chosen = start.countries.north!.candidates.treasury![0]!
  const hired = applyCommand(start, rules, 'north', { type: 'hireAdvisor', advisor: chosen.id })
  if (!hired.ok) throw new Error(hired.refusal.reason)
  const before = new Set(ids(hired.state, 'north'))
  const next = toNewYear(hired.state)
  const after = ids(next, 'north')
  expect(after).toHaveLength(9)
  for (const id of after) expect(before.has(id)).toBe(false)
  expect(next.countries.north!.advisors.treasury).toEqual(chosen)
})
