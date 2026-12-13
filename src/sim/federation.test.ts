import { expect, test } from 'vitest'
import { mayEnter, stepDays } from './army-paths'
import { conditionHolds } from './event-effects'
import { federationMembers, hasTreaty, isFederation } from './diplomacy'
import { leaveFederation } from './federation'
import { newGame } from './game'
import { mayDock } from './navy'
import {
  addArmy,
  federationRules,
  FEDERATION_METER,
  withMilitaryPort,
  withSouthPort,
  withWar,
} from './test-rules'

const rules = federationRules(FEDERATION_METER, withSouthPort())
const start = () => withMilitaryPort(newGame(rules, 1, 'north'), 'c')

test('membership is state and a member can leave', () => {
  const g = start()
  expect(federationMembers(g)).toEqual(['north', 'south', 'east'])
  expect(isFederation(g, 'north', 'south')).toBe(true)
  expect(mayEnter(g, rules, 'north', 'c')).toBe(true)
  expect(mayDock(g, rules, 'north', 'c')).toBe(true)
  const left = leaveFederation(g, rules, 'south')
  expect(federationMembers(left)).toEqual(['north', 'east'])
  expect(isFederation(left, 'north', 'south')).toBe(false)
  expect(isFederation(left, 'east', 'south')).toBe(false)
  // Its implied pact, union, access and docking are gone.
  for (const kind of ['defensivePact', 'customsUnion'] as const) {
    expect(hasTreaty(left, rules, kind, 'north', 'south'), kind).toBe(false)
    expect(hasTreaty(left, rules, kind, 'north', 'east'), kind).toBe(true)
  }
  expect(mayEnter(left, rules, 'north', 'c')).toBe(false)
  expect(mayDock(left, rules, 'north', 'c')).toBe(false)
  // The others keep theirs; embassies stay.
  expect(isFederation(left, 'north', 'east')).toBe(true)
  expect(mayEnter(left, rules, 'north', 'd')).toBe(true)
  expect(hasTreaty(left, rules, 'embassy', 'north', 'south')).toBe(true)
  expect(hasTreaty(left, rules, 'embassy', 'south', 'north')).toBe(true)
  // Leaving twice, or a country never in it, changes nothing.
  expect(leaveFederation(left, rules, 'south')).toEqual(left)
})

test("a member leaving with Seirone's army in its land", () => {
  // North's army stands in c, south's; north and south fight east together.
  let g = addArmy(start(), rules, 'army-90', 'north', 'c', ['spear'])
  g = withWar(g, ['north', 'south'], ['east'])
  const left = leaveFederation(g, rules, 'south')
  const army = left.military.armies['army-90']!
  expect(army.province).toBe('c')
  // It can still march home through d, east's, though it may not march further into south's land.
  expect(stepDays(left, rules, army, 'd')).toBeGreaterThan(0)
  // South stays in the war it was in.
  expect(left.war).toEqual(g.war)
})

test('the federation condition asks whether a country is a member', () => {
  const g = start()
  const left = leaveFederation(g, rules, 'north')
  const holds = (s: typeof g, country: string | null, is = true) =>
    conditionHolds(s, rules, 'north', null, { kind: 'federation', country, is })
  expect(holds(g, null)).toBe(true)
  expect(holds(left, null)).toBe(false)
  expect(holds(left, null, false)).toBe(true)
  // Another country: south stays a member when north leaves.
  expect(holds(left, 'south')).toBe(true)
  expect(holds(leaveFederation(g, rules, 'south'), 'south')).toBe(false)
})
