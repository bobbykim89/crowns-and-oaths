import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { isColony } from './faction-rules'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { cedeProvince, isCore } from './ownership'
import { setStock, withColonies, withRules } from './test-rules'

// Settling: any country whose land borders unowned land that broke away (outside the native regions) settles it
// with Leon's Settle order, without exploring.

const COLONIZATION = {
  factions: ['leon'],
  regions: ['wilds'],
  explore: { gold: fixed(30), food: fixed(10), months: 4 },
  settle: { gold: fixed(50), food: fixed(20), months: 12, manpower: 1_000 },
  harder: { terrains: ['jungle', 'mountains'], percent: percent(50) },
  responses: [
    { id: 'welcome' as const, chance: percent(40), settleTime: percent(50) },
    { id: 'trade' as const, chance: percent(40), gold: fixed(25) },
    { id: 'resist' as const, chance: percent(20) },
  ],
  natives: { peoplePerRegiment: 20_000 },
}

/** The test map with colonization: d is unowned (east), bordering north's a and south's c. */
const rules: GameRules = withRules((r) => {
  r.factions.colonization = COLONIZATION
})

const mountains: GameRules = withRules((r) => {
  r.factions.colonization = COLONIZATION
  r.provinces.find((p) => p.key === 'd')!.terrain = 'mountains'
})

/**
 * North as Leon with its colony d; g native land bordering d and south's c. No whole region becomes its holder's
 * core, so south holding all of east doesn't make d a core.
 */
const colonies: GameRules = withColonies((r) => {
  r.factions.colonization = COLONIZATION
  r.military.war.cores.wholeRegions = []
  r.provinces.find((p) => p.key === 'c')!.neighbors.push('g')
  r.provinces.find((p) => p.key === 'g')!.neighbors.push('c')
})

/** North (the player) and south, each with 500 gold, 500 food and 5,000 manpower. */
function start(r: GameRules = rules): GameState {
  let s = newGame(r, 1, 'north')
  for (const c of ['north', 'south']) {
    s = setStock(setStock(s, c, 'gold', fixed(500)), c, 'food', fixed(500))
    s = {
      ...s,
      countries: { ...s.countries, [c]: { ...s.countries[c]!, manpowerPool: fixed(5_000) } },
    }
  }
  return s
}

const settle = (province: string): Command => ({ type: 'settle', province })

function run(s: GameState, country: string, command: Command, r: GameRules = rules): GameState {
  const result = applyCommand(s, r, country, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

function refusal(s: GameState, country: string, command: Command, r: GameRules = rules) {
  const result = applyCommand(s, r, country, command)
  return result.ok ? null : result.refusal.reason
}

/** Days run until `s`'s day passes `until`. */
function runTo(s: GameState, until: number, r: GameRules = rules): GameState {
  let g = s
  while (g.day <= until) g = advanceDay(g, r)
  return g
}

const notices = (s: GameState, country = 'north') =>
  s.countries[country]!.pending.filter((p) => p.kind === 'notice')

test('a neighbour settles unowned land without exploring: 50 gold, 20 food, 1,000 manpower, 12 months', () => {
  const s = start()
  const after = run(s, 'north', settle('d'))
  const north = after.countries.north!
  expect(north.stock.gold).toBe(s.countries.north!.stock.gold - fixed(50))
  expect(north.stock.food).toBe(s.countries.north!.stock.food - fixed(20))
  expect(north.manpowerPool).toBe(s.countries.north!.manpowerPool - fixed(1_000))
  expect(after.colonization.d).toEqual({
    country: 'north',
    stage: 'settling',
    until: s.day + monthsToDays(rules, 12),
    response: null,
  })
})

test('jungle or mountains cost and take half again', () => {
  const s = start(mountains)
  const after = run(s, 'north', settle('d'), mountains)
  const north = after.countries.north!
  expect(north.stock.gold).toBe(s.countries.north!.stock.gold - fixed(75))
  expect(north.stock.food).toBe(s.countries.north!.stock.food - fixed(30))
  expect(north.manpowerPool).toBe(s.countries.north!.manpowerPool - fixed(1_500))
  expect(after.colonization.d!.until).toBe(s.day + monthsToDays(mountains, 18))
})

test('only a country whose land borders it may settle', () => {
  const s = cedeProvince(start(), rules, 'b', null)
  expect(refusal(s, 'south', settle('b'))).toBe('ui.colony.notBorder')
  expect(refusal(s, 'north', settle('b'))).toBeNull()
})

test('land someone owns is never settled', () => {
  expect(refusal(start(), 'north', settle('c'))).toBe('ui.colony.owned')
})

test('one site per province: a second country is refused and pays nothing', () => {
  const s = run(start(), 'north', settle('d'))
  expect(refusal(s, 'south', settle('d'))).toBe('ui.colony.site')
  expect(s.countries.south!.stock).toEqual(start().countries.south!.stock)
})

test("native land stays Leon's, explored first", () => {
  const s = start(colonies)
  expect(refusal(s, 'south', settle('g'), colonies)).toBe('ui.colony.native')
  expect(refusal(s, 'north', settle('g'), colonies)).toBe('ui.colony.notExplored')
})

test("settled, land that was the settler's core comes back a core", () => {
  let s = start()
  s = { ...s, provinces: { ...s.provinces, b: { ...s.provinces.b!, buildings: ['farm'] } } }
  s = cedeProvince(s, rules, 'b', null)
  const people = s.provinces.b!.population
  s = run(s, 'north', settle('b'))
  s = runTo(s, s.colonization.b!.until!)
  const b = s.provinces.b!
  expect(b.owner).toBe('north')
  expect(isCore(s, 'b')).toBe(true)
  expect(b.population).toBeGreaterThanOrEqual(people + 1_000 - 100)
  expect(b.buildings).toEqual(['farm'])
  expect(b.stability).toBeGreaterThan(0)
  expect(s.log).toContainEqual(
    expect.objectContaining({ kind: 'landSettled', country: 'north', province: 'b' }),
  )
  expect(notices(s).at(-1)).toMatchObject({
    notice: 'landSettled',
    country: 'north',
    province: 'b',
    core: true,
  })
})

test("settled, anyone else's land is a non-core to integrate", () => {
  let s = run(start(), 'north', settle('d'))
  s = runTo(s, s.colonization.d!.until!)
  const d = s.provinces.d!
  expect(d.owner).toBe('north')
  expect(isCore(s, 'd')).toBe(false)
  expect(d.conquest!.integrateOn).toBeGreaterThan(s.day)
  expect(d.colony).toBeUndefined()
  expect(notices(s).at(-1)).toMatchObject({ notice: 'landSettled', province: 'd', core: false })
})

test('settled by Leon in its colonial region, the land is a colony again', () => {
  const broken = cedeProvince(start(colonies), colonies, 'd', null)
  let byLeon = run(broken, 'north', settle('d'), colonies)
  byLeon = runTo(byLeon, byLeon.colonization.d!.until!, colonies)
  expect(byLeon.provinces.d!.owner).toBe('north')
  expect(isColony(byLeon, colonies, 'd')).toBe(true)
  expect(isCore(byLeon, 'd')).toBe(true)
  let bySouth = run(broken, 'south', settle('d'), colonies)
  bySouth = runTo(bySouth, bySouth.colonization.d!.until!, colonies)
  expect(bySouth.provinces.d!.owner).toBe('south')
  expect(isColony(bySouth, colonies, 'd')).toBe(false)
  expect(isCore(bySouth, 'd')).toBe(false)
})

test('a site whose settler no longer borders it is lost, no refund, the player told', () => {
  let s = run(start(), 'north', settle('d'))
  const gold = s.countries.north!.stock.gold
  s = cedeProvince(s, rules, 'a', 'south')
  s = advanceDay(s, rules)
  expect(s.colonization.d).toBeUndefined()
  // A day's income at most: the 50 gold paid is not refunded.
  expect(s.countries.north!.stock.gold).toBeLessThan(gold + fixed(50))
  expect(notices(s).at(-1)).toMatchObject({
    notice: 'landSiteLost',
    country: 'north',
    province: 'd',
  })
})

test('a site whose land gains an owner is lost', () => {
  let s = run(start(), 'north', settle('d'))
  s = cedeProvince(s, rules, 'd', 'south')
  s = advanceDay(s, rules)
  expect(s.colonization.d).toBeUndefined()
})
