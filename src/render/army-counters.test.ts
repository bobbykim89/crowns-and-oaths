import { expect, test } from 'vitest'
import type { Camera } from '../input/camera'
import {
  AT_SEA_COUNTER_WIDTH,
  BATTLE_MARK_WIDTH,
  counterAt,
  counterWidth,
  FLEET_COUNTER_WIDTH,
  counterLayout,
  COUNTER_HEIGHT,
  COUNTER_WIDTH,
} from './army-counters'

const camera = (zoom: number, centerX = 500, centerY = 500): Camera => ({
  centerX,
  centerY,
  zoom,
  viewWidth: 1000,
  viewHeight: 800,
  mapWidth: 4096,
  mapHeight: 2048,
  coverLeft: 0,
  coverRight: 0,
})

test('counters keep their screen size and sit side by side in a province', () => {
  expect([COUNTER_WIDTH, COUNTER_HEIGHT]).toEqual([60, 22])
  const counters = [
    { id: 'army-1', at: { x: 500, y: 500 }, width: COUNTER_WIDTH },
    { id: 'army-2', at: { x: 510, y: 500 }, width: COUNTER_WIDTH },
    { id: 'army-3', at: { x: 500, y: 500 }, width: COUNTER_WIDTH },
  ]
  // At zoom 1 the view's centre (500, 400) is world (500, 500).
  expect(counterLayout(counters, camera(1))).toEqual([
    { id: 'army-1', x: 500 - 62, y: 400 - 11, width: 60, height: 22 },
    { id: 'army-2', x: 510 - 30, y: 400 - 11, width: 60, height: 22 },
    { id: 'army-3', x: 500 + 2, y: 400 - 11, width: 60, height: 22 },
  ])
  // Zoomed in 4x, the province centres spread out but the counters keep their size.
  const zoomed = counterLayout(counters, camera(4))
  expect(zoomed.map((c) => [c.width, c.height])).toEqual([
    [60, 22],
    [60, 22],
    [60, 22],
  ])
  expect(zoomed[1]!.x + 30 - (zoomed[0]!.x + 62)).toBe(40)
})

test('a point inside a counter finds its army', () => {
  const layout = counterLayout(
    [
      { id: 'army-1', at: { x: 500, y: 500 }, width: COUNTER_WIDTH },
      { id: 'army-2', at: { x: 500, y: 500 }, width: COUNTER_WIDTH },
    ],
    camera(1),
  )
  // army-1 spans x 446..498, army-2 502..554; both y 389..411.
  expect(counterAt(layout, 450, 395)).toBe('army-1')
  expect(counterAt(layout, 553, 410)).toBe('army-2')
  expect(counterAt(layout, 500, 400)).toBeNull()
  expect(counterAt(layout, 450, 412)).toBeNull()
  expect(counterAt([], 450, 395)).toBeNull()
})

test('a row of counters and a marker is centred by their widths', () => {
  expect(BATTLE_MARK_WIDTH).toBe(22)
  const at = { x: 500, y: 500 }
  const layout = counterLayout(
    [
      { id: 'army-1', at, width: COUNTER_WIDTH },
      { id: 'battle-1', at, width: BATTLE_MARK_WIDTH },
      { id: 'army-90', at, width: COUNTER_WIDTH },
    ],
    camera(1),
  )
  // 60 + 4 + 22 + 4 + 60 = 150 wide, centred on x 500.
  expect(layout).toEqual([
    { id: 'army-1', x: 425, y: 389, width: 60, height: 22 },
    { id: 'battle-1', x: 489, y: 389, width: 22, height: 22 },
    { id: 'army-90', x: 515, y: 389, width: 60, height: 22 },
  ])
})

test('counterAt finds the marker', () => {
  const at = { x: 500, y: 500 }
  const layout = counterLayout(
    [
      { id: 'army-1', at, width: COUNTER_WIDTH },
      { id: 'battle-1', at, width: BATTLE_MARK_WIDTH },
      { id: 'army-90', at, width: COUNTER_WIDTH },
    ],
    camera(1),
  )
  expect(counterAt(layout, 500, 400)).toBe('battle-1')
  expect(counterAt(layout, 487, 400)).toBeNull()
  expect(counterAt(layout, 520, 400)).toBe('army-90')
})

test("a fleet counter is narrower than an army's; a naval battle marker as wide as a battle's", () => {
  const at = { x: 0, y: 0 }
  expect(
    counterWidth({
      kind: 'fleet',
      id: 'fleet-1',
      country: 'x',
      shipsText: '⚓ 6',
      hull: 1,
      selected: false,
      at,
    }),
  ).toBe(FLEET_COUNTER_WIDTH)
  expect(counterWidth({ kind: 'navalBattle', id: 'n', selected: false, at })).toBe(
    BATTLE_MARK_WIDTH,
  )
})

test('an army counter at sea is wider, to fit the ship after its soldiers', () => {
  const army = {
    kind: 'army' as const,
    id: 'army-1',
    country: 'x',
    soldiersText: '100,000',
    morale: 1,
    siege: null,
    atSea: false,
    selected: false,
    at: { x: 0, y: 0 },
  }
  expect(counterWidth(army)).toBe(COUNTER_WIDTH)
  expect(counterWidth({ ...army, atSea: true })).toBe(AT_SEA_COUNTER_WIDTH)
  expect(AT_SEA_COUNTER_WIDTH).toBeGreaterThan(COUNTER_WIDTH)
})
