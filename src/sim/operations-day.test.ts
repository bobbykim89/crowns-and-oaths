import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { navyDay } from './navy-day'
import { operationOf } from './operations'
import { addPirateFleet } from './pirates'
import { addFleet, setStock, withBuildings, withSeaLane, withWar } from './test-rules'

// No pirates of their own: the tests place the ones they need.
const rules = withSeaLane((r) => {
  r.navy = { ...r.navy, pirates: { ...r.navy.pirates, spawnChance: 0 } }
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
    expect([zone, (s.navy.dominance[zone] ?? 0) > 0]).toEqual([zone, true])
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
