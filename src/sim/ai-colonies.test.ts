import { expect, test } from 'vitest'
import { think } from './ai'
import { colonyMove, settleMove } from './ai-colonies'
import { settleProblem } from './colonization'
import { cedeProvince } from './ownership'
import { emptyLedger } from './economy-state'
import { fixed, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { REBELS } from './military'
import { setStock, testProfile, TEST_AI_RULES, withColonies, withRules } from './test-rules'

// The AI's colonization: Leon settles what it has explored, else explores the cheapest native land next to
// its colonies, a few sites at a time, keeping its gold reserve.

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

/**
 * North as Leon (its profile colonizing `sites` at once, or not at all) with its colony d, and three native
 * provinces next to d: g (jungle, first on the map), h and i (plains).
 */
function leonRules(sites: number | null = 2): GameRules {
  const r = withColonies((x) => {
    x.factions.colonization = COLONIZATION
    x.provinces.find((p) => p.key === 'g')!.terrain = 'jungle'
    for (const key of ['h', 'i']) {
      x.provinces.push({ ...x.provinces.find((p) => p.key === 'g')!, key, terrain: 'plains' })
      x.provinces.find((p) => p.key === 'd')!.neighbors.push(key)
      x.start.population[key] = 40_000
    }
  })
  const leon = testProfile('leon', { habits: sites === null ? {} : { colonizes: { sites } } })
  return { ...r, ai: { ...TEST_AI_RULES, profiles: [...TEST_AI_RULES.profiles, leon] } }
}

/** North with `gold`, 500 food and 5,000 manpower, last month's bills `bills` gold; the AI on. */
function leon(r: GameRules, gold = 500, bills = 0): GameState {
  let s = newGame(r, 1, null, { ai: true })
  s = setStock(setStock(s, 'north', 'gold', fixed(gold)), 'north', 'food', fixed(500))
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, upkeep: -fixed(bills) } }
  return {
    ...s,
    countries: {
      ...s.countries,
      north: { ...s.countries.north!, manpowerPool: fixed(5_000), lastMonth },
    },
  }
}

const site = (stage: 'exploring' | 'explored' | 'settling') => ({
  country: 'north',
  stage,
  until: stage === 'explored' ? null : 99_999,
  response: stage === 'exploring' ? null : ('welcome' as const),
})

test('Leon settles an explored site first', () => {
  const s = { ...leon(leonRules()), colonization: { h: site('explored') } }
  expect(colonyMove(s, leonRules(), 'north')).toEqual({ type: 'settle', province: 'h' })
})

test('Leon explores the cheapest native province next to its colonies', () => {
  // g is a jungle (50% dearer) and first on the map: h, plains, costs least.
  expect(colonyMove(leon(leonRules()), leonRules(), 'north')).toEqual({
    type: 'explore',
    province: 'h',
  })
})

test('Leon keeps two colonies in the making at most', () => {
  const r = leonRules()
  const one = { ...leon(r), colonization: { g: site('exploring') } }
  expect(colonyMove(one, r, 'north')).toEqual({ type: 'explore', province: 'h' })
  const two = { ...leon(r), colonization: { g: site('exploring'), h: site('settling') } }
  expect(colonyMove(two, r, 'north')).toBeNull()
})

test('Leon waits while its gold is below the reserve plus the cost', () => {
  // Bills of 10 a month: a reserve of 60. Exploring h costs 30.
  const r = leonRules()
  expect(colonyMove(leon(r, 89, 10), r, 'north')).toBeNull()
  expect(colonyMove(leon(r, 90, 10), r, 'north')).toEqual({ type: 'explore', province: 'h' })
  // Short of the settling's 50 over the reserve, it saves for the explored site rather than explore more.
  const saving = { ...leon(r, 100, 10), colonization: { g: site('explored') } }
  expect(colonyMove(saving, r, 'north')).toBeNull()
  // Even when it can't pay the settling at all (40 gold of 50), though exploring (30) is in reach.
  const poor = { ...leon(r, 40), colonization: { g: site('explored') } }
  expect(colonyMove(poor, r, 'north')).toBeNull()
  // A site natives hold can't be settled: it is passed over.
  const held = { ...leon(r), colonization: { g: site('explored') } }
  const natives = {
    ...held,
    military: {
      ...held.military,
      armies: {
        ...held.military.armies,
        'army-n': {
          id: 'army-n',
          country: REBELS,
          number: 1,
          province: 'g',
          regiments: [],
          commander: null,
          morale: 0,
          path: [],
          progress: 0,
          retreating: false,
        },
      },
    },
  }
  expect(colonyMove(natives, r, 'north')).toEqual({ type: 'explore', province: 'h' })
})

test("sites natives hold don't count toward Leon's two", () => {
  const r = leonRules()
  const native = (province: string) => ({
    id: `army-${province}`,
    country: REBELS,
    number: 1,
    province,
    regiments: [],
    commander: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
  })
  const s = { ...leon(r), colonization: { g: site('explored'), h: site('explored') } }
  const held = {
    ...s,
    military: {
      ...s.military,
      armies: { ...s.military.armies, 'army-g': native('g'), 'army-h': native('h') },
    },
  }
  // Both its explored sites resist it, so it explores the next native land rather than stop for good.
  expect(colonyMove(held, r, 'north')).toEqual({ type: 'explore', province: 'i' })
})

test('a country without the habit colonizes nothing', () => {
  expect(colonyMove(leon(leonRules(null)), leonRules(null), 'north')).toBeNull()
})

test("Leon's think explores", () => {
  const r = leonRules()
  const after = think(leon(r), r, 'north')
  expect(after.colonization.h).toMatchObject({ country: 'north', stage: 'exploring' })
})

// Settling land that broke away: any AI country whose land borders it settles it, one at a time, keeping its
// reserve. The test map's d is unowned (east), between north's a and south's c.

const settling: GameRules = withRules((r) => {
  r.factions.colonization = COLONIZATION
})

/** North and south each with `gold`, 500 food and 5,000 manpower, last month's bills `bills` gold; the AI on. */
function neighbours(r: GameRules = settling, gold = 500, bills = 0): GameState {
  let s = newGame(r, 1, null, { ai: true })
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, upkeep: -fixed(bills) } }
  for (const c of ['north', 'south']) {
    s = setStock(setStock(s, c, 'gold', fixed(gold)), c, 'food', fixed(500))
    s = {
      ...s,
      countries: {
        ...s.countries,
        [c]: { ...s.countries[c]!, manpowerPool: fixed(5_000), lastMonth },
      },
    }
  }
  return s
}

test('the AI settles land beside it that broke away', () => {
  expect(settleMove(neighbours(), settling, 'south')).toEqual({ type: 'settle', province: 'd' })
})

test('it keeps its reserve', () => {
  const short = neighbours(settling, 100, 100)
  const floor = TEST_AI_RULES.reserveMonths * 100
  expect(floor + 50).toBeGreaterThan(100)
  expect(settleMove(short, settling, 'south')).toBeNull()
})

test('one at a time', () => {
  let s = neighbours()
  s = { ...s, colonization: { d: { ...site('settling'), country: 'north' } } }
  s = cedeProvince(s, settling, 'b', null)
  expect(settleProblem(s, settling, 'north', 'b')).toBeNull()
  expect(settleMove(s, settling, 'north')).toBeNull()
})

test('never native land, unless it is Leon exploring', () => {
  const r = withColonies((x) => {
    x.factions.colonization = COLONIZATION
    x.provinces.find((p) => p.key === 'c')!.neighbors.push('g')
    x.provinces.find((p) => p.key === 'g')!.neighbors.push('c')
  })
  expect(settleMove(neighbours(r), r, 'south')).toBeNull()
})

test("a broken-away site does not count against Leon's native sites", () => {
  const r = leonRules(1)
  let s = cedeProvince(leon(r), r, 'b', null)
  s = { ...s, colonization: { b: { ...site('settling'), country: 'north' } } }
  expect(colonyMove(s, r, 'north')).toMatchObject({ type: 'explore' })
})

test('a think issues the settle', () => {
  const s = think(neighbours(), settling, 'south')
  expect(s.colonization.d?.country).toBe('south')
})
