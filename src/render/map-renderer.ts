// Our CSP forbids eval; this module swaps PixiJS's generated shader code for eval-free versions.
import 'pixi.js/unsafe-eval'
import { Application, Container, Graphics } from 'pixi.js'
import type { Camera, Point, Size } from '../input/camera'

export interface MapRenderer {
  /** The map view's size in screen pixels. */
  viewSize(): Size
  /** Applies the camera as one transform on the world. Nothing else changes per frame. */
  setCamera(c: Camera): void
  /** Calls `cb` once per frame with the elapsed time in seconds. */
  onFrame(cb: (dtSeconds: number) => void): void
  destroy(): void
}

const GRID_SPACING = 256

/**
 * Draws the map into `host`. In Phase 1b the world is a debug grid with a square at the map center
 * and a dot at the home point; PR 1c replaces it with provinces.
 */
export async function createMapRenderer(
  host: HTMLElement,
  map: Size,
  home: Point,
): Promise<MapRenderer> {
  const app = new Application()
  await app.init({
    resizeTo: host,
    background: '#1b1d22',
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
  })
  host.appendChild(app.canvas)

  const world = new Container()
  world.addChild(buildDebugWorld(map, home))
  app.stage.addChild(world)

  return {
    viewSize: () => ({ width: host.clientWidth, height: host.clientHeight }),
    setCamera(c) {
      world.scale.set(c.zoom)
      world.position.set(
        c.viewWidth / 2 - c.centerX * c.zoom,
        c.viewHeight / 2 - c.centerY * c.zoom,
      )
    },
    onFrame(cb) {
      app.ticker.add((ticker) => cb(ticker.deltaMS / 1000))
    },
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}

/** Built once: the map rectangle, a grid, the debug square and the home dot. */
function buildDebugWorld(map: Size, home: Point): Graphics {
  const g = new Graphics()
  g.rect(0, 0, map.width, map.height).fill('#2f4f6f')
  for (let x = GRID_SPACING; x < map.width; x += GRID_SPACING) g.moveTo(x, 0).lineTo(x, map.height)
  for (let y = GRID_SPACING; y < map.height; y += GRID_SPACING) g.moveTo(0, y).lineTo(map.width, y)
  g.stroke({ width: 2, color: '#4a6d8f' })
  g.rect(map.width / 2 - 128, map.height / 2 - 128, 256, 256).fill('#c8553d')
  g.circle(home.x, home.y, 24).fill('#e0b84a')
  return g
}
