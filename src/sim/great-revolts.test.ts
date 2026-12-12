import { expect, test } from 'vitest'
import { relationOf } from './diplomacy'
import { isDormant } from './faction-rules'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { greatRevoltDay, inGreatRevolt, startGreatRevolt, wake } from './great-revolts'
import { REBELS } from './military'
import { monthsToDays } from './modifiers'
import { cedeProvince } from './ownership'
import { breakawayDay, endRevolt } from './rebels'
import { rollRevolts } from './stability'
import {
  addArmy,
  addBattle,
  onlyArmies,
  revoltRules,
  runDays,
  UPRISING,
  withMeter,
} from './test-rules'
import { hasClaim } from './war'

/** North played, with no armies standing. */
const start = (rules: GameRules): GameState => onlyArmies(newGame(rules, 1, 'north'), [])

const rebelsIn = (s: GameState, province: string) =>
  Object.values(s.military.armies).filter((a) => a.country === REBELS && a.province === province)

const notices = (s: GameState) =>
  s.countries.north!.pending.flatMap((p) => (p.kind === 'notice' ? [p.notice] : []))

test('a great revolt raises its provinces together', () => {
  const rules = revoltRules()
  const s = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b', 'e'])
  expect(s.provinces.b!.revolt).toBe(true)
  expect(s.provinces.e!.revolt).toBe(true)
  expect(s.provinces.a!.revolt).toBe(false)
  expect(rebelsIn(s, 'b').map((a) => a.regiments.length)).toEqual([10])
  expect(rebelsIn(s, 'e').map((a) => a.regiments.length)).toEqual([10])
  expect(s.greatRevolts).toEqual([
    { cause: 'uprising', country: 'north', provinces: ['b', 'e'], since: s.day, waiting: [] },
  ])
  expect(inGreatRevolt(s, 'b')).toBe(true)
  expect(inGreatRevolt(s, 'a')).toBe(false)
  expect(notices(s)).toEqual(['greatRevoltRose'])
})

test("a civil war's defectors leave each army by a third", () => {
  const rules = revoltRules()
  let s = start(rules)
  s = addArmy(s, rules, 'army-1', 'north', 'a', [
    'spear',
    'spear',
    'spear',
    'spear',
    'levy',
    'levy',
  ])
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['spear', 'spear'])
  s = addArmy(s, rules, 'army-3', 'north', 'e', ['spear', 'spear', 'knight'])
  s = startGreatRevolt(s, rules, 'north', 'uprising', ['b', 'e'])
  expect(s.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual([
    'spear',
    'spear',
    'spear',
    'spear',
  ])
  expect(s.military.armies['army-2']!.regiments).toHaveLength(2)
  expect(s.military.armies['army-3']!.regiments.map((r) => r.unit)).toEqual(['spear', 'spear'])
  // From a the nearest risen province is b; from e, e itself.
  expect(
    rebelsIn(s, 'b')[0]!
      .regiments.map((r) => r.unit)
      .slice(10),
  ).toEqual(['levy', 'levy'])
  expect(
    rebelsIn(s, 'e')[0]!
      .regiments.map((r) => r.unit)
      .slice(10),
  ).toEqual(['knight'])
})

test('defectors join the nearer risen province, ties going to the lower province id', () => {
  const rules = revoltRules()
  let s = start(rules)
  s = { ...s, provinces: { ...s.provinces, d: { ...s.provinces.d!, owner: 'north' } } }
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['spear', 'spear', 'spear'])
  s = startGreatRevolt(s, rules, 'north', 'uprising', ['d', 'b'])
  expect(rebelsIn(s, 'b')[0]!.regiments).toHaveLength(11)
  expect(rebelsIn(s, 'd')[0]!.regiments.every((r) => r.unit === 'rebels')).toBe(true)
})

test('a great revolt with no defectors takes no regiment', () => {
  const rules = revoltRules()
  const calm = {
    ...rules,
    factions: { ...rules.factions, causes: [{ ...UPRISING, defectOneIn: 0 }] },
  }
  let s = addArmy(start(calm), calm, 'army-1', 'north', 'a', ['spear', 'spear', 'spear'])
  s = startGreatRevolt(s, calm, 'north', 'uprising', ['b'])
  expect(s.military.armies['army-1']!.regiments).toHaveLength(3)
})

test('a regiment in battle defects when its battle ends', () => {
  const rules = revoltRules()
  let s = start(rules)
  s = addArmy(s, rules, 'army-1', 'north', 'a', [
    'spear',
    'spear',
    'spear',
    'spear',
    'levy',
    'levy',
  ])
  s = addArmy(s, rules, 'army-9', 'south', 'a', ['spear'])
  s = addBattle(s, ['army-9'], ['army-1'])
  s = startGreatRevolt(s, rules, 'north', 'uprising', ['b'])
  expect(s.military.armies['army-1']!.regiments).toHaveLength(6)
  expect(s.greatRevolts[0]!.waiting).toEqual(['army-1'])
  s = greatRevoltDay(s, rules)
  expect(s.military.armies['army-1']!.regiments).toHaveLength(6)
  // The battle ends.
  s = { ...s, military: { ...s.military, battles: {} } }
  s = greatRevoltDay(s, rules)
  expect(s.military.armies['army-1']!.regiments).toHaveLength(4)
  expect(rebelsIn(s, 'b')[0]!.regiments).toHaveLength(12)
  expect(s.greatRevolts[0]!.waiting).toEqual([])
})

test("beating one province's rebels returns it; beating all ends the revolt and resets its meter", () => {
  const rules = revoltRules()
  let s = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b', 'e'])
  s = withMeter(s, 'north', 'mood', fixed(5))
  s = greatRevoltDay(endRevolt(s, rules, 'b'), rules)
  expect(s.greatRevolts[0]!.provinces).toEqual(['e'])
  expect(inGreatRevolt(s, 'b')).toBe(false)
  s = greatRevoltDay(endRevolt(s, rules, 'e'), rules)
  expect(s.greatRevolts).toEqual([])
  expect(s.factions.north!.meters.mood!.value).toBe(fixed(50))
  expect(notices(s)).toEqual(['greatRevoltRose', 'greatRevoltBeaten'])
  expect(s.provinces.b!.owner).toBe('north')
})

/** North's b and e risen, then the cause's six months gone by. */
function brokenAway(rules: GameRules): GameState {
  let s = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b', 'e'])
  s = withMeter(s, 'north', 'mood', fixed(5))
  s = { ...s, day: s.day + monthsToDays(rules, 6) }
  return greatRevoltDay(s, rules)
}

test('unbeaten for its wait, its provinces break away together and the dormant country wakes', () => {
  const rules = revoltRules()
  const before = start(rules)
  expect(isDormant(before, rules, 'rebelland')).toBe(true)
  const s = brokenAway(rules)
  expect(s.provinces.b!.owner).toBe('rebelland')
  expect(s.provinces.e!.owner).toBe('rebelland')
  expect(s.provinces.a!.owner).toBe('north')
  expect(isDormant(s, rules, 'rebelland')).toBe(false)
  const armies = Object.values(s.military.armies).filter((a) => a.country === 'rebelland')
  expect(armies.map((a) => [a.province, a.number, a.regiments.length, a.rose])).toEqual([
    ['b', 1, 10, undefined],
    ['e', 2, 10, undefined],
  ])
  expect(Object.values(s.military.armies).some((a) => a.country === REBELS)).toBe(false)
  const woken = s.countries.rebelland!
  expect(woken.dynasty?.ruler.regnal).toBe(1)
  expect(['b', 'e']).toContain(woken.capital)
  expect(relationOf(s, 'north', 'rebelland')).toBe(fixed(20))
  expect(hasClaim(s, rules, 'north', 'rebelland')).toBe(true)
  expect(s.greatRevolts).toEqual([])
  expect(s.factions.north!.meters.mood!.value).toBe(fixed(50))
  expect(notices(s)).toEqual(['greatRevoltRose', 'greatRevoltBrokeAway'])
})

test('a great revolt to no country leaves its provinces unowned and its rebels gone', () => {
  const rules = revoltRules()
  const free = { ...rules, factions: { ...rules.factions, causes: [{ ...UPRISING, to: null }] } }
  const s = brokenAway(free)
  expect(s.provinces.b!.owner).toBe(null)
  expect(Object.values(s.military.armies).some((a) => a.country === REBELS)).toBe(false)
})

test("the ordinary breakaway leaves a great revolt's provinces alone", () => {
  const rules = revoltRules()
  let s = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b', 'e'])
  s = { ...s, day: s.day + monthsToDays(rules, rules.military.war.breakawayMonths) }
  s = breakawayDay(s, rules)
  expect(s.provinces.b!.owner).toBe('north')
  expect(s.provinces.e!.owner).toBe('north')
})

test('a woken country runs a year of days', () => {
  const rules = revoltRules()
  const woken = brokenAway(rules)
  const later = runDays(woken, 365, rules)
  const here = later.countries.rebelland!
  expect(here.capital).not.toBe(null)
  expect(Number.isFinite(here.stability)).toBe(true)
  expect(Number.isFinite(here.manpower)).toBe(true)
})

test('a woken country conquered back is dormant again and can wake again', () => {
  const rules = revoltRules()
  let s = brokenAway(rules)
  const ruler = s.countries.rebelland!.dynasty!.ruler.id
  s = cedeProvince(cedeProvince(s, rules, 'b', 'north'), rules, 'e', 'north')
  expect(isDormant(s, rules, 'rebelland')).toBe(true)
  s = startGreatRevolt(s, rules, 'north', 'uprising', ['e'])
  s = { ...s, day: s.day + monthsToDays(rules, 6) }
  s = greatRevoltDay(s, rules)
  expect(s.provinces.e!.owner).toBe('rebelland')
  expect(s.countries.rebelland!.capital).toBe('e')
  // The family it founded the first time still rules.
  expect(s.countries.rebelland!.dynasty!.ruler.id).toBe(ruler)
})

test('wake hands provinces to a country and sets its relation with the old owner', () => {
  const rules = revoltRules()
  const s = wake(start(rules), rules, 'rebelland', ['e'], 'north')
  expect(s.provinces.e!.owner).toBe('rebelland')
  expect(s.countries.rebelland!.capital).toBe('e')
  expect(relationOf(s, 'north', 'rebelland')).toBe(fixed(20))
})

test("a great revolt's provinces stay risen on the 1st, whatever their stability", () => {
  const rules = revoltRules()
  const s = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b'])
  const calm = {
    ...s,
    provinces: { ...s.provinces, b: { ...s.provinces.b!, stability: fixed(90) } },
  }
  expect(rollRevolts(calm, rules).provinces.b!.revolt).toBe(true)
})
