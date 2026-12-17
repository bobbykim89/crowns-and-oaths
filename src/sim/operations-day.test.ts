import { expect, test } from 'vitest'
import { applyCommand, commandRefusal, type Command } from './commands'
import { fixed, mul, percent } from './fixed'
import { newGame, type GameState } from './game'
import { dockWarship } from './navy'
import { navyDay } from './navy-day'
import { operationOf } from './operations'
import { raidDay, raidYield } from './operations-day'
import { relationOf } from './diplomacy'
import { closeRaids, meterCauses } from './meters'
import { provinceOutput } from './province-output'
import { addPirateFleet } from './pirates'
import {
  addFleet,
  COUNCIL_METER,
  setStock,
  treaty,
  withBuildings,
  withFaction,
  withSeaLane,
  withTreaty,
  withWar,
} from './test-rules'
import type { GameRules } from './game'

// No pirates of their own: the tests place the ones they need. South's c farms (plains), for the raids.
const rules = withSeaLane((r) => {
  r.navy = { ...r.navy, pirates: { ...r.navy.pirates, spawnChance: 0 } }
  r.provinces.find((p) => p.key === 'c')!.terrain = 'plains'
})

/** North with fleet-1 (a caravel) docked at e and fleet-2 (a caravel) in north_sea. */
function start(): GameState {
  let s = setStock(newGame(rules, 1, 'north'), 'north', 'gold', fixed(1000))
  s = addFleet(s, rules, 'fleet-1', 'north', 'e', ['caravel'])
  return addFleet(s, rules, 'fleet-2', 'north', 'north_sea', ['caravel'])
}

function apply(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

function day(state: GameState): GameState {
  return { ...navyDay(state, rules), day: state.day + 1 }
}
function days(state: GameState, n: number): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = day(s)
  return s
}
/** Days until `fleet` is in `place`, at most `max`. */
function until(state: GameState, fleet: string, place: string, max = 60) {
  let s = state
  for (let n = 0; n <= max; n++) {
    if (s.navy.fleets[fleet]?.place === place) return { state: s, days: n }
    s = day(s)
  }
  throw new Error(`${fleet} never reached ${place}`)
}
/** The places `fleet` stood in over `n` days, each once in a row. */
function visits(state: GameState, fleet: string, n: number): string[] {
  const seen: string[] = []
  let s = state
  for (let i = 0; i < n; i++) {
    s = day(s)
    const place = s.navy.fleets[fleet]!.place
    if (seen[seen.length - 1] !== place) seen.push(place)
  }
  return seen
}
const fleet = (s: GameState, id: string) => s.navy.fleets[id]!

test('a fleet on a three-zone patrol stays 10 days in each and moves on', () => {
  let s = apply(start(), {
    type: 'startPatrol',
    fleet: 'fleet-2',
    zones: ['north_sea', 'north_deep', 'south_sea'],
  })
  s = days(s, 9)
  expect(fleet(s, 'fleet-2')).toMatchObject({ place: 'north_sea', path: [] })
  s = day(s)
  expect(fleet(s, 'fleet-2').path).toEqual(['north_deep'])
  s = until(s, 'fleet-2', 'north_deep').state
  for (let i = 0; i < 9; i++) {
    s = day(s)
    expect(fleet(s, 'fleet-2')).toMatchObject({ place: 'north_deep', path: [] })
  }
  s = day(s)
  expect(fleet(s, 'fleet-2').path).toEqual(['south_sea'])
  s = until(s, 'fleet-2', 'south_sea').state
  s = days(s, 10)
  expect(fleet(s, 'fleet-2').path).toEqual(['north_deep', 'north_sea'])
})

test('a fleet with one patrol zone stays put', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: ['north_sea'] })
  s = until(s, 'fleet-1', 'north_sea').state
  s = days(s, 30)
  expect(fleet(s, 'fleet-1')).toMatchObject({ place: 'north_sea', path: [] })
})

test('two fleets split three zones and dominance holds in all three', () => {
  let s = addFleet(start(), rules, 'fleet-3', 'north', 'north_sea', ['caravel'])
  s = apply(s, {
    type: 'startPatrol',
    fleet: 'fleet-2',
    zones: ['north_sea', 'north_deep', 'south_sea'],
  })
  s = apply(s, {
    type: 'joinOperation',
    fleet: 'fleet-3',
    operation: operationOf(s, 'fleet-2')!.id,
  })
  // By day 30 the first fleet has held north_sea and north_deep, and the second south_sea since day 14.
  s = days(s, 30)
  expect(fleet(s, 'fleet-3').place).toBe('south_sea')
  for (const zone of ['north_sea', 'north_deep', 'south_sea']) {
    expect([zone, (s.navy.dominance.north?.[zone] ?? 0) > 0]).toEqual([zone, true])
  }
})

/** `start()` with north's food route to south by sea open. */
function routed(): GameState {
  return apply(start(), { type: 'openRoute', partner: 'south', good: 'food', direction: 'sell' })
}

test("a convoy sails the route's zones out and back", () => {
  const s0 = routed()
  const s = apply(s0, { type: 'startConvoy', fleet: 'fleet-1', route: s0.trade.routes[0]!.id })
  expect(visits(s, 'fleet-1', 60).slice(0, 6)).toEqual([
    'e',
    'north_sea',
    'north_deep',
    'south_sea',
    'north_deep',
    'north_sea',
  ])
})

test('a convoy sails to pirates on its route and fights them', () => {
  let s = addPirateFleet(routed(), rules, 'south_sea', 2)
  s = apply(s, { type: 'startConvoy', fleet: 'fleet-2', route: s.trade.routes[0]!.id })
  s = days(s, 1)
  expect(fleet(s, 'fleet-2').path).toEqual(['north_deep', 'south_sea'])
  let fought = false
  for (let i = 0; i < 30 && !fought; i++) {
    s = day(s)
    fought = Object.values(s.navy.battles).some((b) => b.zone === 'south_sea')
  }
  expect(fought).toBe(true)
})

test('a convoy ends when its route stops going by sea', () => {
  let s = routed()
  s = apply(s, { type: 'startConvoy', fleet: 'fleet-2', route: s.trade.routes[0]!.id })
  s = days(s, 3)
  s = withBuildings(s, 'c', ['royal_palace'])
  s = day(s)
  expect(s.navy.operations).toEqual({})
  expect(fleet(s, 'fleet-2').path).toEqual([])
})

test('landing support holds its zone and needs no war', () => {
  let s = apply(start(), { type: 'startSupport', fleet: 'fleet-1', zone: 'south_sea' })
  s = until(s, 'fleet-1', 'south_sea').state
  s = days(s, 20)
  expect(fleet(s, 'fleet-1')).toMatchObject({ place: 'south_sea', path: [] })
  expect(operationOf(s, 'fleet-1')).toMatchObject({ kind: 'support', zones: ['south_sea'] })
})

test('landing support on a deep zone is refused', () => {
  expect(
    commandRefusal(start(), rules, 'north', {
      type: 'startSupport',
      fleet: 'fleet-1',
      zone: 'north_deep',
    })?.reason,
  ).toBe('ui.navy.refusal.noShore')
})

test('a raid fleet sails to its zone and holds it', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = apply(s, { type: 'startRaid', fleet: 'fleet-1', zone: 'south_sea' })
  s = until(s, 'fleet-1', 'south_sea').state
  s = days(s, 20)
  expect(fleet(s, 'fleet-1')).toMatchObject({ place: 'south_sea', path: [] })
})

test('fellow fleets in the same water sail to help a fleet in battle, then go back to work', () => {
  let s = addFleet(start(), rules, 'fleet-3', 'north', 'south_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-4', 'north', 'north_sea', Array(5).fill('caravel'))
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-4', zones: ['north_sea', 'south_sea'] })
  s = apply(s, {
    type: 'joinOperation',
    fleet: 'fleet-3',
    operation: operationOf(s, 'fleet-4')!.id,
  })
  s = addPirateFleet(s, rules, 'north_sea', 2)
  s = days(s, 2)
  expect(s.navy.duties['fleet-3']!.errand).toBe('help')
  expect(fleet(s, 'fleet-3').path.at(-1)).toBe('north_sea')
  for (let i = 0; i < 20 && Object.keys(s.navy.battles).length > 0; i++) s = day(s)
  expect(Object.values(s.navy.battles)).toEqual([])
  s = until(day(s), 'fleet-3', 'south_sea', 20).state
  expect(s.navy.duties['fleet-3']!.errand).toBe('work')
})

test('a fleet restocks in port before its supplies run out and goes back', () => {
  let s = addFleet(start(), rules, 'fleet-3', 'north', 'north_deep', ['caravel'], 'e', {
    daysAway: 58,
  })
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-3', zones: ['north_deep'] })
  s = day(s)
  expect(s.navy.duties['fleet-3']!.errand).toBe('restock')
  expect(fleet(s, 'fleet-3').path).toEqual(['north_sea', 'e'])
  s = until(s, 'fleet-3', 'e').state
  s = day(s)
  expect(fleet(s, 'fleet-3').daysAway).toBe(0)
  s = until(s, 'fleet-3', 'north_deep').state
  expect(s.navy.duties['fleet-3']!.errand).toBe('work')
})

test('a beaten fleet on an operation waits in port for full morale', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: ['north_sea'] })
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, 'fleet-1': { ...fleet(s, 'fleet-1'), morale: 0 } },
    },
  }
  s = days(s, 3)
  expect(fleet(s, 'fleet-1')).toMatchObject({ place: 'e', docked: true, path: [] })
  s = until(s, 'fleet-1', 'north_sea', 30).state
  expect(fleet(s, 'fleet-1').docked).toBe(false)
})

test('a new galley in port forms its own fleet rather than joining a fleet on a deep patrol', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: ['north_deep'] })
  s = dockWarship(s, rules, 'north', 'e', 'galley')
  expect(fleet(s, 'fleet-1').ships.map((x) => x.type)).toEqual(['caravel'])
  expect(until(s, 'fleet-1', 'north_deep', 30).days).toBeLessThan(30)
})

/** fleet-4 (5 caravels) patrolling south_sea with pirates there, fleet-1 docked at e on the same patrol. */
function fellowFighting(): GameState {
  let s = addFleet(start(), rules, 'fleet-4', 'north', 'south_sea', Array(5).fill('caravel'))
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-4', zones: ['south_sea'] })
  s = apply(s, {
    type: 'joinOperation',
    fleet: 'fleet-1',
    operation: operationOf(s, 'fleet-4')!.id,
  })
  return addPirateFleet(s, rules, 'south_sea', 2)
}

test('a fleet waiting in port for full morale does not sail out to help', () => {
  let s = fellowFighting()
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, 'fleet-1': { ...fleet(s, 'fleet-1'), morale: 0 } },
    },
  }
  s = days(s, 2)
  expect(Object.values(s.navy.battles).some((b) => b.zone === 'south_sea')).toBe(true)
  expect(fleet(s, 'fleet-1')).toMatchObject({ place: 'e', docked: true, path: [] })
  expect(s.navy.duties['fleet-1']!.errand).not.toBe('help')
})

test('a fleet sailing home to restock does not turn back to help', () => {
  let s = addFleet(start(), rules, 'fleet-4', 'north', 'south_sea', Array(5).fill('caravel'))
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-4', zones: ['south_sea', 'north_deep'] })
  s = addFleet(s, rules, 'fleet-3', 'north', 'north_deep', ['caravel'], 'e', { daysAway: 58 })
  s = apply(s, {
    type: 'joinOperation',
    fleet: 'fleet-3',
    operation: operationOf(s, 'fleet-4')!.id,
  })
  s = addPirateFleet(s, rules, 'south_sea', 2)
  s = days(s, 2)
  expect(Object.values(s.navy.battles).some((b) => b.zone === 'south_sea')).toBe(true)
  expect(s.navy.duties['fleet-3']!.errand).toBe('restock')
  expect(fleet(s, 'fleet-3').path.at(-1)).toBe('e')
})

test("a convoy can't start or be joined on a route that isn't running", () => {
  let s = routed()
  const route = s.trade.routes[0]!.id
  s = apply(s, { type: 'startConvoy', fleet: 'fleet-2', route })
  const operation = operationOf(s, 'fleet-2')!.id
  s = apply(s, { type: 'routeAction', route, action: 'stop' })
  const reason = (c: Command) => commandRefusal(s, rules, 'north', c)?.reason
  expect(reason({ type: 'startConvoy', fleet: 'fleet-1', route })).toBe(
    'ui.navy.refusal.routeInactive',
  )
  expect(reason({ type: 'joinOperation', fleet: 'fleet-1', operation })).toBe(
    'ui.navy.refusal.routeInactive',
  )
})

/** `id` beaten and retreating to port e along `path`. */
function retreatingTo(s: GameState, id: string, path: string[]): GameState {
  const beaten = { ...fleet(s, id), retreating: true, morale: 0, path, progress: 0 }
  return { ...s, navy: { ...s.navy, fleets: { ...s.navy.fleets, [id]: beaten } } }
}

test('ending an operation by hand leaves a retreating fleet its way to port', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-2', zones: ['north_sea'] })
  s = retreatingTo(s, 'fleet-2', ['e'])
  s = apply(s, { type: 'endOperation', operation: operationOf(s, 'fleet-2')!.id })
  expect(fleet(s, 'fleet-2')).toMatchObject({ retreating: true, path: ['e'] })
  s = until(s, 'fleet-2', 'e', 30).state
  expect(fleet(s, 'fleet-2')).toMatchObject({ docked: true, retreating: false })
})

test('an operation that ends on its own leaves a retreating fleet its way to port', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = apply(s, { type: 'startRaid', fleet: 'fleet-2', zone: 'south_sea' })
  s = retreatingTo(s, 'fleet-2', ['e'])
  s = day({ ...s, war: { ...s.war, wars: [] } })
  expect(s.navy.operations).toEqual({})
  s = until(s, 'fleet-2', 'e', 30).state
  expect(fleet(s, 'fleet-2')).toMatchObject({ docked: true, retreating: false })
})

// Raids.

/** North at war with south, fleet-1 raiding south_sea and standing there; `extra` fleets join the raid. */
function raiding(extra: string[] = []): GameState {
  let s = withWar(start(), ['north'], ['south'])
  s = setStock(setStock(s, 'south', 'gold', fixed(500)), 'south', 'food', fixed(500))
  s = addFleet(s, rules, 'fleet-5', 'north', 'south_sea', ['caravel'])
  s = apply(s, { type: 'startRaid', fleet: 'fleet-5', zone: 'south_sea' })
  for (const id of extra) {
    s = addFleet(s, rules, id, 'north', 'south_sea', ['caravel'])
    s = apply(s, { type: 'joinOperation', fleet: id, operation: operationOf(s, 'fleet-5')!.id })
  }
  return s
}
const raids = (s: GameState, country: string) => ({
  gold: s.countries[country]!.month.gold.raids,
  food: s.countries[country]!.month.food.raids,
})

test("a raid takes 20% of the day's tax and farming of enemy shores on its zone, on both ledgers", () => {
  const s = raiding()
  const out = provinceOutput(s, rules, 'c')
  const gold = mul(out.tax + out.corruption, percent(20))
  const food = mul(out.farming, percent(20))
  expect(gold).toBeGreaterThan(0)
  expect(food).toBeGreaterThan(0)
  const after = raidDay(s, rules)
  expect(raids(after, 'north')).toEqual({ gold, food })
  expect(raids(after, 'south')).toEqual({ gold: -gold, food: -food })
  // The raider received it; the victim's loss takes nothing from what it received.
  expect(after.countries.north!.month.goldIn - s.countries.north!.month.goldIn).toBe(gold)
  expect(after.countries.south!.month.goldIn).toBe(s.countries.south!.month.goldIn)
  expect(after.countries.north!.stock.gold).toBe(s.countries.north!.stock.gold + gold)
  expect(after.countries.south!.stock.food).toBe(s.countries.south!.stock.food - food)
})

test('raidYield is what raidDay takes in a day: gold, and food at its trade value', () => {
  const s = raiding()
  const taken = raids(raidDay(s, rules), 'north')
  expect(raidYield(s, rules, 'north', 'south_sea')).toBe(
    taken.gold + mul(taken.food, rules.trade.values.food),
  )
  expect(raidYield(s, rules, 'north', 'north_sea')).toBe(0)
})

test('two fleets raiding one zone take it once', () => {
  expect(raids(raidDay(raiding(['fleet-6']), rules), 'north')).toEqual(
    raids(raidDay(raiding(), rules), 'north'),
  )
})

test('two raids given separately on one zone take it once', () => {
  let s = raiding()
  s = addFleet(s, rules, 'fleet-6', 'north', 'south_sea', ['caravel'])
  s = apply(s, { type: 'startRaid', fleet: 'fleet-6', zone: 'south_sea' })
  expect(Object.keys(s.navy.operations)).toHaveLength(2)
  expect(raids(raidDay(s, rules), 'north')).toEqual(raids(raidDay(raiding(), rules), 'north'))
})

test('a fleet still sailing to the zone takes nothing', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = apply(s, { type: 'startRaid', fleet: 'fleet-1', zone: 'south_sea' })
  expect(raids(raidDay(s, rules), 'north')).toEqual({ gold: 0, food: 0 })
})

test('an occupied enemy province gives nothing', () => {
  const s = raiding()
  const occupied = {
    ...s,
    provinces: { ...s.provinces, c: { ...s.provinces.c!, occupier: 'north' } },
  }
  expect(raids(raidDay(occupied, rules), 'north')).toEqual({ gold: 0, food: 0 })
})

test('a raid never takes more than the enemy holds', () => {
  let s = raiding()
  s = setStock(setStock(s, 'south', 'gold', 0), 'south', 'food', fixed(0.001))
  const after = raidDay(s, rules)
  expect(raids(after, 'north')).toEqual({ gold: 0, food: fixed(0.001) })
  expect(after.countries.south!.stock.food).toBe(0)
})

test("a raid on two of one country's provinces never takes more than it holds in all", () => {
  // South holds d too, on the same shore of south_sea as c.
  const both = withSeaLane((r) => {
    r.navy = { ...r.navy, pirates: { ...r.navy.pirates, spawnChance: 0 } }
    r.provinces.find((p) => p.key === 'c')!.terrain = 'plains'
    r.provinces.find((p) => p.key === 'd')!.seaZones = ['south_sea']
    r.seas.find((z) => z.key === 'south_sea')!.touches.push('d')
    r.start.owners.d = 'south'
  })
  let s = setStock(newGame(both, 1, 'north'), 'north', 'gold', fixed(1000))
  s = withWar(s, ['north'], ['south'])
  s = setStock(setStock(s, 'south', 'gold', fixed(0.001)), 'south', 'food', fixed(0.001))
  s = addFleet(s, both, 'fleet-5', 'north', 'south_sea', ['caravel'])
  const started = applyCommand(s, both, 'north', {
    type: 'startRaid',
    fleet: 'fleet-5',
    zone: 'south_sea',
  })
  if (!started.ok) throw new Error(started.refusal.reason)
  const after = raidDay(started.state, both)
  expect(after.countries.south!.stock.gold).toBe(0)
  expect(after.countries.south!.stock.food).toBe(0)
  expect(raids(after, 'north')).toEqual({ gold: fixed(0.001), food: fixed(0.001) })
})

test('a peace ends the raid', () => {
  const s = raiding()
  const peace = day({ ...s, war: { ...s.war, wars: [] } })
  expect(peace.navy.operations).toEqual({})
})

/** North and south as in `rules`, and east holding d, a shore of south_sea beside south's c. */
const twoShores = withSeaLane((r) => {
  r.navy = { ...r.navy, pirates: { ...r.navy.pirates, spawnChance: 0 } }
  r.provinces.find((p) => p.key === 'c')!.terrain = 'plains'
  r.countries.push('east')
  r.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
  r.start.dynasties.east = {
    house: null,
    ruler: { given: 'gus', sex: 'male', age: 45, regnal: 1, trait: 'pious' },
    spouse: { given: 'fay', age: 40 },
    children: [],
  }
  r.provinces.find((p) => p.key === 'd')!.seaZones = ['south_sea']
  r.seas.find((z) => z.key === 'south_sea')!.touches.push('d')
  r.start.owners.d = 'east'
  r.start.capitals.east = 'd'
})

test('a raid is logged once per victim, on the day it first takes from them', () => {
  let s = setStock(newGame(twoShores, 1, 'north'), 'north', 'gold', fixed(1000))
  for (const c of ['south', 'east'])
    s = setStock(setStock(s, c, 'gold', fixed(500)), c, 'food', fixed(500))
  s = withWar(s, ['north'], ['south'])
  s = addFleet(s, twoShores, 'fleet-5', 'north', 'south_sea', ['caravel'])
  const started = applyCommand(s, twoShores, 'north', {
    type: 'startRaid',
    fleet: 'fleet-5',
    zone: 'south_sea',
  })
  if (!started.ok) throw new Error(started.refusal.reason)
  s = started.state
  const raidsLogged = (x: GameState) => x.log.filter((e) => e.kind === 'raid')
  const one = raidDay(s, twoShores)
  expect(raidsLogged(one)).toEqual([
    { day: s.day, kind: 'raid', raider: 'north', victim: 'south', zone: 'south_sea' },
  ])
  const two = raidDay({ ...one, day: one.day + 1 }, twoShores)
  expect(raidsLogged(two)).toHaveLength(1)
  // At war with east too, the raid takes from east's d as well: a second line.
  const three = raidDay(withWar({ ...two, day: two.day + 1 }, ['north'], ['east']), twoShores)
  expect(raidsLogged(three)).toEqual([
    { day: s.day, kind: 'raid', raider: 'north', victim: 'south', zone: 'south_sea' },
    { day: s.day + 2, kind: 'raid', raider: 'north', victim: 'east', zone: 'south_sea' },
  ])
  expect(operationOf(three, 'fleet-5')!.victims).toEqual(['south', 'east'])
})

test("a raid on the player's shore is a notice; the player's own raid is logged without one", () => {
  const own = raidDay(raiding(), rules)
  expect(own.log.at(-1)).toMatchObject({ kind: 'raid', raider: 'north', victim: 'south' })
  expect(own.countries.north!.pending.some((p) => p.kind === 'notice')).toBe(false)

  let s = setStock(newGame(rules, 1, 'north'), 'north', 'gold', fixed(500))
  s = withWar(s, ['north'], ['south'])
  s = addFleet(s, rules, 'fleet-6', 'south', 'north_sea', ['caravel'])
  const result = applyCommand(s, rules, 'south', {
    type: 'startRaid',
    fleet: 'fleet-6',
    zone: 'north_sea',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  const hit = raidDay(result.state, rules)
  expect(hit.countries.north!.pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'world',
    entry: { kind: 'raid', raider: 'south', victim: 'north', zone: 'north_sea' },
  })
})

// Raids at peace: a faction that raids at peace (Mercia's) raids any country it has no treaty with but an embassy.

const merciaRules: GameRules = (() => {
  const r = withFaction(rules, 'north', 'mercia', [COUNCIL_METER])
  return { ...r, factions: { ...r.factions, raidsAtPeace: ['mercia'] } }
})()

/** North of Mercia's faction, fleet-5 raiding south_sea at peace and standing there. */
function raidingAtPeace(extra: (s: GameState) => GameState = (s) => s): GameState {
  let s = setStock(newGame(merciaRules, 1, 'north'), 'north', 'gold', fixed(1000))
  s = setStock(setStock(s, 'south', 'gold', fixed(500)), 'south', 'food', fixed(500))
  s = extra(addFleet(s, merciaRules, 'fleet-5', 'north', 'south_sea', ['caravel']))
  const result = applyCommand(s, merciaRules, 'north', {
    type: 'startRaid',
    fleet: 'fleet-5',
    zone: 'south_sea',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

test('Mercia raids at peace a country it has no treaty with', () => {
  const s = raidingAtPeace()
  const after = raidDay(s, merciaRules)
  expect(raids(after, 'north').gold).toBeGreaterThan(0)
  expect(raids(after, 'south').gold).toBeLessThan(0)
  expect(after.navy.raided[operationOf(after, 'fleet-5')!.id]).toEqual({
    country: 'north',
    took: ['south'],
  })
})

test("Mercia won't raid a country it has a defensive pact with; an embassy doesn't stop it", () => {
  const pact = (s: GameState) => withTreaty(s, treaty('defensivePact', 'north', 'south', s.day))
  const embassy = (s: GameState) => withTreaty(s, treaty('embassy', 'north', 'south', s.day))
  expect(() => raidingAtPeace(pact)).toThrow('ui.navy.refusal.noEnemyShore')
  expect(raids(raidDay(raidingAtPeace(embassy), merciaRules), 'north').gold).toBeGreaterThan(0)
})

test('others still raid only at war', () => {
  let s = addFleet(start(), rules, 'fleet-5', 'north', 'south_sea', ['caravel'])
  expect(
    commandRefusal(s, rules, 'north', { type: 'startRaid', fleet: 'fleet-5', zone: 'south_sea' }),
  ).toEqual({ reason: 'ui.navy.refusal.notAtWar', params: {} })
  s = withWar(s, ['north'], ['south'])
  expect(
    commandRefusal(s, rules, 'north', { type: 'startRaid', fleet: 'fleet-5', zone: 'south_sea' }),
  ).toBe(null)
})

test('a raid stops taking from a country the day a treaty is signed, and ends with no raidable shore left', () => {
  const s = raidingAtPeace()
  const signed = withTreaty(s, treaty('nonAggression', 'north', 'south', s.day))
  expect(raids(raidDay(signed, merciaRules), 'north')).toEqual({ gold: 0, food: 0 })
  const next = { ...navyDay(signed, merciaRules), day: signed.day + 1 }
  expect(next.navy.operations).toEqual({})
})

test('a peace raid ended before the 1st still costs its relation and still counts for the Council', () => {
  const council = { ...COUNCIL_METER, inputs: [{ kind: 'raids' as const, amount: fixed(1) }] }
  const base = withFaction(rules, 'north', 'mercia', [council])
  const r: GameRules = {
    ...base,
    factions: { ...base.factions, raidsAtPeace: ['mercia'], peaceRaidRelation: fixed(-2) },
  }
  const s = raidDay(raidingAtPeace(), r)
  const id = operationOf(s, 'fleet-5')!.id
  const ended = applyCommand(s, r, 'north', { type: 'endOperation', operation: id })
  if (!ended.ok) throw new Error(ended.refusal.reason)
  expect(ended.state.navy.operations).toEqual({})
  expect(meterCauses(ended.state, r, 'north', 'councilPower')).toContainEqual({
    cause: 'raids',
    amount: fixed(1),
  })
  const closed = closeRaids(ended.state, r)
  expect(relationOf(closed, 'north', 'south')).toBe(relationOf(s, 'north', 'south') - fixed(2))
  // Settled once: the 1st clears the month's record.
  expect(closeRaids(closed, r)).toEqual(closed)
})

test("gold a raid takes counts as plundered by raiders in its victim's record", () => {
  const after = raidDay(raiding(), rules)
  const taken = -raids(after, 'south').gold
  expect(taken).toBeGreaterThan(0)
  expect(after.records.south!.plunderedByRaiders).toBe(taken)
  expect(after.records.north!.plunderedByRaiders).toBe(0)
})
