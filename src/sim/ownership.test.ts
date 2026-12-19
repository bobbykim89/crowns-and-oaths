import { expect, test } from 'vitest'
import { mayEnter } from './army-paths'
import { applyCommand, commandRefusal } from './commands'
import { navyDay } from './navy-day'
import { runEconomyDay } from './economy-day'
import { placementProblem } from './economy-rules'
import { eatenBy, foodDemand } from './economy-state'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { withManpower } from './manpower'
import { recruitProblem } from './military'
import { mercenaryProblem } from './military-commands'
import {
  buildingWorks,
  capitalOf,
  cedeProvince,
  isCapital,
  isCore,
  newCapital,
  ownedBy,
  ownerOf,
} from './ownership'
import { localStability } from './stability'
import { merchantsOf } from './trade'
import { fromDayNumber } from './calendar'
import { advanceDay } from './game'
import { monthsToDays } from './modifiers'
import { provinceOutput } from './province-output'
import { EMPTY_MONTH, type Route } from './trade'
import {
  normal,
  setConstruction,
  setStock,
  setRevolt,
  setStability,
  testRules,
  withBuildings,
  withFaction,
  withProvince,
  withSeaLane,
} from './test-rules'

const rules = testRules()
const start = () => normal(newGame(rules, 1, 'north'))

/** `state` with `province` owned by `owner` in the state alone; the rules still say otherwise. */
function owned(state: GameState, province: string, owner: string | null): GameState {
  return {
    ...state,
    provinces: { ...state.provinces, [province]: { ...state.provinces[province]!, owner } },
  }
}

function withCapital(state: GameState, country: string, capital: string): GameState {
  return {
    ...state,
    countries: { ...state.countries, [country]: { ...state.countries[country]!, capital } },
  }
}

test("a new game copies the scenario's owners and capitals into the state", () => {
  const s = start()
  expect(s.provinces.b!.owner).toBe('north')
  expect(s.provinces.c!.owner).toBe('south')
  expect(s.provinces.d!.owner).toBeNull()
  expect(ownerOf(s, 'b')).toBe('north')
  expect(ownerOf(s, 'nowhere')).toBeNull()
  expect(s.countries.north!.capital).toBe('a')
  expect(capitalOf(s, 'south')).toBe('c')
  expect(isCapital(s, 'a')).toBe(true)
  expect(isCapital(s, 'b')).toBe(false)
})

test("ownedBy lists a country's provinces from the state, in map order", () => {
  const s = owned(start(), 'b', 'south')
  expect(ownedBy(s, rules, 'south').map((p) => p.key)).toEqual(['b', 'c'])
  expect(ownedBy(s, rules, 'north').map((p) => p.key)).toEqual(['a', 'e'])
})

test("every rule reads a province's owner from the state", () => {
  const before = start()
  const s = owned(before, 'b', 'south')
  // Tax: b's goes to south, not north.
  const taxed = (g: GameState, c: string) => runEconomyDay(g, rules).countries[c]!.month.gold.tax
  expect(taxed(s, 'south')).toBeGreaterThan(taxed(before, 'south'))
  expect(taxed(s, 'north')).toBeLessThan(taxed(before, 'north'))
  // Manpower and food: b's people are south's.
  const manpower = (g: GameState, c: string) => withManpower(g, rules).countries[c]!.manpower
  expect(manpower(s, 'south')).toBeGreaterThan(manpower(before, 'south'))
  expect(foodDemand(s, rules, 'south') - foodDemand(before, rules, 'south')).toBe(
    eatenBy(s.provinces.b!.population, rules),
  )
  // Local stability follows south's national stability.
  const steady = setStability(setStability(s, 'south', fixed(80)), 'north', fixed(20))
  expect(localStability(steady, rules, 'b')).toBe(fixed(80))
  // Recruiting and building: north no longer may; south may as far as ownership goes.
  expect(recruitProblem(s, rules, 'north', 'b', 'levy')?.reason).toBe(
    'ui.military.refusal.notOwned',
  )
  expect(recruitProblem(s, rules, 'south', 'b', 'levy')?.reason).not.toBe(
    'ui.military.refusal.notOwned',
  )
  const build = { type: 'build', province: 'b', building: 'farm' } as const
  expect(commandRefusal(s, rules, 'north', build)?.reason).toBe('ui.build.notYours')
  expect(commandRefusal(s, rules, 'south', build)?.reason).not.toBe('ui.build.notYours')
  // Merchants: a guild in b gives them to south.
  // A guild works only in its owner's capital.
  const guild = withCapital(withBuildings(s, 'b', ['merchant_guild']), 'south', 'b')
  expect(merchantsOf(guild, rules, 'south').total).toBe(2)
  expect(merchantsOf(guild, rules, 'north').total).toBe(0)
  // Armies: b is south's land now.
  expect(mayEnter(s, rules, 'north', 'b')).toBe(false)
  expect(mayEnter(s, rules, 'south', 'b')).toBe(true)
})

test("the capital is read from the state: mercenaries are hired in it and a palace's place follows it", () => {
  const s = withCapital(start(), 'north', 'b')
  expect(mercenaryProblem(setRevolt(s, 'b'), rules, 'north', 'sellsword')?.reason).toBe(
    'ui.military.refusal.inRevolt',
  )
  expect(mercenaryProblem(setRevolt(s, 'a'), rules, 'north', 'sellsword')?.reason).not.toBe(
    'ui.military.refusal.inRevolt',
  )
  const palace = rules.buildings.find((b) => b.id === 'royal_palace')!
  const province = (key: string) => rules.provinces.find((p) => p.key === key)!
  expect(placementProblem(palace, province('a'), isCapital(s, 'a'))).toBe('ui.build.needsCapital')
  expect(placementProblem(palace, province('b'), isCapital(s, 'b'))).toBeNull()
})

/** The day before the first 1st on or after `day`. */
function eveOfFirstFrom(day: number): number {
  let d = day
  while (fromDayNumber(rules.calendar, d).day !== 1) d++
  return d - 1
}

test('every starting province is a core', () => {
  const s = start()
  for (const key of ['a', 'b', 'c', 'd', 'e']) {
    expect(isCore(s, key), key).toBe(true)
    expect(s.provinces[key]!.conquest, key).toBeNull()
  }
})

test('a ceded province may start integrating 5 years after it changed hands', () => {
  const s = cedeProvince(start(), rules, 'b', 'south')
  expect(s.provinces.b!.owner).toBe('south')
  expect(isCore(s, 'b')).toBe(false)
  expect(s.provinces.b!.conquest).toEqual({
    from: 'north',
    integrateOn: start().day + monthsToDays(rules, 5 * 12),
    integration: null,
  })
})

test('a non-core no longer becomes a core by itself', () => {
  const s = cedeProvince(start(), rules, 'b', 'south')
  const later = advanceDay(
    { ...s, day: eveOfFirstFrom(s.day + monthsToDays(rules, 11 * 12)) },
    rules,
  )
  expect(isCore(later, 'b')).toBe(false)
  expect(later.provinces.b!.conquest).not.toBeNull()
})

test('holding a whole Kush region cores it at once', () => {
  // The test rules' whole regions: east, which is c (south's) and d (unowned).
  const s = cedeProvince(start(), rules, 'd', 'south')
  expect(isCore(s, 'd')).toBe(true)
  expect(isCore(s, 'c')).toBe(true)
  // West isn't one: b stays non-core though south would then hold part of it.
  expect(isCore(cedeProvince(start(), rules, 'b', 'south'), 'b')).toBe(false)
})

test('a province going back to the country it was taken from is a core again', () => {
  const taken = cedeProvince(start(), rules, 'b', 'south')
  const back = cedeProvince(taken, rules, 'b', 'north')
  expect(isCore(back, 'b')).toBe(true)
  expect(back.provinces.b!.conquest).toBeNull()
  // Passed on to a third owner first, it still remembers north.
  const passed = cedeProvince(cedeProvince(taken, rules, 'b', null), rules, 'b', 'north')
  expect(isCore(passed, 'b')).toBe(true)
})

test("ceding stops construction, ends the revolt and closes the old owner's domestic route there", () => {
  const route: Route = {
    id: 'route-1',
    owner: 'north',
    merchants: 1,
    relationship: fixed(20),
    stopped: false,
    since: 0,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'domestic',
    province: 'b',
  }
  let s = setRevolt(
    setConstruction(start(), 'b', { kind: 'infrastructure', progress: fixed(0.5) }),
    'b',
  )
  s = { ...s, trade: { ...s.trade, routes: [route] } }
  const gold = s.countries.north!.stock.gold
  const after = cedeProvince(s, rules, 'b', 'south')
  expect(after.provinces.b!.construction).toBeNull()
  expect(after.provinces.b!.revolt).toBe(false)
  expect(after.trade.routes).toEqual([])
  expect(after.countries.north!.stock.gold).toBe(gold)
})

test('a country that loses its capital gets the best province left', () => {
  // b at infrastructure 3 is a city (weight 2) and beats e (weight 1), though e has more people.
  const s = withProvince(start(), 'b', { infrastructure: 3 })
  expect(newCapital(s, rules, 'north')).toBe('a')
  const lost = cedeProvince(s, rules, 'a', 'south')
  expect(lost.countries.north!.capital).toBe('b')
  expect(isCapital(lost, 'b')).toBe(true)
  // Non-core, b gives way to e, a core.
  const nonCore = withProvince(s, 'b', {
    conquest: { from: 'south', integrateOn: s.day + 1000, integration: null },
  })
  expect(cedeProvince(nonCore, rules, 'a', 'south').countries.north!.capital).toBe('e')
  // South keeps its own capital.
  expect(lost.countries.south!.capital).toBe('c')
})

test("a royal palace works only in its owner's capital", () => {
  const palace = rules.buildings.find((b) => b.id === 'royal_palace')!
  const farm = rules.buildings.find((b) => b.id === 'farm')!
  // b is a city, so it becomes north's capital when a is lost.
  const s = withProvince(withBuildings(start(), 'b', ['royal_palace']), 'b', { infrastructure: 3 })
  expect(buildingWorks(s, palace, 'a')).toBe(true)
  expect(buildingWorks(s, palace, 'b')).toBe(false)
  expect(buildingWorks(s, farm, 'b')).toBe(true)
  const lost = cedeProvince(s, rules, 'a', 'south')
  expect(lost.countries.north!.capital).toBe('b')
  expect(buildingWorks(lost, palace, 'b')).toBe(true)
  expect(buildingWorks(lost, palace, 'a')).toBe(false)
  // The palace left in a gives south nothing.
  const bare = withBuildings(lost, 'a', [])
  expect(provinceOutput(lost, rules, 'a').tax).toBe(provinceOutput(bare, rules, 'a').tax)
  expect(provinceOutput(lost, rules, 'b').tax).toBeGreaterThan(
    provinceOutput(withBuildings(lost, 'b', []), rules, 'b').tax,
  )
})

test('a province ceded to a country that keeps no slaves frees them', () => {
  const keeping = withFaction(rules, 'south', 'masters', [])
  const r = {
    ...keeping,
    factions: {
      ...keeping.factions,
      slaves: { ...keeping.factions.slaves, factions: ['masters'] },
    },
  }
  const s = withProvince(start(), 'b', { slaves: 30_000 })
  // South keeps slaves: they stay slaves.
  expect(cedeProvince(s, r, 'b', 'south').provinces.b!.slaves).toBe(30_000)
  // Nobody keeps slaves on unowned land or in north.
  expect(cedeProvince(s, rules, 'b', 'south').provinces.b).toMatchObject({
    population: 100_000,
    slaves: 0,
  })
  expect(cedeProvince(s, r, 'b', null).provinces.b!.slaves).toBe(0)
})

test("a country's region wait replaces the 5 years, 0 meaning at once", () => {
  // North's wait in region east (c, d) is 2 years.
  const s0 = start()
  const waiting = (years: number): GameState => ({
    ...s0,
    countries: { ...s0.countries, north: { ...s0.countries.north!, coreTimes: { east: years } } },
  })
  const took = cedeProvince(waiting(2), rules, 'c', 'north')
  expect(took.provinces.c!.conquest).toEqual({
    from: 'south',
    integrateOn: s0.day + monthsToDays(rules, 2 * 12),
    integration: null,
  })
  expect(cedeProvince(waiting(0), rules, 'c', 'north').provinces.c!.conquest?.integrateOn).toBe(
    s0.day,
  )
  // Elsewhere, and for anyone else, the usual 5.
  const lost = cedeProvince(waiting(2), rules, 'b', 'south')
  expect(lost.provinces.b!.conquest?.integrateOn).toBe(s0.day + monthsToDays(rules, 5 * 12))
})

test('a ceded port drops its ship targets and their wait', () => {
  const r = withSeaLane()
  let s = setStock(newGame(r, 1, 'north'), 'north', 'gold', fixed(1000))
  const set = applyCommand(s, r, 'north', {
    type: 'setShipTarget',
    port: 'e',
    ship: 'caravel',
    count: 2,
  })
  if (!set.ok) throw new Error(set.refusal.reason)
  s = { ...set.state, navy: { ...set.state.navy, waiting: { e: 'ui.navy.waiting.gold' } } }
  s = cedeProvince(s, r, 'e', 'south')
  expect(s.navy.targets.e).toBeUndefined()
  expect(s.navy.waiting.e).toBeUndefined()
  expect(navyDay(s, r).navy.orders).toEqual([])
})
