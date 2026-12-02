import { expect, test } from 'vitest'
import { pointInPolygon } from '../../src/input/picking'
import { createRandom } from './random'
import { voronoiCells } from './voronoi'

function area(polygon: readonly (readonly [number, number])[]): number {
  let twice = 0
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    twice += polygon[j]![0] * polygon[i]![1] - polygon[i]![0] * polygon[j]![1]
  }
  return Math.abs(twice) / 2
}

test('two sites split the rectangle down the middle', () => {
  const cells = voronoiCells(
    [
      { x: 25, y: 50 },
      { x: 75, y: 50 },
    ],
    100,
    100,
  )
  expect(area(cells[0]!.polygon)).toBeCloseTo(5000)
  expect(area(cells[1]!.polygon)).toBeCloseTo(5000)
  expect(cells[0]!.neighbors).toEqual([1])
  expect(cells[1]!.neighbors).toEqual([0])
})

test('random sites: cells tile the rectangle, contain their site, and neighbors are symmetric', () => {
  const next = createRandom(7)
  const sites = Array.from({ length: 50 }, () => ({ x: next() * 1000, y: next() * 500 }))
  const cells = voronoiCells(sites, 1000, 500)
  expect(cells).toHaveLength(50)
  expect(cells.reduce((sum, c) => sum + area(c.polygon), 0)).toBeCloseTo(500_000, 3)
  cells.forEach((cell, i) => {
    expect(pointInPolygon(sites[i]!.x, sites[i]!.y, cell.polygon)).toBe(true)
    for (const j of cell.neighbors) expect(cells[j]!.neighbors).toContain(i)
  })
})

test('a vertex shared by several cells has exactly the same coordinates in each', () => {
  const next = createRandom(11)
  const sites = Array.from({ length: 30 }, () => ({ x: next() * 800, y: next() * 400 }))
  const cells = voronoiCells(sites, 800, 400)
  const vertices = cells.flatMap((c) => c.polygon)
  for (const [x, y] of vertices) {
    const near = vertices.filter((v) => Math.hypot(v[0] - x, v[1] - y) < 1e-3)
    for (const v of near) expect(v).toEqual([x, y])
  }
})

test('cells that only touch at a corner are not neighbors', () => {
  // Four sites on a circle: the four cells meet at the center point only diagonally.
  const cells = voronoiCells(
    [
      { x: 25, y: 25 },
      { x: 75, y: 25 },
      { x: 75, y: 75 },
      { x: 25, y: 75 },
    ],
    100,
    100,
  )
  expect(cells[0]!.neighbors.toSorted()).toEqual([1, 3])
  expect(cells[1]!.neighbors.toSorted()).toEqual([0, 2])
})
