import type { GameMap } from '../data/content/game-map'
import { screenToWorld, type Camera } from './camera'

type PickGrid = Pick<GameMap, 'width' | 'height' | 'grid'>

/**
 * The province under a world point: the one whose pixel it falls in. Every point on the map has exactly
 * one, borders included; outside the map there is none.
 */
export function pickProvince(map: PickGrid, wx: number, wy: number): number | null {
  if (!(wx >= 0 && wx < map.width && wy >= 0 && wy < map.height)) return null
  const id = map.grid[Math.floor(wy) * map.width + Math.floor(wx)]
  return id ? id : null
}

/** The province under a point in map-view pixels, through the camera. */
export function pickAt(map: PickGrid, camera: Camera, viewX: number, viewY: number): number | null {
  const world = screenToWorld(camera, viewX, viewY)
  return pickProvince(map, world.x, world.y)
}
