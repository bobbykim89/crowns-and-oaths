import { expect, test } from 'vitest'
import type { Camera } from './camera'
import { pickAt, pickProvince } from './picking'

/** A 4 x 2 map: province 1 on the left half, 2 on the right. */
const map = { width: 4, height: 2, grid: new Uint16Array([1, 1, 2, 2, 1, 1, 2, 2]) }

test('picks the province under a world point', () => {
  expect(pickProvince(map, 0.5, 0.5)).toBe(1)
  expect(pickProvince(map, 3.9, 1.9)).toBe(2)
})

test('a point on a border picks the pixel it falls in', () => {
  expect(pickProvince(map, 2, 1)).toBe(2)
  expect(pickProvince(map, 1.999, 1)).toBe(1)
})

test('outside the image picks nothing', () => {
  for (const [x, y] of [
    [-1, 0],
    [-0.001, 0],
    [4, 0],
    [0, 2],
    [Number.NaN, 0],
    [0, Number.POSITIVE_INFINITY],
  ] as const) {
    expect(pickProvince(map, x, y)).toBeNull()
  }
})

test('pickAt picks through a zoomed and panned camera', () => {
  const big = { width: 100, height: 100, grid: new Uint16Array(100 * 100) }
  big.grid.fill(3)
  big.grid[30 * 100 + 80] = 7
  const camera: Camera = {
    centerX: 15,
    centerY: 5,
    zoom: 2,
    viewWidth: 200,
    viewHeight: 100,
    mapWidth: 100,
    mapHeight: 100,
    coverLeft: 0,
    coverRight: 0,
  }
  // View (230, 100) is world (15 + (230 - 100) / 2, 5 + (100 - 50) / 2) = (80, 30).
  expect(pickAt(big, camera, 230, 100)).toBe(7)
  expect(pickAt(big, camera, 100, 50)).toBe(3)
})
