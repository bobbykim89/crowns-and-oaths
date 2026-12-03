import type { Province } from '../data/content/game-map'
import { pointInRing } from '../data/map/geometry'
import { screenToWorld, type Camera } from './camera'

type Polygon = readonly (readonly [number, number])[]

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
      if (pointInRing(wx, wy, c.polygon)) return c.id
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
