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
  /** Screen pixels covered by panels at the view's left and right edges. */
  readonly coverLeft: number
  readonly coverRight: number
}

/** A camera zoomed all the way out, so the map fills the view, centered, with nothing covered. */
export function createCamera(map: Size, view: Size): Camera {
  const camera = {
    centerX: map.width / 2,
    centerY: map.height / 2,
    zoom: 0,
    viewWidth: view.width,
    viewHeight: view.height,
    mapWidth: map.width,
    mapHeight: map.height,
    coverLeft: 0,
    coverRight: 0,
  }
  return { ...camera, zoom: minZoom(camera) }
}

/** The zoom at which the map fills the view, leaving no empty space on either axis. Panels don't change it. */
export function minZoom(c: Camera): number {
  return Math.max(c.viewWidth / c.mapWidth, c.viewHeight / c.mapHeight)
}

/**
 * Keeps the zoom within limits and the uncovered part of the view within the map: the map's edge may scroll
 * as far as an open panel's edge. Covers that leave no room are ignored.
 */
export function clampCamera(c: Camera): Camera {
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom(c), c.zoom))
  const roomy = c.coverLeft + c.coverRight < c.viewWidth
  return {
    ...c,
    zoom,
    centerX: clampAxis(
      c.centerX,
      c.mapWidth,
      c.viewWidth,
      zoom,
      roomy ? c.coverLeft : 0,
      roomy ? c.coverRight : 0,
    ),
    centerY: clampAxis(c.centerY, c.mapHeight, c.viewHeight, zoom, 0, 0),
  }
}

/** The camera with panels covering `left` and `right` screen pixels of the view, clamped. */
export function setCover(c: Camera, left: number, right: number): Camera {
  return clampCamera({ ...c, coverLeft: left, coverRight: right })
}

function clampAxis(
  center: number,
  mapSize: number,
  viewSize: number,
  zoom: number,
  coverStart: number,
  coverEnd: number,
): number {
  const low = (viewSize / 2 - coverStart) / zoom
  const high = mapSize - (viewSize / 2 - coverEnd) / zoom
  return Math.min(high, Math.max(low, center))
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
