import { expect, test } from 'vitest'
import type { Province } from '../data/content/game-map'
import type { Camera } from './camera'
import { pickAt, ProvincePicker } from './picking'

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
