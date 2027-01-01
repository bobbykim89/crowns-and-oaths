import { expect, test } from 'vitest'
import { fleetMoves, fleetReady, patrolZones, raidZone } from './ai-fleets'
import { applyCommand, type Command } from './commands'
import { emptyLedger } from './economy-state'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import type { Fleet } from './navy'
import { operationOf } from './operations'
import type { ShipType } from './navy-rules'
import { pairKey } from './diplomacy-rules'
import {
  addFleet,
  onNextFirst,
  setStock,
  treaty,
  withFaction,
  withRelation,
  withSeaLane,
  withTreaty,
  withWar,
  middlemanWorld,
  twoSeaMiddlemanRules,
  withMiddleman,
} from './test-rules'

// North (the player) holds e on north_sea; south (an AI) holds c on south_sea; north_deep lies between.
const rules = withSeaLane()

/** South earning 100 a month, rich, with a food route to north by sea (zones north_sea, north_deep, south_sea). */
function traded(r: GameRules = rules): GameState {
  let s = newGame(r, 1, 'north', { ai: true })
  s = setStock(setStock(s, 'south', 'gold', fixed(1000)), 'south', 'food', fixed(100_000))
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, tax: fixed(100) } }
  s = { ...s, countries: { ...s.countries, south: { ...s.countries.south!, lastMonth } } }
  return apply(s, { type: 'openRoute', partner: 'north', good: 'food', direction: 'sell' }, r)
}

/** `traded()` without its route. */
const bare = (r: GameRules = rules): GameState => {
  const s = traded(r)
  return { ...s, trade: { ...s.trade, routes: [] } }
}

function apply(s: GameState, command: Command, r: GameRules = rules): GameState {
  const result = applyCommand(s, r, 'south', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

/** South's fleet `id` of `ships`, docked at c. */
const docked = (s: GameState, id: string, ships: ShipType[], r: GameRules = rules) =>
  addFleet(s, r, id, 'south', 'c', ships, 'c')

const routeOf = (s: GameState) => s.trade.routes.find((r) => r.owner === 'south')!.id
const ZONES = ['north_sea', 'north_deep', 'south_sea']

const edit = (s: GameState, id: string, change: Partial<Fleet>): GameState => ({
  ...s,
  navy: { ...s.navy, fleets: { ...s.navy.fleets, [id]: { ...s.navy.fleets[id]!, ...change } } },
})

test('a damaged, low, retreating or busy fleet takes no job', () => {
  let s = docked(traded(), 'fleet-1', ['caravel', 'caravel'])
  const fleet = s.navy.fleets['fleet-1']!
  expect(fleetReady(s, rules, fleet)).toBe(true)
  const hurt = edit(s, 'fleet-1', { ships: fleet.ships.map((x) => ({ ...x, hull: x.hull / 3 })) })
  expect(fleetReady(hurt, rules, hurt.navy.fleets['fleet-1']!)).toBe(false)
  const low = edit(s, 'fleet-1', { morale: fleet.morale / 3 })
  expect(fleetReady(low, rules, low.navy.fleets['fleet-1']!)).toBe(false)
  const fled = edit(s, 'fleet-1', { retreating: true })
  expect(fleetReady(fled, rules, fled.navy.fleets['fleet-1']!)).toBe(false)
  expect(fleetMoves(hurt, rules, 'south')).toEqual([])
  s = apply(s, { type: 'startConvoy', fleet: 'fleet-1', route: routeOf(s) })
  expect(fleetReady(s, rules, s.navy.fleets['fleet-1']!)).toBe(false)
  expect(fleetMoves(s, rules, 'south')).toEqual([])
})

test("in peace a ready fleet convoys its country's most valuable sea route", () => {
  const s = docked(traded(), 'fleet-1', ['caravel'])
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'startConvoy', fleet: 'fleet-1', route: routeOf(s) },
  ])
})

test('a second ready fleet patrols the zones of its sea routes', () => {
  const s = docked(docked(traded(), 'fleet-1', ['caravel']), 'fleet-2', ['caravel'])
  expect(patrolZones(s, rules, 'south')).toEqual(ZONES)
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'startConvoy', fleet: 'fleet-1', route: routeOf(s) },
    { type: 'startPatrol', fleet: 'fleet-2', zones: ZONES },
  ])
})

test("Leon's patrol adds the colonial lanes", () => {
  const lanes = withSeaLane((r) => {
    r.start.colonialLanes = ['north_sea']
    r.ai = {
      ...r.ai,
      profiles: r.ai.profiles.map((p) =>
        p.id === 'southern' ? { ...p, guardsColonialLanes: true } : p,
      ),
    }
  })
  expect(patrolZones(bare(lanes), lanes, 'south')).toEqual(['north_sea'])
  expect(patrolZones(bare(), rules, 'south')).toEqual([])
  const s = docked(bare(lanes), 'fleet-1', ['caravel'], lanes)
  expect(fleetMoves(s, lanes, 'south')).toEqual([
    { type: 'startPatrol', fleet: 'fleet-1', zones: ['north_sea'] },
  ])
})

test("a lane guard's galleys stay behind while its deep-water ships patrol the deep lanes", () => {
  const lanes = withSeaLane((r) => {
    r.start.colonialLanes = ['north_deep']
    r.ai = {
      ...r.ai,
      profiles: r.ai.profiles.map((p) =>
        p.id === 'southern' ? { ...p, guardsColonialLanes: true } : p,
      ),
    }
  })
  const mixed = docked(bare(lanes), 'fleet-1', ['caravel', 'galley', 'carrack'], lanes)
  // The galley keeps the whole fleet off the deep sea, so its deep-water ships split off.
  expect(fleetMoves(mixed, lanes, 'south')).toEqual([
    { type: 'splitFleet', fleet: 'fleet-1', deepWater: true },
  ])
  const split = apply(mixed, { type: 'splitFleet', fleet: 'fleet-1', deepWater: true }, lanes)
  const deep = Object.values(split.navy.fleets).find((f) => f.id !== 'fleet-1')!
  expect(fleetMoves(split, lanes, 'south')).toEqual([
    { type: 'startPatrol', fleet: deep.id, zones: ['north_deep'] },
  ])
  // Galleys alone have nothing to split off.
  const galleys = docked(bare(lanes), 'fleet-1', ['galley', 'galley'], lanes)
  expect(fleetMoves(galleys, lanes, 'south')).toEqual([])
})

test('at war a ready fleet raids the enemy shore that yields most', () => {
  const s = docked(withWar(bare(), ['south'], ['north']), 'fleet-1', ['caravel'])
  expect(raidZone(s, rules, 'south')).toBe('north_sea')
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'startRaid', fleet: 'fleet-1', zone: 'north_sea' },
  ])
  // In peace there is nothing to raid.
  expect(raidZone(docked(bare(), 'fleet-1', ['caravel']), rules, 'south')).toBeNull()
})

test('it skips a zone held by a stronger hostile fleet', () => {
  let s = docked(withWar(bare(), ['south'], ['north']), 'fleet-1', ['caravel'])
  s = addFleet(s, rules, 'fleet-8', 'north', 'north_sea', ['carrack', 'carrack'])
  expect(raidZone(s, rules, 'south')).toBeNull()
  expect(fleetMoves(s, rules, 'south')).toEqual([])
})

test('an idle fleet of six ships splits when a job has no fleet', () => {
  const six = docked(traded(), 'fleet-1', Array<ShipType>(6).fill('caravel'))
  expect(fleetMoves(six, rules, 'south')).toEqual([{ type: 'splitFleet', fleet: 'fleet-1' }])
})

test('a fleet of five does not split', () => {
  const s = docked(traded(), 'fleet-1', Array<ShipType>(5).fill('caravel'))
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'startConvoy', fleet: 'fleet-1', route: routeOf(s) },
  ])
})

test('a patrol whose zones no longer match its routes ends', () => {
  let s = docked(traded(), 'fleet-1', ['caravel'])
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-1', zones: ['south_sea'] })
  const op = operationOf(s, 'fleet-1')!.id
  expect(fleetMoves(s, rules, 'south')).toEqual([{ type: 'endOperation', operation: op }])
})

test('a fleet whose orders are refused takes no job, and the next fleet takes it', () => {
  // Every way out of c crosses the deep zone, where galleys can't sail.
  const s = docked(docked(traded(), 'fleet-1', ['galley']), 'fleet-2', ['caravel'])
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'startConvoy', fleet: 'fleet-2', route: routeOf(s) },
  ])
})

test('with no job left, extra ready fleets join the patrol, else stay', () => {
  let s = docked(docked(traded(), 'fleet-1', ['caravel']), 'fleet-2', ['caravel'])
  s = apply(s, { type: 'startConvoy', fleet: 'fleet-1', route: routeOf(s) })
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-2', zones: ZONES })
  s = docked(s, 'fleet-3', ['caravel'])
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'joinOperation', fleet: 'fleet-3', operation: operationOf(s, 'fleet-2')!.id },
  ])
  // With no job anywhere (no sea route, no war), a ready fleet stays.
  expect(fleetMoves(docked(bare(), 'fleet-1', ['caravel']), rules, 'south')).toEqual([])
})

// Mercia's raiding season: south, of a faction that raids at peace, raids in month 1 (the start's month). East
// holds f, a shore on south_sea: north's shore lies off north_sea, east's off south_sea.
const season = withFaction(
  withSeaLane((r) => {
    r.countries.push('east')
    r.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
    r.start.dynasties.east = {
      house: null,
      ruler: { given: 'gus', sex: 'male', age: 45, regnal: 1, trait: 'pious' },
      spouse: { given: 'fay', age: 40 },
      children: [],
    }
    r.start.relations.value[pairKey('south', 'east')] = fixed(50)
    r.start.relations.attitude[pairKey('south', 'east')] = 'neutral'
    r.provinces.push({
      key: 'f',
      terrain: 'plains',
      features: ['shore'],
      region: 'east',
      neighbors: [],
      waters: ['north_sea'],
      seaZones: ['south_sea'],
      luxury: null,
    })
    r.seas.find((z) => z.key === 'south_sea')!.touches.push('f')
    r.start.owners.f = 'east'
    r.start.capitals.east = 'f'
    r.start.population.f = 10_000
    r.factions.raidsAtPeace = ['mercia']
    r.ai.profiles.find((p) => p.id === 'southern')!.habits = { raids: { months: [1] } }
  }),
  'south',
  'mercia',
  [],
)

/** In the season, at peace: south (likes north at `north`, east at `east`) with fleet-1 docked at c. */
function inSeason(north: number, east: number): GameState {
  let s = docked(bare(season), 'fleet-1', ['caravel'], season)
  s = setStock(setStock(s, 'east', 'gold', fixed(500)), 'east', 'food', fixed(500))
  s = setStock(setStock(s, 'north', 'gold', fixed(500)), 'north', 'food', fixed(500))
  return withRelation(withRelation(s, 'south', 'north', north), 'south', 'east', east)
}

test('in its raiding months Mercia sends a fleet to raid the neighbour it likes least', () => {
  const s = inSeason(10, 60)
  expect(raidZone(s, season, 'south')).toBe('north_sea')
  expect(fleetMoves(s, season, 'south')).toEqual([
    { type: 'startRaid', fleet: 'fleet-1', zone: 'north_sea' },
  ])
  expect(raidZone(inSeason(60, 10), season, 'south')).toBe('south_sea')
  // On a tie, the first in the country list (north).
  expect(raidZone(inSeason(30, 30), season, 'south')).toBe('north_sea')
  // A profile with no raiding habit raids no one at peace.
  const habitless: GameRules = {
    ...season,
    ai: {
      ...season.ai,
      profiles: season.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, habits: {} } : p)),
    },
  }
  expect(raidZone(inSeason(10, 60), habitless, 'south')).toBeNull()
})

test('out of season the peace raid ends and no new one starts', () => {
  let s = inSeason(10, 60)
  s = apply(s, { type: 'startRaid', fleet: 'fleet-1', zone: 'north_sea' }, season)
  const op = operationOf(s, 'fleet-1')!.id
  // In season the raid runs on.
  expect(fleetMoves(s, season, 'south')).toEqual([])
  const later = docked(onNextFirst(s, season), 'fleet-2', ['caravel'], season)
  expect(raidZone(later, season, 'south')).toBeNull()
  expect(fleetMoves(later, season, 'south')).toEqual([{ type: 'endOperation', operation: op }])
  // At war the raid runs on out of season.
  const war = withWar(later, ['south'], ['north'])
  expect(fleetMoves(war, season, 'south')).not.toContainEqual({
    type: 'endOperation',
    operation: op,
  })
})

test('Mercia never raids a country it holds a treaty with beyond an embassy', () => {
  const s = inSeason(10, 60)
  const embassy = withTreaty(s, treaty('embassy', 'south', 'north', s.day))
  expect(raidZone(embassy, season, 'south')).toBe('north_sea')
  const pact = withTreaty(s, treaty('nonAggression', 'south', 'north', s.day))
  expect(raidZone(pact, season, 'south')).toBe('south_sea')
  const both = withTreaty(pact, treaty('nonAggression', 'south', 'east', s.day))
  expect(raidZone(both, season, 'south')).toBeNull()
  expect(fleetMoves(both, season, 'south')).toEqual([])
})

test('in its raiding months Mercia calls a fleet off its patrol, else its convoy, to raid', () => {
  // A sea route to guard, and every fleet guarding it as the season opens.
  const guarding = (kinds: ('startPatrol' | 'startConvoy')[]) => {
    let s = inSeason(40, 60)
    s = apply(s, { type: 'openRoute', partner: 'north', good: 'food', direction: 'sell' }, season)
    if (kinds.length > 1) s = docked(s, 'fleet-2', ['caravel'], season)
    kinds.forEach((type, i) => {
      const fleet = `fleet-${i + 1}`
      const command =
        type === 'startPatrol' ? { type, fleet, zones: ZONES } : { type, fleet, route: routeOf(s) }
      s = apply(s, command, season)
    })
    return s
  }
  const endOf = (s: GameState, fleet: string) =>
    ({ type: 'endOperation', operation: operationOf(s, fleet)!.id }) as const
  const both = guarding(['startConvoy', 'startPatrol'])
  expect(fleetMoves(both, season, 'south')).toEqual([
    endOf(both, 'fleet-2'),
    { type: 'startRaid', fleet: 'fleet-2', zone: 'north_sea' },
  ])
  const convoy = guarding(['startConvoy'])
  const raid = { type: 'startRaid', fleet: 'fleet-1', zone: 'north_sea' }
  expect(fleetMoves(convoy, season, 'south')).toEqual([endOf(convoy, 'fleet-1'), raid])
  // A fleet too damaged to raid stays, and so does every fleet once the season is over.
  const { ships } = convoy.navy.fleets['fleet-1']!
  const hurt = edit(convoy, 'fleet-1', { ships: ships.map((x) => ({ ...x, hull: x.hull / 3 })) })
  expect(fleetMoves(hurt, season, 'south')).toEqual([])
  expect(fleetMoves(onNextFirst(convoy, season), season, 'south')).toEqual([])
  // With a raid under way, or a fleet free for it, no other is called off.
  const raiding = fleetMoves(both, season, 'south').reduce((s, c) => apply(s, c, season), both)
  expect(fleetMoves(raiding, season, 'south')).toEqual([])
  const free = docked(both, 'fleet-3', ['caravel'], season)
  expect(fleetMoves(free, season, 'south')).toEqual([{ ...raid, fleet: 'fleet-3' }])
})

test('a country with no raiding season calls no fleet off its guard for a raid in war', () => {
  const s = docked(withWar(bare(), ['south'], ['north']), 'fleet-1', ['caravel'])
  const patrolling = apply(s, { type: 'startPatrol', fleet: 'fleet-1', zones: ZONES })
  expect(fleetMoves(patrolling, rules, 'south')).not.toContainEqual(
    expect.objectContaining({ type: 'startRaid' }),
  )
})

// The final review's fixes.

test('a raid ends once a hostile fleet stronger than its fleets holds its zone', () => {
  let s = docked(withWar(bare(), ['south'], ['north']), 'fleet-1', ['caravel'])
  s = apply(s, { type: 'startRaid', fleet: 'fleet-1', zone: 'north_sea' })
  const op = operationOf(s, 'fleet-1')!.id
  expect(fleetMoves(s, rules, 'south')).toEqual([])
  s = addFleet(s, rules, 'fleet-8', 'north', 'north_sea', ['carrack', 'carrack'])
  expect(fleetMoves(s, rules, 'south')).toEqual([{ type: 'endOperation', operation: op }])
})

test('an unready fleet idle at sea sails for the nearest port it may dock at', () => {
  let s = addFleet(bare(), rules, 'fleet-1', 'south', 'north_deep', ['caravel'], 'c')
  const fleet = s.navy.fleets['fleet-1']!
  s = edit(s, 'fleet-1', { ships: fleet.ships.map((x) => ({ ...x, hull: x.hull / 3 })) })
  expect(fleetMoves(s, rules, 'south')).toEqual([{ type: 'moveFleet', fleet: 'fleet-1', to: 'c' }])
  // On its way there already: nothing more.
  expect(fleetMoves(edit(s, 'fleet-1', { path: ['south_sea', 'c'] }), rules, 'south')).toEqual([])
  // A ready fleet idle at sea stays out.
  expect(
    fleetMoves(
      addFleet(bare(), rules, 'fleet-1', 'south', 'north_deep', ['caravel'], 'c'),
      rules,
      'south',
    ),
  ).toEqual([])
})

test('ready fleets with no job, docked in one port, merge', () => {
  const s = docked(docked(bare(), 'fleet-1', ['caravel']), 'fleet-2', ['caravel'])
  expect(fleetMoves(s, rules, 'south')).toEqual([{ type: 'mergeFleets', fleet: 'fleet-1' }])
  // Not while a fleet in that port is on a job: the merge would take it off.
  let busy = docked(traded(), 'fleet-1', ['caravel'])
  busy = apply(busy, { type: 'startConvoy', fleet: 'fleet-1', route: routeOf(busy) })
  busy = edit(busy, 'fleet-1', { path: [] })
  busy = docked(docked(busy, 'fleet-2', ['galley']), 'fleet-3', ['galley'])
  expect(fleetMoves(busy, rules, 'south').filter((m) => m.type === 'mergeFleets')).toEqual([])
})

test('a fleet that could take no more than one of the jobs does not split', () => {
  // A galley among six ships: every job here crosses the deep zone, so it can take none.
  const s = docked(traded(), 'fleet-1', [...Array<ShipType>(5).fill('caravel'), 'galley'])
  expect(fleetMoves(s, rules, 'south')).toEqual([])
})

test('the raid goes to a fleet at least as strong as the hostile fleet holding its zone', () => {
  let s = docked(withWar(bare(), ['south'], ['north']), 'fleet-1', ['caravel'])
  s = docked(s, 'fleet-2', ['carrack', 'carrack'])
  s = addFleet(s, rules, 'fleet-8', 'north', 'north_sea', ['caravel', 'caravel'])
  expect(raidZone(s, rules, 'south')).toBe('north_sea')
  expect(fleetMoves(s, rules, 'south')).toEqual([
    { type: 'startRaid', fleet: 'fleet-2', zone: 'north_sea' },
  ])
})

test("an AI patrols and convoys a middleman route's zones", () => {
  const r = twoSeaMiddlemanRules()
  const s = withMiddleman(middlemanWorld(r, 'south'), ['north', 'south', 'east'])
  expect(patrolZones(s, r, 'north')).toEqual(['north_sea', 'north_deep', 'south_sea'])
  const ready = addFleet(s, r, 'fleet-1', 'north', 'e', ['caravel', 'caravel'], 'e')
  expect(fleetMoves(ready, r, 'north')).toContainEqual({
    type: 'startConvoy',
    fleet: 'fleet-1',
    route: 'route-1',
  })
})
