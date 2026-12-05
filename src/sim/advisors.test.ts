import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { STOCK_IDS } from './economy-rules'
import { ledgerChange } from './economy-state'
import { fixed, mul, percent } from './fixed'
import { advanceDay, currentDate, newGame, type GameState } from './game'
import { provinceOutput } from './province-output'
import { stabilityTarget } from './stability'
import {
  normal,
  runDays,
  setRevolt,
  setStock,
  testRules,
  withAdvisor,
  withBuildings,
} from './test-rules'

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

// Effects and salaries.

const g = () => normal(newGame(rules, 1))

test('a chief of interior adds 2 per stat to the target', () => {
  const { target, causes } = stabilityTarget(
    withAdvisor(g(), 'north', 'interior', 3),
    rules,
    'north',
    null,
  )
  expect(causes.advisor).toBe(fixed(6))
  expect(target).toBe(fixed(56))
})

test('a chief of treasury adds 2% per stat to the tax bonus', () => {
  const base = provinceOutput(g(), rules, 'b').tax
  expect(provinceOutput(withAdvisor(g(), 'north', 'treasury', 5), rules, 'b').tax).toBe(
    mul(base, fixed(1.1)),
  )
})

test('a chief of justice cuts corruption 4% per stat', () => {
  const rate = provinceOutput(g(), rules, 'b').corruptionRate
  expect(provinceOutput(withAdvisor(g(), 'north', 'justice', 5), rules, 'b').corruptionRate).toBe(
    mul(rate, percent(80)),
  )
})

const twoAdvisors = (s: GameState) =>
  withAdvisor(withAdvisor(s, 'north', 'interior', 3), 'north', 'justice', 2)

test('salaries come out of gold daily as their own line', () => {
  const s = twoAdvisors(g())
  const after = runDays(s, 30)
  const north = after.countries.north!
  expect(north.month.gold.advisors).toBe(-5_000_010)
  expect(ledgerChange(north.month, 'gold')).toBe(north.stock.gold - s.countries.north!.stock.gold)
})

test('salaries are paid from a negative treasury', () => {
  const s = setStock(twoAdvisors(g()), 'north', 'gold', -fixed(100))
  const after = runDays(s, 30)
  const north = after.countries.north!
  expect(north.month.gold.advisors).toBe(-5_000_010)
  expect(ledgerChange(north.month, 'gold')).toBe(north.stock.gold - s.countries.north!.stock.gold)
  expect(stabilityTarget(after, rules, 'north', null).causes.treasury).toBe(
    rules.government.stability.negativeTreasury,
  )
})

test("over a year with a revolt and advisors, every month's lines add up", () => {
  let s = withAdvisor(twoAdvisors(newGame(rules, 3)), 'north', 'treasury', 4)
  s = withBuildings(s, 'b', ['tax_office', 'workshop'])
  let before = s
  for (let i = 0; i < 365; i++) {
    if (i === 9) s = setRevolt(s, 'b')
    s = advanceDay(s, rules)
    if (currentDate(s, rules).day !== 1) continue
    for (const id of ['north', 'south']) {
      for (const stock of STOCK_IDS) {
        const change = s.countries[id]!.stock[stock] - before.countries[id]!.stock[stock]
        expect(ledgerChange(s.countries[id]!.lastMonth!, stock), `${id} ${stock}`).toBe(change)
      }
    }
    expect(s.countries.north!.lastMonth!.gold.advisors).toBeLessThan(0)
    before = s
  }
})
