import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { navalBattleDay } from './naval-battles'
import { beatOf, operationOf, operationZones } from './operations'
import { addPirateFleet } from './pirates'
import {
  addFleet,
  setStock,
  withLanding,
  withRelation,
  withSeaLane,
  withWar,
  middlemanWorld,
  twoSeaMiddlemanRules,
  withMiddleman,
  withBuildings,
} from './test-rules'
import { isActive } from './trade'

/** The lane, plus a sea zone on a body of water of its own. */
const rules: GameRules = withSeaLane((r) => {
  r.seas = [
    ...r.seas,
    { key: 'far_sea', kind: 'coastal', neighbors: [], touches: [], water: 'far_sea' },
  ]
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
function refusal(state: GameState, command: Command): string | null {
  const result = applyCommand(state, rules, 'north', command)
  return result.ok ? null : result.refusal.reason
}
const only = (s: GameState) => Object.values(s.navy.operations)

test('a patrol starts with the fleet on it, its path cleared', () => {
  let s = apply(start(), { type: 'moveFleet', fleet: 'fleet-1', to: 'north_deep' })
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-1', zones: ['north_sea', 'north_deep'] })
  expect(only(s)).toEqual([
    expect.objectContaining({
      country: 'north',
      kind: 'patrol',
      zones: ['north_sea', 'north_deep'],
      route: null,
      fleets: ['fleet-1'],
    }),
  ])
  expect(s.navy.fleets['fleet-1']!.path).toEqual([])
  expect(s.navy.duties['fleet-1']).toEqual({
    operation: only(s)[0]!.id,
    at: 0,
    heading: 1,
    stay: 0,
    errand: 'work',
  })
  expect(operationOf(s, 'fleet-1')?.kind).toBe('patrol')
})

test('assigning a fleet already on an operation moves it to the new one', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: ['north_sea'] })
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-2', zones: ['north_deep'] })
  const second = operationOf(s, 'fleet-2')!.id
  s = apply(s, { type: 'joinOperation', fleet: 'fleet-1', operation: second })
  expect(only(s)).toHaveLength(1)
  expect(only(s)[0]!.fleets).toEqual(['fleet-2', 'fleet-1'])
})

test('a patrol over a deep zone is refused for a galley fleet', () => {
  const s = addFleet(start(), rules, 'fleet-3', 'north', 'e', ['galley'])
  expect(refusal(s, { type: 'startPatrol', fleet: 'fleet-3', zones: ['north_deep'] })).toBe(
    'ui.navy.refusal.deepSea',
  )
  expect(refusal(s, { type: 'startPatrol', fleet: 'fleet-3', zones: ['north_sea'] })).toBeNull()
})

test('a zone on another body of water is refused with No sea path', () => {
  expect(refusal(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: ['far_sea'] })).toBe(
    'ui.navy.refusal.noSeaPath',
  )
})

test('a patrol with no zones is refused', () => {
  expect(refusal(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: [] })).toBe(
    'ui.navy.refusal.noZones',
  )
})

test("a convoy needs one of the player's sea routes", () => {
  let s = start()
  expect(refusal(s, { type: 'startConvoy', fleet: 'fleet-1', route: 'route-1' })).toBe(
    'ui.navy.refusal.notSeaRoute',
  )
  s = apply(s, { type: 'openRoute', partner: 'south', good: 'food', direction: 'sell' })
  const route = s.trade.routes[0]!.id
  s = apply(s, { type: 'startConvoy', fleet: 'fleet-1', route })
  expect(only(s)[0]).toMatchObject({ kind: 'convoy', route, zones: [] })
})

test('a raid needs a war and an enemy shore on the zone', () => {
  const s = start()
  expect(refusal(s, { type: 'startRaid', fleet: 'fleet-1', zone: 'south_sea' })).toBe(
    'ui.navy.refusal.notAtWar',
  )
  const war = withWar(s, ['north'], ['south'])
  expect(refusal(war, { type: 'startRaid', fleet: 'fleet-1', zone: 'north_sea' })).toBe(
    'ui.navy.refusal.noEnemyShore',
  )
  const raid = apply(war, { type: 'startRaid', fleet: 'fleet-1', zone: 'south_sea' })
  expect(only(raid)[0]).toMatchObject({ kind: 'raid', zones: ['south_sea'] })
})

test('moving, stopping or splitting a fleet takes it off its operation', () => {
  const s = addFleet(start(), rules, 'fleet-3', 'north', 'north_sea', ['caravel', 'caravel'])
  const on = apply(s, { type: 'startPatrol', fleet: 'fleet-3', zones: ['north_sea', 'south_sea'] })
  const moved = apply(on, { type: 'moveFleet', fleet: 'fleet-3', to: 'north_deep' })
  expect(operationOf(moved, 'fleet-3')).toBeNull()
  expect(moved.navy.fleets['fleet-3']!.path).toEqual(['north_deep'])
  const sailing = {
    ...on,
    navy: {
      ...on.navy,
      fleets: {
        ...on.navy.fleets,
        'fleet-3': { ...on.navy.fleets['fleet-3']!, path: ['north_deep'] },
      },
    },
  }
  expect(operationOf(apply(sailing, { type: 'stopFleet', fleet: 'fleet-3' }), 'fleet-3')).toBeNull()
  expect(operationOf(apply(on, { type: 'splitFleet', fleet: 'fleet-3' }), 'fleet-3')).toBeNull()
})

test('merging takes both fleets off their operations', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-2', zones: ['north_sea'] })
  s = addFleet(s, rules, 'fleet-3', 'north', 'north_sea', ['galley'])
  s = apply(s, { type: 'startPatrol', fleet: 'fleet-3', zones: ['north_sea'] })
  s = apply(s, { type: 'mergeFleets', fleet: 'fleet-2' })
  expect(operationOf(s, 'fleet-2')).toBeNull()
  expect(s.navy.operations).toEqual({})
  expect(s.navy.duties).toEqual({})
})

test('an operation left with no fleets ends', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-2', zones: ['north_sea'] })
  s = addPirateFleet(s, rules, 'north_sea', 4)
  const pirate = Object.values(s.navy.fleets).find((f) => f.country === 'pirates')!
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, 'fleet-2': { ...s.navy.fleets['fleet-2']!, morale: fixed(0.1) } },
      battles: {
        'naval-battle-1': {
          id: 'naval-battle-1',
          zone: 'north_sea',
          day: 0,
          attacker: {
            fleets: [pirate.id],
            startHull: fixed(100),
            lostHull: 0,
            sunk: 0,
            brought: { [pirate.country]: 1 },
          },
          defender: {
            fleets: ['fleet-2'],
            startHull: fixed(20),
            lostHull: 0,
            sunk: 0,
            brought: { north: 1 },
          },
          joining: [],
          last: null,
        },
      },
    },
  }
  s = navalBattleDay(s, rules, new Set())
  expect(s.navy.fleets['fleet-2']).toBeUndefined()
  expect(s.navy.operations).toEqual({})
  expect(s.navy.duties).toEqual({})
})

test('ending an operation leaves its fleets idle where they are', () => {
  let s = apply(start(), { type: 'startPatrol', fleet: 'fleet-1', zones: ['south_sea'] })
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: {
        ...s.navy.fleets,
        'fleet-1': { ...s.navy.fleets['fleet-1']!, path: ['north_sea'] },
      },
    },
  }
  const id = operationOf(s, 'fleet-1')!.id
  expect(refusal(s, { type: 'endOperation', operation: 'operation-999' })).toBe(
    'ui.navy.refusal.noOperation',
  )
  s = apply(s, { type: 'endOperation', operation: id })
  expect(s.navy.operations).toEqual({})
  expect(s.navy.duties).toEqual({})
  expect(s.navy.fleets['fleet-1']!.path).toEqual([])
})

test("a fleet in battle or retreating can't be given an operation", () => {
  const retreating = addFleet(start(), rules, 'fleet-3', 'north', 'north_sea', ['caravel'], 'e', {
    retreating: true,
    path: ['e'],
  })
  expect(refusal(retreating, { type: 'startPatrol', fleet: 'fleet-3', zones: ['north_sea'] })).toBe(
    'ui.navy.refusal.retreating',
  )
  let fighting = addPirateFleet(start(), rules, 'north_sea', 2)
  fighting = navalBattleDay(fighting, rules, new Set())
  expect(refusal(fighting, { type: 'startPatrol', fleet: 'fleet-2', zones: ['north_sea'] })).toBe(
    'ui.navy.refusal.inBattle',
  )
})

test('zones divide among fleets in runs, the first taking more', () => {
  expect(beatOf(['a', 'b', 'c'], 2, 0)).toEqual(['a', 'b'])
  expect(beatOf(['a', 'b', 'c'], 2, 1)).toEqual(['c'])
  expect(beatOf(['a', 'b', 'c'], 1, 0)).toEqual(['a', 'b', 'c'])
  expect(beatOf(['a', 'b', 'c', 'd', 'e'], 3, 2)).toEqual(['e'])
  expect(beatOf(['a', 'b'], 3, 2)).toEqual(['a'])
})

test('a convoy ends when its route has no landing port left', () => {
  const landing = withLanding()
  let s = setStock(newGame(landing, 1, 'north'), 'north', 'gold', fixed(1000))
  s = addFleet(s, landing, 'fleet-1', 'north', 'north_sea', ['caravel'], 'e')
  const act = (command: Command) => {
    const result = applyCommand(s, landing, 'north', command)
    if (!result.ok) throw new Error(result.refusal.reason)
    s = result.state
  }
  act({ type: 'openRoute', partner: 'south', good: 'food', direction: 'sell' })
  act({ type: 'startConvoy', fleet: 'fleet-1', route: s.trade.routes[0]!.id })
  s = advanceDay(s, landing)
  expect(only(s)).toHaveLength(1)
  // East, whose port it lands at, loses its patience: the route stops with no path, and the convoy goes home.
  s = advanceDay(withRelation(s, 'north', 'east', 10), landing)
  expect(isActive(s, landing, s.trade.routes[0]!)).toBe(false)
  expect(only(s)).toHaveLength(0)
  expect(s.navy.fleets['fleet-1']).toBeDefined()
})

test('a convoy guards both ends of a middleman route, and ends when neither goes by sea', () => {
  const r = twoSeaMiddlemanRules()
  let s = withMiddleman(middlemanWorld(r, 'north'), ['north', 'south', 'east'])
  s = addFleet(s, r, 'fleet-1', 'north', 'north_sea', ['caravel'], 'e')
  const result = applyCommand(s, r, 'north', {
    type: 'startConvoy',
    fleet: 'fleet-1',
    route: 'route-1',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  s = result.state
  expect(operationZones(s, r, only(s)[0]!)).toEqual(['south_sea', 'north_deep', 'north_sea'])
  // Without its port, north reaches south by land and east not at all: the route stops, and the convoy goes home.
  const bare = withBuildings(s, 'e', ['shipyard', 'military_port'])
  expect(operationZones(bare, r, only(s)[0]!)).toBeNull()
  expect(only(advanceDay(s, r))).toHaveLength(1)
  expect(only(advanceDay(bare, r))).toHaveLength(0)
})
