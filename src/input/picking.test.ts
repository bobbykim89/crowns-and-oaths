import { expect, test } from 'vitest'
import type { Province } from '../data/content/game-map'
import type { Camera } from './camera'
import { pickAt, pointInPolygon, polygonCentroid, ProvincePicker } from './picking'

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

function province(id: number, polygon: [number, number][]): Province {
  return {
    id,
    key: `p${id}`,
    name: `P${id}`,
    kind: 'land',
    terrain: 'plains',
    owner: null,
    polygon,
    neighbors: [],
  }
}

test('inside and outside a square', () => {
  expect(pointInPolygon(5, 5, square(0, 0))).toBe(true)
  expect(pointInPolygon(15, 5, square(0, 0))).toBe(false)
  expect(pointInPolygon(5, -1, square(0, 0))).toBe(false)
})

test('concave shapes: the notch of an L is outside', () => {
  expect(pointInPolygon(5, 15, lShape)).toBe(true)
  expect(pointInPolygon(15, 5, lShape)).toBe(true)
  expect(pointInPolygon(15, 15, lShape)).toBe(false)
})

test('a point on a shared vertical edge is inside exactly one of the two polygons', () => {
  for (const y of [0, 2.5, 5, 9.99]) {
    const hits = [square(0, 0), square(10, 0)].filter((p) => pointInPolygon(10, y, p))
    expect(hits).toHaveLength(1)
  }
})

test('a point on a shared horizontal edge is inside exactly one of the two polygons', () => {
  for (const x of [0, 2.5, 5, 9.99]) {
    const hits = [square(0, 0), square(0, 10)].filter((p) => pointInPolygon(x, 10, p))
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
    const hits = [upper, lower].filter((p) => pointInPolygon(10 * t, 10 - 10 * t, p))
    expect(hits).toHaveLength(1)
  }
})

test('the centroid of a square is its middle; of an L, the area-weighted middle', () => {
  expect(polygonCentroid(square(0, 0))).toEqual({ x: 5, y: 5 })
  const c = polygonCentroid(lShape)
  expect(c.x).toBeCloseTo(25 / 3)
  expect(c.y).toBeCloseTo(25 / 3)
})

test('the centroid does not depend on winding order', () => {
  const c = polygonCentroid([...lShape].reverse())
  expect(c.x).toBeCloseTo(25 / 3)
  expect(c.y).toBeCloseTo(25 / 3)
})

test('the picker finds the province under a world point, or null', () => {
  const picker = new ProvincePicker([province(1, square(0, 0)), province(2, square(10, 0))])
  expect(picker.pick(5, 5)).toBe(1)
  expect(picker.pick(15, 5)).toBe(2)
  expect(picker.pick(50, 50)).toBeNull()
})

test('the picker respects concave shapes inside the bounding box', () => {
  const picker = new ProvincePicker([province(1, lShape)])
  expect(picker.pick(15, 15)).toBeNull()
})

test('pickAt picks through a zoomed and panned camera', () => {
  const camera: Camera = {
    centerX: 15,
    centerY: 5,
    zoom: 2,
    viewWidth: 200,
    viewHeight: 100,
    mapWidth: 100,
    mapHeight: 100,
  }
  // View (230, 100) is world (15 + (230 - 100) / 2, 5 + (100 - 50) / 2) = (80, 30).
  const picker = new ProvincePicker([province(7, square(75, 25))])
  expect(pickAt(picker, camera, 230, 100)).toBe(7)
  expect(pickAt(picker, camera, 100, 50)).toBeNull()
})
