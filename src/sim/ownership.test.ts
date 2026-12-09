import { expect, test } from 'vitest'
import { mayEnter } from './army-paths'
import { commandRefusal } from './commands'
import { runEconomyDay } from './economy-day'
import { placementProblem } from './economy-rules'
import { eatenBy, foodDemand } from './economy-state'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { withManpower } from './manpower'
import { recruitProblem } from './military'
import { mercenaryProblem } from './military-commands'
import { capitalOf, isCapital, ownedBy, ownerOf } from './ownership'
import { localStability } from './stability'
import { merchantsOf } from './trade'
import { normal, setRevolt, setStability, testRules, withBuildings } from './test-rules'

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
  const guild = withBuildings(s, 'b', ['merchant_guild'])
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
