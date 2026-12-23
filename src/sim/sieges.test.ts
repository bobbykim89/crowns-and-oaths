import { expect, test } from 'vitest'
import { percent } from './fixed'
import { newGame, type GameState } from './game'
import { REBELS } from './military'
import { controllerOf } from './ownership'
import { fortressIn } from './research'
import { hasFortress, siegeDay, siegeDays } from './sieges'
import {
  addArmy,
  onlyArmies,
  runDays,
  testRules,
  withBuildings,
  withPower,
  withProvince,
  withRelation,
  withResearchBonuses,
  withEast,
  withRules,
  withWar,
  withJobs,
  withStaffed,
} from './test-rules'
import { declareWar } from './war-sides'

const rules = testRules()
/** North (the player) at war with south, with no armies anywhere. */
const atWar = (): GameState => {
  const s = withPower(withRelation(newGame(rules, 1, 'north'), 'north', 'south', 20), 'north', 100)
  return onlyArmies(declareWar(s, rules, 'north', 'south'), [])
}
/** `state` after `days` of sieges alone. */
const sieging = (state: GameState, days: number): GameState => {
  let s = state
  for (let i = 0; i < days; i++) s = siegeDay(s, rules)
  return s
}
const fortified = (s: GameState) => withBuildings(s, 'c', ['royal_palace', 'fortress'])

test('an army in an enemy province without a fortress occupies it after 10 days', () => {
  const s = addArmy(atWar(), rules, 'army-1', 'north', 'c', ['levy'])
  expect(siegeDays(s, rules, 'c', 'north')).toBe(10)
  const nine = runDays(s, 9, rules)
  expect(nine.provinces.c!.siege).toEqual({ country: 'north', days: 9 })
  expect(nine.provinces.c!.occupier).toBeNull()
  const ten = runDays(nine, 1, rules)
  expect(ten.provinces.c!.occupier).toBe('north')
  expect(ten.provinces.c!.siege).toBeNull()
  expect(controllerOf(ten, 'c')).toBe('north')
  expect(ten.provinces.c!.owner).toBe('south')
})

test('a fortress holds out 60 days, 10% less per auxiliary artillery and 25% per siege artillery', () => {
  const s = fortified(atWar())
  const days = (units: string[]) =>
    siegeDays(addArmy(s, rules, 'army-1', 'north', 'c', units), rules, 'c', 'north')
  expect(days(['levy'])).toBe(60)
  expect(days(['levy', 'engineer'])).toBe(54)
  expect(days(['siege'])).toBe(45)
  expect(days(['engineer', 'siege'])).toBe(39)
  // The artillery counts over every army of the side there.
  const two = addArmy(
    addArmy(s, rules, 'army-1', 'north', 'c', ['siege']),
    rules,
    'army-2',
    'north',
    'c',
    ['siege'],
  )
  expect(siegeDays(two, rules, 'c', 'north')).toBe(30)
  const held = sieging(addArmy(s, rules, 'army-1', 'north', 'c', ['siege']), 44)
  expect(held.provinces.c!.occupier).toBeNull()
  expect(sieging(held, 1).provinces.c!.occupier).toBe('north')
})

test('a siege takes at least 10 days however much artillery', () => {
  const s = fortified(atWar())
  const days = (units: string[]) =>
    siegeDays(addArmy(s, rules, 'army-1', 'north', 'c', units), rules, 'c', 'north')
  expect(days(['siege', 'siege', 'siege', 'siege'])).toBe(10)
  expect(days(['siege', 'siege', 'siege', 'engineer', 'engineer'])).toBe(10)
  expect(days(['siege', 'siege', 'siege'])).toBe(15)
})

test('leaving or losing a battle resets the siege', () => {
  const s = sieging(addArmy(atWar(), rules, 'army-1', 'north', 'c', ['levy']), 5)
  expect(s.provinces.c!.siege).toEqual({ country: 'north', days: 5 })
  const left = siegeDay(onlyArmies(s, []), rules)
  expect(left.provinces.c!.siege).toBeNull()
  // Back again, it starts over.
  const back = siegeDay(addArmy(left, rules, 'army-1', 'north', 'c', ['levy']), rules)
  expect(back.provinces.c!.siege).toEqual({ country: 'north', days: 1 })
})

test('no siege runs while an enemy army stands there', () => {
  let s = addArmy(atWar(), rules, 'army-1', 'north', 'c', ['levy'])
  s = sieging(s, 3)
  s = addArmy(s, rules, 'army-2', 'south', 'c', ['levy'])
  const after = sieging(s, 12)
  expect(after.provinces.c!.siege).toBeNull()
  expect(after.provinces.c!.occupier).toBeNull()
})

test('rebels never occupy', () => {
  const s = addArmy(atWar(), rules, 'army-1', REBELS, 'c', ['rebels'])
  const after = sieging(s, 12)
  expect(after.provinces.c!.siege).toBeNull()
  expect(after.provinces.c!.occupier).toBeNull()
  // And a rebel army in an occupied province doesn't count as the owner's side retaking it.
  const held = withProvince(s, 'c', { occupier: 'north' })
  expect(sieging(held, 12).provinces.c!.occupier).toBe('north')
})

test("the owner's side retakes an occupied province the same way", () => {
  const s = addArmy(
    withProvince(atWar(), 'c', { occupier: 'north' }),
    rules,
    'army-1',
    'south',
    'c',
    ['levy'],
  )
  const nine = sieging(s, 9)
  expect(nine.provinces.c!.siege).toEqual({ country: 'south', days: 9 })
  const ten = sieging(nine, 1)
  expect(ten.provinces.c!.occupier).toBeNull()
  expect(controllerOf(ten, 'c')).toBe('south')
})

test('a besieger at war with the occupier but not the owner hands the province back to its owner', () => {
  // East (war-1 with south) holds south's c; north fights east (war-2) but not south.
  const r = withEast()
  let s = onlyArmies(newGame(r, 1, 'north'), [])
  s = withWar(s, ['east'], ['south'])
  s = withWar(s, ['north'], ['east'])
  s = withProvince(s, 'c', { occupier: 'east' })
  s = addArmy(s, r, 'army-1', 'north', 'c', ['levy'])
  let after = s
  for (let i = 0; i < 10; i++) after = siegeDay(after, r)
  expect(after.provinces.c!.occupier).toBeNull()
  expect(controllerOf(after, 'c')).toBe('south')
})

test("a siege the player's side wins adds a headline and no pop-up", () => {
  const before = addArmy(atWar(), rules, 'army-1', 'north', 'c', ['levy'])
  const s = sieging(before, 10)
  expect(s.countries.north!.headlines.at(-1)).toEqual({
    day: s.day,
    kind: 'took',
    province: 'c',
    by: 'north',
  })
  expect(s.countries.north!.pending).toEqual(before.countries.north!.pending)
})

/** North (the player) and east at war with south, with no armies anywhere. */
const withAlly = () => {
  const r = withEast()
  const s = withWar(onlyArmies(newGame(r, 1, 'north'), []), ['north', 'east'], ['south'])
  return { r, s }
}

test("an ally's siege is the ally's headline, and retaking is 'retook'", () => {
  const { r, s } = withAlly()
  let took = addArmy(s, r, 'army-1', 'east', 'c', ['levy'])
  for (let i = 0; i < 10; i++) took = siegeDay(took, r)
  expect(took.countries.north!.headlines).toEqual([
    { day: took.day, kind: 'took', province: 'c', by: 'east' },
  ])
  let retook = addArmy(withProvince(s, 'b', { occupier: 'south' }), r, 'army-1', 'east', 'b', [
    'levy',
  ])
  for (let i = 0; i < 10; i++) retook = siegeDay(retook, r)
  expect(retook.countries.north!.headlines).toEqual([
    { day: retook.day, kind: 'retook', province: 'b', by: 'east' },
  ])
})

test("an enemy taking the player's province is a 'lost' headline", () => {
  const s = sieging(addArmy(atWar(), rules, 'army-1', 'south', 'b', ['levy']), 10)
  expect(s.provinces.b!.occupier).toBe('south')
  expect(s.countries.north!.headlines).toEqual([
    { day: s.day, kind: 'lost', province: 'b', by: 'south' },
  ])
})

test('two sieges won on one day add two headlines, and only the newest 20 are kept', () => {
  let s = addArmy(atWar(), rules, 'army-1', 'north', 'c', ['levy'])
  s = addArmy(s, rules, 'army-2', 'south', 'b', ['levy'])
  const old = Array.from({ length: 19 }, (_, i) => ({
    day: i,
    kind: 'took' as const,
    province: 'c',
    by: 'north',
  }))
  s = { ...s, countries: { ...s.countries, north: { ...s.countries.north!, headlines: old } } }
  const after = sieging(s, 10)
  const kept = after.countries.north!.headlines
  expect(kept).toHaveLength(20)
  expect(kept[0]!.day).toBe(1)
  expect(kept.slice(-2).map((h) => [h.kind, 'province' in h ? h.province : null])).toEqual([
    ['lost', 'b'],
    ['took', 'c'],
  ])
})

test("another country's siege between strangers adds nothing", () => {
  const r = withEast()
  let s = withWar(onlyArmies(newGame(r, 1, 'north'), []), ['east'], ['south'])
  s = addArmy(s, r, 'army-1', 'east', 'c', ['levy'])
  for (let i = 0; i < 10; i++) s = siegeDay(s, r)
  expect(s.provinces.c!.occupier).toBe('east')
  expect(s.countries.north!.headlines).toEqual([])
})

test('an army marching through an enemy province neither besieges it nor holds off its own side', () => {
  const marching = addArmy(atWar(), rules, 'army-1', 'north', 'c', ['levy'], { path: ['b'] })
  const passed = sieging(marching, 12)
  expect(passed.provinces.c!.siege).toBeNull()
  expect(passed.provinces.c!.occupier).toBeNull()
  // A second army of its side standing there still besieges, with the marcher passing through.
  const both = addArmy(marching, rules, 'army-2', 'north', 'c', ['levy'])
  expect(sieging(both, 3).provinces.c!.siege).toEqual({ country: 'north', days: 3 })
})

test('Fortification lengthens a fortress siege', () => {
  const s = addArmy(fortified(atWar()), rules, 'army-1', 'north', 'c', ['levy'])
  const walls = (amount: number) =>
    siegeDays(
      withResearchBonuses(s, 'south', { 'building.fortress.efficiency': percent(amount) }),
      rules,
      'c',
      'north',
    )
  expect(walls(15)).toBe(69)
  expect(walls(45)).toBe(87)
  // The besieger's own Fortification does nothing here.
  expect(
    siegeDays(
      withResearchBonuses(s, 'north', { 'building.fortress.efficiency': percent(45) }),
      rules,
      'c',
      'north',
    ),
  ).toBe(60)
})

test('a fortress only its terrain gives holds out, and takes Fortification', () => {
  // A modded fortress that stands only in desert (c is desert, d plains).
  const desertFort = withRules((r) => {
    const fort = r.buildings.find((b) => b.id === 'fortress')!
    fort.inTerrain = { desert: { fortress: fort.effects.fortress } }
    fort.effects = { ...fort.effects, fortress: null }
  })
  const s = addArmy(fortified(atWar()), rules, 'army-1', 'north', 'c', ['levy'])
  expect(hasFortress(s, desertFort, 'c')).toBe(true)
  expect(fortressIn(s, desertFort, 'c')?.defense).toBe(percent(20))
  expect(siegeDays(s, desertFort, 'c', 'north')).toBe(60)
  const walls = withResearchBonuses(s, 'south', { 'building.fortress.efficiency': percent(15) })
  expect(siegeDays(walls, desertFort, 'c', 'north')).toBe(69)
  // On d's plains the same building is no fortress.
  const plains = withBuildings(s, 'd', ['fortress'])
  expect(hasFortress(plains, desertFort, 'd')).toBe(false)
  expect(fortressIn(plains, desertFort, 'd')).toBeNull()
})

test('the Siege Rig makes a unit cut sieges', () => {
  const s = addArmy(fortified(atWar()), rules, 'army-1', 'north', 'c', ['knight'])
  expect(siegeDays(s, rules, 'c', 'north')).toBe(60)
  const rigged = withResearchBonuses(s, 'north', { 'siege.cut.knight': percent(25) })
  expect(siegeDays(rigged, rules, 'c', 'north')).toBe(45)
  // Another country's rig cuts nothing for north.
  const theirs = withResearchBonuses(s, 'south', { 'siege.cut.knight': percent(25) })
  expect(siegeDays(theirs, rules, 'c', 'north')).toBe(60)
})

test("an occupied fortress defends and holds out with its occupier's research", () => {
  // North occupies south's fortified c; south comes to retake it.
  let s = withProvince(fortified(atWar()), 'c', { occupier: 'north' })
  s = withResearchBonuses(s, 'north', { 'building.fortress.efficiency': percent(30) })
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy'])
  expect(siegeDays(s, rules, 'c', 'south')).toBe(78)
  // Its walls defend the occupier: 20% × 1.3.
  expect(fortressIn(s, rules, 'c')!.defense).toBe(percent(26))
  const ownersOnly = withResearchBonuses(withResearchBonuses(s, 'north', {}), 'south', {
    'building.fortress.efficiency': percent(30),
  })
  expect(siegeDays(ownersOnly, rules, 'c', 'south')).toBe(60)
})

test('a half-staffed fortress gives +10% defense and a siege halfway between none and a full fortress', () => {
  const r = withJobs({ fortress: { lowWage: 2000 } })
  const half = withStaffed(atWar(), 'c', ['royal_palace', 'fortress'], [{}, { lowWage: 1000 }])
  expect(fortressIn(half, r, 'c')?.defense).toBe(percent(10))
  // 10 days with no fortress, 60 with a full one: 10 + 50 x 1/2.
  expect(siegeDays(addArmy(half, r, 'army-1', 'north', 'c', ['levy']), r, 'c', 'north')).toBe(35)
  const full = withStaffed(atWar(), 'c', ['royal_palace', 'fortress'], [{}, { lowWage: 2000 }])
  expect(siegeDays(addArmy(full, r, 'army-1', 'north', 'c', ['levy']), r, 'c', 'north')).toBe(60)
  const empty = withStaffed(atWar(), 'c', ['royal_palace', 'fortress'], [])
  expect(siegeDays(addArmy(empty, r, 'army-1', 'north', 'c', ['levy']), r, 'c', 'north')).toBe(10)
})
