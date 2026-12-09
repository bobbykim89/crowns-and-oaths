import { expect, test } from 'vitest'
import type { Camera } from '../input/camera'
import { counterAt, counterLayout, COUNTER_HEIGHT, COUNTER_WIDTH } from './army-counters'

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
    { army: 'army-1', at: { x: 500, y: 500 } },
    { army: 'army-2', at: { x: 510, y: 500 } },
    { army: 'army-3', at: { x: 500, y: 500 } },
  ]
  // At zoom 1 the view's centre (500, 400) is world (500, 500).
  expect(counterLayout(counters, camera(1))).toEqual([
    { army: 'army-1', x: 500 - 62, y: 400 - 11, width: 60, height: 22 },
    { army: 'army-2', x: 510 - 30, y: 400 - 11, width: 60, height: 22 },
    { army: 'army-3', x: 500 + 2, y: 400 - 11, width: 60, height: 22 },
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
      { army: 'army-1', at: { x: 500, y: 500 } },
      { army: 'army-2', at: { x: 500, y: 500 } },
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
