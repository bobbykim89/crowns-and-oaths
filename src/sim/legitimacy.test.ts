import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { fixed, mul, ONE, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { suppressors } from './legitimacy'
import { meterCauses, meterValue, metersMonth } from './meters'
import { armySoldiers } from './military'
import {
  addArmy,
  onlyArmies,
  onNextFirst,
  rebellionRules,
  setStock,
  withProvince,
  withWar,
} from './test-rules'

// Suppression and Slave Infantry's cost in north's grip: b is r1's one province, e r2's; a (home) is not
// covered. North's armies standing idle in a region hold it down.

/** North played with no armies, b holding 10,000 slaves among 100,000 people. */
function start(rules: GameRules = rebellionRules()): GameState {
  return withProvince(onlyArmies(newGame(rules, 1, 'north'), []), 'b', {
    population: 100_000,
    slaves: 10_000,
  })
}
const ids = (s: GameState, rules: GameRules, region: string) =>
  suppressors(s, rules, 'north', region).map((a) => a.id)
const r1 = (s: GameState, rules: GameRules) => meterValue(s, rules, 'north', 'grip', 'r1')

test('a region above 40% slaves falls 1 a month with no lever', () => {
  const rules = rebellionRules()
  const s = withProvince(start(rules), 'b', { slaves: 45_000 })
  expect(r1(metersMonth(onNextFirst(s, rules), rules), rules)).toBe(fixed(59))
})

test('an idle army with no Slave Infantry in a region gives +2 and costs it 1% of its soldiers and the region 1% of its slaves', () => {
  const rules = rebellionRules()
  const s = addArmy(start(rules), rules, 'army-1', 'north', 'b', ['spear', 'spear'])
  expect(ids(s, rules, 'r1')).toEqual(['army-1'])
  expect(ids(s, rules, 'r2')).toEqual([])
  expect(meterCauses(s, rules, 'north', 'grip', 'r1')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
    { cause: 'suppression', amount: fixed(2) },
  ])
  const after = metersMonth(onNextFirst(s, rules), rules)
  expect(r1(after, rules)).toBe(fixed(61.5))
  const full = armySoldiers(s.military.armies['army-1']!)
  expect(armySoldiers(after.military.armies['army-1']!)).toBe(full - mul(full, percent(1)))
  expect(after.provinces.b).toMatchObject({ population: 99_900, slaves: 9_900 })
  // r2 has no army: nothing there changes.
  expect(after.provinces.e!.population).toBe(s.provinces.e!.population)
})

test('only an idle, slave-free army ashore suppresses; two give +2 once, each losing 1%, the slaves 1% once', () => {
  const rules = withThralls()
  let s = start(rules)
  // One Slave Infantry regiment spoils an army; one marching, or at sea, doesn't stand there.
  s = addArmy(s, rules, 'army-1', 'north', 'b', ['spear', 'thrall'])
  s = addArmy(s, rules, 'army-2', 'north', 'b', ['spear'], { path: ['a'] })
  s = addArmy(s, rules, 'army-3', 'north', 'e', ['spear'])
  s = {
    ...s,
    military: {
      ...s.military,
      landings: {
        'landing-1': {
          id: 'landing-1',
          country: 'north',
          army: 'army-3',
          from: 'e',
          to: 'c',
          zones: ['north_sea'],
          at: 0,
          days: 0,
          transports: { caravel: 1, carrack: 0, galleon: 0 },
        },
      },
    },
  }
  expect(ids(s, rules, 'r1')).toEqual([])
  expect(ids(s, rules, 'r2')).toEqual([])
  // Two idle armies in r1: +2 once, each loses 1%, b's slaves 1% once.
  const two = addArmy(
    addArmy(start(rules), rules, 'army-4', 'north', 'b', ['spear']),
    rules,
    'army-5',
    'north',
    'b',
    ['knight'],
  )
  expect(ids(two, rules, 'r1')).toEqual(['army-4', 'army-5'])
  const after = metersMonth(onNextFirst(two, rules), rules)
  expect(r1(after, rules)).toBe(fixed(61.5))
  for (const id of ['army-4', 'army-5']) {
    const full = armySoldiers(two.military.armies[id]!)
    expect(armySoldiers(after.military.armies[id]!)).toBe(full - mul(full, percent(1)))
  }
  expect(after.provinces.b!.slaves).toBe(9_900)
})

/** The rebellion rules with thralls, Slave Infantry costing its region 2 of grip at the order. */
function withThralls(): GameRules {
  const rules = rebellionRules()
  const thrall = {
    ...rules.military.units[0]!,
    id: 'thrall',
    fromSlaves: true,
    onRecruit: { meter: 'grip', amount: fixed(-2) },
  }
  return {
    ...rules,
    military: {
      ...rules.military,
      units: [...rules.military.units, thrall],
      rosters: { ...rules.military.rosters, test: [...rules.military.rosters.test!, 'thrall'] },
    },
  }
}

test('Slave Infantry recruited in a region costs it 2 at once', () => {
  const rules = withThralls()
  // At war, so a base unit may be raised.
  const s = withWar(setStock(start(rules), 'north', 'gold', fixed(1000)), ['north'], ['south'])
  const result = applyCommand(s, rules, 'north', { type: 'recruit', province: 'b', unit: 'thrall' })
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(r1(result.state, rules)).toBe(fixed(58))
  expect(meterValue(result.state, rules, 'north', 'grip', 'r2')).toBe(fixed(55))
  // Its slaves are gone from b; the order's other units move nothing.
  expect(result.state.provinces.b!.slaves).toBe(10_000 - rules.military.regimentSize / ONE)
})

test("suppression's losses count as soldiers lost outside battle", () => {
  const rules = rebellionRules()
  const s = addArmy(start(rules), rules, 'army-1', 'north', 'b', ['spear', 'spear'])
  const after = metersMonth(onNextFirst(s, rules), rules)
  const lost =
    armySoldiers(s.military.armies['army-1']!) - armySoldiers(after.military.armies['army-1']!)
  expect(lost).toBeGreaterThan(0)
  expect(after.records.north!.soldiers.lostOutside - s.records.north!.soldiers.lostOutside).toBe(
    lost,
  )
})
