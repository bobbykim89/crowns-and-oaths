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
  onNextFirst,
  rebellionRules,
  revoltRules,
  runDays,
  UPRISING,
  withMeter,
  withProvince,
  withRegionValue,
} from './test-rules'
import { meterValue, metersMonth } from './meters'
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

test('a woken country gets equipmentUpkeepMonths of the upkeep of the armies it wakes with', () => {
  const rules = { ...revoltRules() }
  const months = 24
  const r: GameRules = {
    ...rules,
    economy: { ...rules.economy, start: { ...rules.economy.start, equipmentUpkeepMonths: months } },
  }
  const s = addArmy(start(r), r, 'army-9', REBELS, 'e', ['knight', 'knight', 'levy'])
  const before = s.countries.rebelland!.stock.equipment
  const woken = wake(s, r, 'rebelland', ['e'], 'north')
  expect(woken.military.armies['army-9']!.country).toBe('rebelland')
  expect(woken.countries.rebelland!.stock.equipment).toBe(before + fixed(30) * months)
})

test('a later revolt joining a country gives equipment for its own regiments only, not the armies already there', () => {
  const base = revoltRules()
  const r: GameRules = {
    ...base,
    economy: { ...base.economy, start: { ...base.economy.start, equipmentUpkeepMonths: 24 } },
  }
  const stock = (s: GameState) => s.countries.rebelland!.stock.equipment
  const first = wake(
    addArmy(start(r), r, 'army-8', REBELS, 'e', ['knight']),
    r,
    'rebelland',
    ['e'],
    'north',
  )
  // Levies use no equipment: the knight already there earns nothing more.
  const levies = addArmy(first, r, 'army-9', REBELS, 'b', ['levy'])
  expect(stock(wake(levies, r, 'rebelland', ['b'], 'north'))).toBe(stock(first))
  // A knight that joins brings 24 months of its own 15.
  const knight = addArmy(first, r, 'army-9', REBELS, 'b', ['knight'])
  expect(stock(wake(knight, r, 'rebelland', ['b'], 'north'))).toBe(stock(first) + fixed(15) * 24)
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

// The slave rebellion: north's grip in r1 (b) or r2 (e) reaching 0 on a 1st.

/** North's grip in `region` at 0.5, then the next 1st's meters: it reaches 0 and rises. */
function risen(rules: GameRules, region = 'r1', from: GameState = start(rules)): GameState {
  const s = withRegionValue(from, 'north', 'grip', region, fixed(0.5))
  return metersMonth(onNextFirst(s, rules), rules)
}
const monthOn = (rules: GameRules, s: GameState, months: number): GameState =>
  greatRevoltDay({ ...s, day: s.greatRevolts[0]!.since + monthsToDays(rules, months) }, rules)

test('a region at 0 rises as a slave rebellion, once', () => {
  const rules = rebellionRules()
  const s = risen(rules)
  expect(s.greatRevolts.map((r) => [r.cause, r.provinces])).toEqual([['r1_rising', ['b']]])
  expect(s.provinces.b!.revolt).toBe(true)
  expect(s.provinces.e!.revolt).toBe(false)
  // Still at 0 the next 1st: no second rebellion.
  const again = metersMonth(onNextFirst(s, rules), rules)
  expect(again.greatRevolts).toHaveLength(1)
})

test('unanswered for a month, it breaks away to its country, which wakes', () => {
  const rules = rebellionRules()
  const s = risen(rules)
  // The day before it is due it waits; that day it goes.
  const eve = greatRevoltDay(
    { ...s, day: s.greatRevolts[0]!.since + monthsToDays(rules, 1) - 1 },
    rules,
  )
  expect(eve.provinces.b!.owner).toBe('north')
  const due = monthOn(rules, s, 1)
  expect(due.provinces.b!.owner).toBe('freeland')
  expect(isDormant(due, rules, 'freeland')).toBe(false)
  expect(due.greatRevolts).toEqual([])
})

test('with an army in the region when the month is up it waits 6 months', () => {
  const rules = rebellionRules()
  let s = risen(rules)
  // North's army fights the rebels in b as the month runs out.
  const rebels = rebelsIn(s, 'b')[0]!.id
  s = addBattle(addArmy(s, rules, 'army-1', 'north', 'b', ['spear', 'spear']), ['army-1'], [rebels])
  s = monthOn(rules, s, 1)
  expect(s.greatRevolts[0]!.garrisoned).toBe(true)
  expect(s.provinces.b!.owner).toBe('north')
  // The battle over and the army gone, it still waits its six months.
  s = onlyArmies({ ...s, military: { ...s.military, battles: {} } }, [rebels])
  expect(monthOn(rules, s, 3).provinces.b!.owner).toBe('north')
  expect(monthOn(rules, s, 6).provinces.b!.owner).toBe('freeland')
})

test("beaten, the region is at 30 and doesn't rise again the next 1st", () => {
  const rules = rebellionRules()
  const s = greatRevoltDay(endRevolt(risen(rules), rules, 'b'), rules)
  expect(s.greatRevolts).toEqual([])
  expect(meterValue(s, rules, 'north', 'grip', 'r1')).toBe(fixed(30))
  // Only its own region resets.
  expect(meterValue(s, rules, 'north', 'grip', 'r2')).toBe(fixed(54.5))
  const next = metersMonth(onNextFirst(s, rules), rules)
  expect(next.greatRevolts).toEqual([])
  expect(meterValue(next, rules, 'north', 'grip', 'r1')).toBe(fixed(29.5))
})

test('a rebellion may go to a country that already exists', () => {
  // As Aidmirian Eccitia's goes to the Free Tribes.
  const rules = rebellionRules('south')
  const s = monthOn(rules, risen(rules, 'r2'), 1)
  expect(s.provinces.e!.owner).toBe('south')
  expect(
    Object.values(s.military.armies).some((a) => a.country === 'south' && a.province === 'e'),
  ).toBe(true)
})

test('a rebellion to no country leaves unowned land, its slaves freed', () => {
  // As the Great Desert's does.
  const rules = rebellionRules()
  const from = withProvince(start(rules), 'e', { slaves: 5000 })
  const s = monthOn(rules, risen(rules, 'r2', from), 1)
  expect(s.provinces.e!.owner).toBe(null)
  expect(s.provinces.e!.slaves).toBe(0)
})

test("an AI's great revolt is logged at each stage; the player hears only of its own", () => {
  const rules = revoltRules()
  const stages = (s: GameState) =>
    s.log.flatMap((e) => (e.kind === 'greatRevolt' ? [[e.country, e.cause, e.stage]] : []))
  const computer = { ...start(rules), player: null }
  const risen = startGreatRevolt(computer, rules, 'north', 'uprising', ['b', 'e'])
  const beaten = greatRevoltDay(endRevolt(endRevolt(risen, rules, 'b'), rules, 'e'), rules)
  expect(stages(beaten)).toEqual([
    ['north', 'uprising', 'rose'],
    ['north', 'uprising', 'beaten'],
  ])
  expect(Object.values(beaten.countries).flatMap((c) => c.pending)).toEqual([])
  const away = greatRevoltDay({ ...risen, day: risen.day + monthsToDays(rules, 6) }, rules)
  expect(stages(away).at(-1)).toEqual(['north', 'uprising', 'brokeAway'])
  // The player's own: its notice, and the log.
  const own = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b', 'e'])
  expect(notices(own)).toEqual(['greatRevoltRose'])
  expect(stages(own)).toEqual([['north', 'uprising', 'rose']])
})

test('a great revolt counts as faced when it rises and survived when beaten, not when it breaks away', () => {
  const rules = revoltRules()
  const risen = startGreatRevolt(start(rules), rules, 'north', 'uprising', ['b', 'e'])
  expect(risen.records.north!.greatRevolts).toEqual({ faced: 1, survived: 0 })
  const beaten = greatRevoltDay(endRevolt(endRevolt(risen, rules, 'b'), rules, 'e'), rules)
  expect(beaten.records.north!.greatRevolts).toEqual({ faced: 1, survived: 1 })
  const away = greatRevoltDay({ ...risen, day: risen.day + monthsToDays(rules, 6) }, rules)
  expect(away.records.north!.greatRevolts).toEqual({ faced: 1, survived: 0 })
})

test('the player whose land a revolt took gains a claim card on the country it woke', () => {
  const rules = revoltRules()
  const s = wake(start(rules), rules, 'rebelland', ['e'], 'north')
  expect(s.countries.north!.headlines).toEqual([
    { day: s.day, kind: 'claimGained', country: 'rebelland' },
  ])
})
