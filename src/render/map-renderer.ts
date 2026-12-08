// Our CSP forbids eval; this module swaps PixiJS's generated shader code for eval-free versions.
import 'pixi.js/unsafe-eval'
import { Application, Container, Graphics } from 'pixi.js'
import type { GameMap, Province } from '../data/content/game-map'
import type { Camera, Point, Size } from '../input/camera'
import {
  brighten,
  dashes,
  mapColors,
  provinceColor,
  type MapModeId,
  type RelationShades,
  type StabilityShade,
} from './map-modes'
import { drawProvinceShape } from './province-shape'

export interface MapRenderer {
  /** The map view's size in screen pixels. */
  viewSize(): Size
  /** Applies the camera as one transform on the world. */
  setCamera(c: Camera): void
  /** Calls `cb` once per frame with the elapsed time in seconds. */
  onFrame(cb: (dtSeconds: number) => void): void
  /** Recolors every province for a map mode. */
  setMapMode(mode: MapModeId): void
  /** The stability mode's shades, by province ID; recolors only while that mode shows. */
  setStability(shades: ReadonlyMap<number, StabilityShade>): void
  /** The relationship mode's values, by country, and the player; recolors only while that mode shows. */
  setRelations(values: ReadonlyMap<string, number>, player: string): void
  /**
   * The trade routes mode's lines, capital to capital (solid while active, dashed while not), and the
   * provinces with a domestic route, by ID; drawn only while that mode shows.
   */
  setTradeRoutes(
    lines: readonly { from: Point; to: Point; active: boolean }[],
    domestic: ReadonlySet<number>,
  ): void
  /** Brightens the province under the cursor; null for none. */
  setHover(id: number | null): void
  /** Outlines the selected province; null for none. */
  setSelection(id: number | null): void
  destroy(): void
}

const BORDER = { width: 1, color: 0x1b1d22, pixelLine: true } as const
const SELECTION_COLOR = 0xffffff
/** Selection outline width in screen pixels, kept the same at every zoom. */
const SELECTION_WIDTH = 3
const HOVER_BRIGHTEN = 0.25
const ROUTE_COLOR = 0xffe08a
/** Route line width, dash and gap in screen pixels, kept the same at every zoom. */
const ROUTE_WIDTH = 2.5
const ROUTE_DASH = 8
const ROUTE_GAP = 6

/**
 * Draws the map into `host`. Province shapes are built once at start-up, filled white, and colored by
 * tint, so a map-mode or hover change only re-tints. Borders are drawn once each, from the map's shared
 * border lines. Only the one selection outline is ever redrawn.
 */
export async function createMapRenderer(host: HTMLElement, map: GameMap): Promise<MapRenderer> {
  const app = new Application()
  await app.init({
    resizeTo: host,
    background: '#1b1d22',
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
  })
  host.appendChild(app.canvas)

  const colors = mapColors(map)
  const byId = new Map<number, Province>(map.provinces.map((p) => [p.id, p]))
  const world = new Container()
  const fills = new Map<number, Graphics>()
  for (const p of map.provinces) {
    const g = new Graphics()
    drawProvinceShape(g.context, p.pieces)
    fills.set(p.id, g)
    world.addChild(g)
  }
  const borders = new Graphics()
  for (const line of map.borders) borders.poly(line.flat(), false)
  borders.stroke(BORDER)
  const outline = new Graphics()
  const routes = new Graphics()
  world.addChild(borders, routes, outline)
  app.stage.addChild(world)

  let mode: MapModeId = 'political'
  let shades: ReadonlyMap<number, StabilityShade> = new Map()
  let relations: RelationShades = { values: new Map(), player: '' }
  let hovered: number | null = null
  let selected: number | null = null
  let zoom = 1
  let outlineZoom: number | null = null
  let tradeLines: readonly { from: Point; to: Point; active: boolean }[] = []
  let domestic: ReadonlySet<number> = new Set()
  let routesZoom: number | null = null

  const tint = (id: number) => {
    const g = fills.get(id)
    const p = byId.get(id)
    if (!g || !p) return
    const color = provinceColor(p, mode, colors, shades, relations, domestic)
    g.tint = id === hovered ? brighten(color, HOVER_BRIGHTEN) : color
  }
  const drawOutline = () => {
    outline.clear()
    outlineZoom = zoom
    const p = selected === null ? undefined : byId.get(selected)
    if (!p) return
    for (const piece of p.pieces) {
      for (const ring of [piece.outer, ...piece.holes]) outline.poly(ring.flat())
    }
    outline.stroke({ width: SELECTION_WIDTH / zoom, color: SELECTION_COLOR, join: 'round' })
  }
  const drawRoutes = () => {
    routes.clear()
    routesZoom = zoom
    if (mode !== 'tradeRoutes') return
    for (const line of tradeLines) {
      const segments = line.active
        ? [[line.from, line.to] as const]
        : dashes(line.from, line.to, ROUTE_DASH / zoom, ROUTE_GAP / zoom)
      for (const [a, b] of segments) routes.moveTo(a.x, a.y).lineTo(b.x, b.y)
    }
    routes.stroke({ width: ROUTE_WIDTH / zoom, color: ROUTE_COLOR, cap: 'round' })
  }
  for (const id of fills.keys()) tint(id)

  return {
    viewSize: () => ({ width: host.clientWidth, height: host.clientHeight }),
    setCamera(c) {
      world.scale.set(c.zoom)
      world.position.set(
        c.viewWidth / 2 - c.centerX * c.zoom,
        c.viewHeight / 2 - c.centerY * c.zoom,
      )
      zoom = c.zoom
      if (selected !== null && outlineZoom !== zoom) drawOutline()
      if (mode === 'tradeRoutes' && routesZoom !== zoom) drawRoutes()
    },
    onFrame(cb) {
      app.ticker.add((ticker) => cb(ticker.deltaMS / 1000))
    },
    setMapMode(next) {
      if (next === mode) return
      mode = next
      for (const id of fills.keys()) tint(id)
      drawRoutes()
    },
    setTradeRoutes(lines, provinces) {
      if (lines === tradeLines && provinces === domestic) return
      const recolor = provinces !== domestic
      tradeLines = lines
      domestic = provinces
      if (mode !== 'tradeRoutes') return
      if (recolor) for (const id of fills.keys()) tint(id)
      drawRoutes()
    },
    setStability(next) {
      if (next === shades) return
      shades = next
      if (mode === 'stability') for (const id of fills.keys()) tint(id)
    },
    setRelations(values, player) {
      if (values === relations.values && player === relations.player) return
      relations = { values, player }
      if (mode === 'relationship') for (const id of fills.keys()) tint(id)
    },
    setHover(id) {
      if (id === hovered) return
      const previous = hovered
      hovered = id
      if (previous !== null) tint(previous)
      if (id !== null) tint(id)
    },
    setSelection(id) {
      if (id === selected) return
      selected = id
      drawOutline()
    },
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}
