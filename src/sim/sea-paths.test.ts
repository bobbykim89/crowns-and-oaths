import { expect, test } from 'vitest'
import { newGame, type GameRules, type GameState } from './game'
import { dockWarship, fleetsOf, withFleets, type Fleet } from './navy'
import type { ShipType } from './navy-rules'
import {
  canSailDeep,
  daysToSail,
  findSeaPath,
  fleetSpeed,
  nearestFriendlyPort,
  seaRouteZones,
  zoneDays,
  routeZones,
} from './sea-paths'
import {
  testRules,
  treaty,
  withHarbour,
  withLanding,
  withMilitaryPort,
  withRules,
  withSeaLane,
  withSouthPort,
  withTreaty,
  middlemanRules,
  middlemanWorld,
  seaMiddlemanRules,
  twoSeaMiddlemanRules,
  withMiddleman,
} from './test-rules'

const rules = withSouthPort()

/** North with a military port at e and a docked fleet there of `ships`. */
function game(ships: ShipType[], r: GameRules = rules): { state: GameState; fleet: Fleet } {
  let s = withMilitaryPort(newGame(r, 1, 'north'), 'e')
  for (const ship of ships) s = dockWarship(s, r, 'north', 'e', ship)
  return { state: s, fleet: fleetsOf(s, 'north')[0]! }
}

test('days per zone follow the slowest ship', () => {
  const days = (ships: ShipType[]) => zoneDays(rules, game(ships).fleet)
  expect(days(['caravel'])).toBe(7)
  expect(days(['galley'])).toBe(8)
  expect(days(['caravel', 'carrack'])).toBe(10)
  expect(fleetSpeed(rules, game(['caravel', 'galley']).fleet)).toBe(7)
})

test('a fleet sails the fewest zones to a sea zone', () => {
  const { state, fleet } = game(['caravel'])
  expect(findSeaPath(state, rules, fleet, 'north_deep')).toEqual({
    path: ['north_sea', 'north_deep'],
  })
  const sailing = { ...fleet, path: ['north_sea', 'north_deep'], progress: 3 }
  expect(daysToSail(rules, sailing)).toBe(11)
})

test("a galley fleet can't cross the deep sea", () => {
  const { state, fleet } = game(['caravel', 'galley'])
  expect(canSailDeep(rules, fleet)).toBe(false)
  expect(findSeaPath(state, rules, fleet, 'south_sea')).toEqual({ refusal: 'deepSea' })
  expect(findSeaPath(state, rules, fleet, 'north_deep')).toEqual({ refusal: 'deepSea' })
  expect(findSeaPath(state, rules, fleet, 'north_sea')).toEqual({ path: ['north_sea'] })
})

test('another body of water has no sea path', () => {
  const lake = withRules((r) => {
    r.seas.push({ key: 'lake', kind: 'coastal', neighbors: [], touches: ['d'], water: 'lake' })
    r.provinces.find((p) => p.key === 'd')!.seaZones = ['lake']
  })
  const { state, fleet } = game(['caravel'], lake)
  expect(findSeaPath(state, lake, fleet, 'lake')).toEqual({ refusal: 'noSeaPath' })
})

test('a fleet docks only in a friendly military port', () => {
  const { state, fleet } = game(['caravel'])
  expect(findSeaPath(state, rules, fleet, 'c')).toEqual({ refusal: 'cantDock' })
  expect(findSeaPath(state, rules, fleet, 'b')).toEqual({ refusal: 'cantDock' })
  const allied = withTreaty(state, treaty('alliance', 'north', 'south', state.day))
  expect(findSeaPath(allied, rules, fleet, 'c')).toEqual({
    path: ['north_sea', 'north_deep', 'south_sea', 'c'],
  })
})

test('the nearest friendly port is the one fewest zones away', () => {
  const { state, fleet } = game(['caravel'])
  const out = { ...fleet, place: 'north_deep', docked: false }
  expect(nearestFriendlyPort(withFleets(state, { [fleet.id]: out }), rules, out)).toEqual({
    port: 'e',
    path: ['north_sea', 'e'],
  })
  const lost = { ...out, place: 'south_sea' }
  const noPort = withFleets({ ...state, provinces: { ...state.provinces } }, { [fleet.id]: lost })
  expect(nearestFriendlyPort(noPort, rules, lost)).toEqual({
    port: 'e',
    path: ['north_deep', 'north_sea', 'e'],
  })
})

test('a fleet in a zone docks at a port that zone touches, and retreats to it', () => {
  const { state, fleet } = game(['caravel'])
  const out = { ...fleet, place: 'north_sea', docked: false }
  const s = withFleets(state, { [fleet.id]: out })
  expect(findSeaPath(s, rules, out, 'e')).toEqual({ path: ['e'] })
  expect(nearestFriendlyPort(s, rules, out)).toEqual({ port: 'e', path: ['e'] })
})

test('a sea route sails the fewest zones between the two trading ports', () => {
  const lane = withSeaLane()
  const s = newGame(lane, 1, 'north')
  expect(seaRouteZones(s, lane, 'north', 'south')).toEqual({
    from: 'e',
    zones: ['north_sea', 'north_deep', 'south_sea'],
    to: 'c',
    overland: false,
  })
})

test('a route that goes overland has no sea zones', () => {
  const r = testRules()
  expect(seaRouteZones(newGame(r, 1, 'north'), r, 'north', 'south')).toBeNull()
})

test('ports on one zone sail just that zone', () => {
  const r = withHarbour()
  expect(seaRouteZones(newGame(r, 1, 'north'), r, 'north', 'east')).toEqual({
    from: 'e',
    zones: ['north_sea'],
    to: 'f',
    overland: false,
  })
})

/** `withLanding`, with d another port of east's, on `zone`. */
const twoPorts = (zone: string) =>
  withLanding((r) => {
    const d = r.provinces.find((p) => p.key === 'd')!
    d.features = ['shore']
    d.waters = ['north_sea']
    d.seaZones = [zone]
    r.seas.find((s) => s.key === zone)!.touches.push('d')
    r.start.owners.d = 'east'
    r.start.buildings.d = ['trading_port']
  })

test('the route sails to the nearest landing port', () => {
  // d comes first on the map, but lies two zones further on.
  const far = twoPorts('south_sea')
  expect(seaRouteZones(newGame(far, 1, 'north'), far, 'north', 'south')).toEqual({
    from: 'e',
    zones: ['north_sea'],
    to: 'f',
    overland: true,
  })
  // As near as each other: the first on the map.
  const near = twoPorts('north_sea')
  expect(seaRouteZones(newGame(near, 1, 'north'), near, 'north', 'south')).toEqual({
    from: 'e',
    zones: ['north_sea'],
    to: 'd',
    overland: true,
  })
})

test("a route's zones run from a middleman's seller home and on to its buyer, each once", () => {
  const zones = (r: GameRules, ends: readonly [string, string, string]) => {
    const s = withMiddleman(middlemanWorld(r, 'north'), ends)
    return routeZones(s, r, s.trade.routes[0]!)
  }
  const both = twoSeaMiddlemanRules()
  expect(zones(both, ['north', 'south', 'east'])).toEqual(['south_sea', 'north_deep', 'north_sea'])
  expect(zones(both, ['north', 'east', 'south'])).toEqual(['north_sea', 'north_deep', 'south_sea'])
  // One end by land, then both.
  expect(zones(seaMiddlemanRules(), ['north', 'south', 'east'])).toEqual(['north_sea'])
  expect(zones(middlemanRules(), ['south', 'north', 'east'])).toEqual([])
})
