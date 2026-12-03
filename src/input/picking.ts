import type { Province } from '../data/content/game-map'
import { screenToWorld, type Camera, type Point } from './camera'

type Polygon = readonly (readonly [number, number])[]

/**
 * Even-odd ray casting with half-open edges: a point on an edge shared by two polygons is inside exactly one
 * of them. Each edge is evaluated from its lower end, so both polygons sharing it compute the same crossing.
 */
export function pointInPolygon(x: number, y: number, polygon: Polygon): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const p = polygon[i]!
    const q = polygon[j]!
    const [a, b] = p[1] < q[1] ? [p, q] : [q, p]
    // The edge spans y if y is in [a.y, b.y). Horizontal edges span nothing.
    if (y < a[1] || y >= b[1]) continue
    const crossX = a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])
    if (x < crossX) inside = !inside
  }
  return inside
}

/** The area-weighted center of a simple polygon, in either winding order. */
export function polygonCentroid(polygon: Polygon): Point {
  let twiceArea = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [x0, y0] = polygon[j]!
    const [x1, y1] = polygon[i]!
    const cross = x0 * y1 - x1 * y0
    twiceArea += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }
  return { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea) }
}

interface Candidate {
  id: number
  polygon: Polygon
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Finds the province under a world point. Checks each bounding box before the polygon itself. */
export class ProvincePicker {
  private readonly candidates: Candidate[]

  constructor(provinces: readonly Province[]) {
    this.candidates = provinces.map((p) => {
      const xs = p.polygon.map((v) => v[0])
      const ys = p.polygon.map((v) => v[1])
      return {
        id: p.id,
        polygon: p.polygon,
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      }
    })
  }

  pick(wx: number, wy: number): number | null {
    for (const c of this.candidates) {
      if (wx < c.minX || wx > c.maxX || wy < c.minY || wy > c.maxY) continue
      if (pointInPolygon(wx, wy, c.polygon)) return c.id
    }
    return null
  }
}

/** The province under a point in map-view pixels, through the camera. */
export function pickAt(
  picker: ProvincePicker,
  camera: Camera,
  viewX: number,
  viewY: number,
): number | null {
  const world = screenToWorld(camera, viewX, viewY)
  return picker.pick(world.x, world.y)
}
