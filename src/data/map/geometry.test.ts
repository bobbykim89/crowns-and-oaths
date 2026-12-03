import { expect, test } from 'vitest'
import { pointInRing, ringArea, ringCentroid } from './geometry'

const square = (x: number, y: number, s = 10): [number, number][] => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
]
const lShape: [number, number][] = [
  [0, 0],
  [20, 0],
  [20, 10],
  [10, 10],
  [10, 20],
  [0, 20],
]

test('inside and outside a square', () => {
  expect(pointInRing(5, 5, square(0, 0))).toBe(true)
  expect(pointInRing(15, 5, square(0, 0))).toBe(false)
  expect(pointInRing(5, -1, square(0, 0))).toBe(false)
})

test('concave shapes: the notch of an L is outside', () => {
  expect(pointInRing(5, 15, lShape)).toBe(true)
  expect(pointInRing(15, 5, lShape)).toBe(true)
  expect(pointInRing(15, 15, lShape)).toBe(false)
})

test('a point on a shared vertical edge is inside exactly one of the two polygons', () => {
  for (const y of [0, 2.5, 5, 9.99]) {
    const hits = [square(0, 0), square(10, 0)].filter((p) => pointInRing(10, y, p))
    expect(hits).toHaveLength(1)
  }
})

test('a point on a shared horizontal edge is inside exactly one of the two polygons', () => {
  for (const x of [0, 2.5, 5, 9.99]) {
    const hits = [square(0, 0), square(0, 10)].filter((p) => pointInRing(x, 10, p))
    expect(hits).toHaveLength(1)
  }
})

test('a point on a shared slanted edge is inside exactly one of the two triangles', () => {
  const upper: [number, number][] = [
    [0, 0],
    [10, 0],
    [0, 10],
  ]
  const lower: [number, number][] = [
    [10, 0],
    [10, 10],
    [0, 10],
  ]
  for (const t of [0.1, 0.25, 0.5, 0.9]) {
    const hits = [upper, lower].filter((p) => pointInRing(10 * t, 10 - 10 * t, p))
    expect(hits).toHaveLength(1)
  }
})

test('the centroid of a square is its middle; of an L, the area-weighted middle', () => {
  expect(ringCentroid(square(0, 0))).toEqual({ x: 5, y: 5 })
  const c = ringCentroid(lShape)
  expect(c.x).toBeCloseTo(25 / 3)
  expect(c.y).toBeCloseTo(25 / 3)
})

test('the centroid does not depend on winding order', () => {
  const c = ringCentroid([...lShape].reverse())
  expect(c.x).toBeCloseTo(25 / 3)
  expect(c.y).toBeCloseTo(25 / 3)
})

test('ring area is positive one way round and negative the other', () => {
  expect(ringArea(square(0, 0))).toBe(100)
  expect(ringArea([...square(0, 0)].reverse())).toBe(-100)
  expect(ringArea(lShape)).toBe(300)
})
