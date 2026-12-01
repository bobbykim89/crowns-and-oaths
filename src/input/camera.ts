import { MAX_ZOOM } from './tuning'

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/** Where the map view looks. Values are immutable: every function returns a new camera. */
export interface Camera {
  /** View center, in world units. */
  readonly centerX: number
  readonly centerY: number
  /** Screen pixels per world unit. */
  readonly zoom: number
  /** View size, in screen pixels. */
  readonly viewWidth: number
  readonly viewHeight: number
  /** Map size, in world units. */
  readonly mapWidth: number
  readonly mapHeight: number
}

/** A camera zoomed out to show the whole map, centered. */
export function createCamera(map: Size, view: Size): Camera {
  const camera = {
    centerX: map.width / 2,
    centerY: map.height / 2,
    zoom: 0,
    viewWidth: view.width,
    viewHeight: view.height,
    mapWidth: map.width,
    mapHeight: map.height,
  }
  return { ...camera, zoom: minZoom(camera) }
}

/** The zoom at which the whole map fits in the view. */
export function minZoom(c: Camera): number {
  return Math.min(c.viewWidth / c.mapWidth, c.viewHeight / c.mapHeight)
}

/** Keeps the zoom within limits and the view within the map, centering any axis the map doesn't fill. */
export function clampCamera(c: Camera): Camera {
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom(c), c.zoom))
  return {
    ...c,
    zoom,
    centerX: clampAxis(c.centerX, c.mapWidth, c.viewWidth, zoom),
    centerY: clampAxis(c.centerY, c.mapHeight, c.viewHeight, zoom),
  }
}

function clampAxis(center: number, mapSize: number, viewSize: number, zoom: number): number {
  const halfView = viewSize / (2 * zoom)
  if (mapSize * zoom <= viewSize) return mapSize / 2
  return Math.min(mapSize - halfView, Math.max(halfView, center))
}

export function screenToWorld(c: Camera, sx: number, sy: number): Point {
  return {
    x: c.centerX + (sx - c.viewWidth / 2) / c.zoom,
    y: c.centerY + (sy - c.viewHeight / 2) / c.zoom,
  }
}

export function worldToScreen(c: Camera, wx: number, wy: number): Point {
  return {
    x: (wx - c.centerX) * c.zoom + c.viewWidth / 2,
    y: (wy - c.centerY) * c.zoom + c.viewHeight / 2,
  }
}

/** Multiplies the zoom by `factor`, keeping the world point under screen point (sx, sy) in place. */
export function zoomAt(c: Camera, factor: number, sx: number, sy: number): Camera {
  const anchor = screenToWorld(c, sx, sy)
  const zoom = clampCamera({ ...c, zoom: c.zoom * factor }).zoom
  return clampCamera({
    ...c,
    zoom,
    centerX: anchor.x - (sx - c.viewWidth / 2) / zoom,
    centerY: anchor.y - (sy - c.viewHeight / 2) / zoom,
  })
}

/** Moves the view by (dx, dy) screen pixels. Positive dx shows more of the map's right side. */
export function panByScreen(c: Camera, dx: number, dy: number): Camera {
  return clampCamera({ ...c, centerX: c.centerX + dx / c.zoom, centerY: c.centerY + dy / c.zoom })
}

/** Centers the view on a world point, keeping the zoom. */
export function centerOn(c: Camera, wx: number, wy: number): Camera {
  return clampCamera({ ...c, centerX: wx, centerY: wy })
}

/** Changes the view size, keeping the center and zoom where the limits allow. */
export function resizeView(c: Camera, width: number, height: number): Camera {
  return clampCamera({ ...c, viewWidth: width, viewHeight: height })
}
