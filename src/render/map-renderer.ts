// Our CSP forbids eval; this module swaps PixiJS's generated shader code for eval-free versions.
import 'pixi.js/unsafe-eval'
import { Application, Container, Graphics, Text } from 'pixi.js'
import type { GameMap, Province } from '../data/content/game-map'
import { worldToScreen, type Camera, type Point, type Size } from '../input/camera'
import {
  BATTLE_MARK_WIDTH,
  COUNTER_BAR,
  COUNTER_PLATE,
  COUNTER_WIDTH,
  counterLayout,
} from './army-counters'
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
  /**
   * Every army's counter, at its province's centre: drawn in screen space, the same size at every zoom, its
   * country's stripe, soldiers and morale bar, outlined when selected.
   */
  setCounters(counters: readonly MapCounter[]): void
  /** The selected army's planned path, dashed from where it stands, with the days in a pill at its end; null for none. */
  setPath(points: readonly Point[] | null, daysText: string): void
  destroy(): void
}

/** What a counter shows, and where: its province's centre in world units. An army's, or a battle's marker. */
export type MapCounter =
  | {
      kind: 'army'
      id: string
      country: string
      soldiersText: string
      /** 0..1 */
      morale: number
      selected: boolean
      at: Point
    }
  | { kind: 'battle'; id: string; selected: boolean; at: Point }

/** The width each kind of counter takes in its province's row. */
export const counterWidth = (c: MapCounter) =>
  c.kind === 'army' ? COUNTER_WIDTH : BATTLE_MARK_WIDTH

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
const COUNTER_FILL = 0x1b1d22
const COUNTER_STRIPE = 5
/** The rebels' stripe: they have no country color. */
const REBEL_STRIPE = 0x202020
/** The rebels' country ID, as the simulation names it (the renderer imports nothing from it). */
const REBELS = 'rebels'
const BATTLE_GLYPH = '⚔'
const MORALE_FILL = 0x7fbf5a
const MORALE_EMPTY = 0x3a3d44
const PATH_COLOR = 0xffffff
const PATH_WIDTH = 2
const PATH_DASH = 7
const PATH_GAP = 5
const TEXT_STYLE = { fill: 0xffffff, fontSize: 12, fontFamily: 'sans-serif' } as const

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
  // Counters and the path live in screen space, over the world: redrawn when they or the camera change.
  const overlay = new Graphics()
  const labels = new Container()
  app.stage.addChild(world, overlay, labels)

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
  let camera: Camera | null = null
  let counters: readonly MapCounter[] = []
  let path: { points: readonly Point[]; daysText: string } | null = null
  /** The soldiers' labels by army, and the path's pill, kept between redraws. */
  const counterTexts = new Map<string, Text>()
  const pill = new Text({ text: '', style: TEXT_STYLE })
  labels.addChild(pill)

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
  const drawOverlay = () => {
    overlay.clear()
    pill.visible = false
    if (!camera) return
    const cam = camera
    if (path && path.points.length > 1) {
      const screen = path.points.map((p) => worldToScreen(cam, p.x, p.y))
      for (let i = 1; i < screen.length; i++) {
        for (const [a, b] of dashes(screen[i - 1]!, screen[i]!, PATH_DASH, PATH_GAP)) {
          overlay.moveTo(a.x, a.y).lineTo(b.x, b.y)
        }
      }
      overlay.stroke({ width: PATH_WIDTH, color: PATH_COLOR, cap: 'round' })
      const end = screen[screen.length - 1]!
      pill.text = path.daysText
      pill.position.set(end.x + 8, end.y - pill.height / 2)
      overlay
        .roundRect(pill.x - 5, pill.y - 2, pill.width + 10, pill.height + 4, 6)
        .fill({ color: COUNTER_FILL, alpha: 0.85 })
      pill.visible = true
    }
    const boxes = counterLayout(
      counters.map((c) => ({ id: c.id, at: c.at, width: counterWidth(c) })),
      cam,
    )
    const seen = new Set<string>()
    const label = (id: string, text: string) => {
      seen.add(id)
      let found = counterTexts.get(id)
      if (!found) {
        found = new Text({ text, style: TEXT_STYLE })
        counterTexts.set(id, found)
        labels.addChild(found)
      }
      found.text = text
      return found
    }
    boxes.forEach((box, i) => {
      const c = counters[i]!
      overlay.rect(box.x, box.y, box.width, COUNTER_PLATE).fill(COUNTER_FILL)
      if (c.kind === 'battle') {
        const glyph = label(c.id, BATTLE_GLYPH)
        glyph.position.set(
          box.x + (box.width - glyph.width) / 2,
          box.y + (COUNTER_PLATE - glyph.height) / 2,
        )
      } else {
        overlay
          .rect(box.x, box.y, COUNTER_STRIPE, COUNTER_PLATE)
          .fill(c.country === REBELS ? REBEL_STRIPE : (colors.countries.get(c.country) ?? 0x888888))
        const barY = box.y + COUNTER_PLATE
        overlay.rect(box.x, barY, box.width, COUNTER_BAR).fill(MORALE_EMPTY)
        overlay.rect(box.x, barY, box.width * c.morale, COUNTER_BAR).fill(MORALE_FILL)
        const soldiers = label(c.id, c.soldiersText)
        soldiers.position.set(
          box.x + COUNTER_STRIPE + (box.width - COUNTER_STRIPE - soldiers.width) / 2,
          box.y + (COUNTER_PLATE - soldiers.height) / 2,
        )
      }
      if (c.selected) {
        const height = c.kind === 'battle' ? COUNTER_PLATE : box.height
        overlay
          .rect(box.x - 1, box.y - 1, box.width + 2, height + 2)
          .stroke({ width: 2, color: SELECTION_COLOR })
      }
    })
    for (const [army, label] of counterTexts) {
      if (seen.has(army)) continue
      label.destroy()
      counterTexts.delete(army)
    }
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
      const moved =
        !camera ||
        camera.zoom !== c.zoom ||
        camera.centerX !== c.centerX ||
        camera.centerY !== c.centerY ||
        camera.viewWidth !== c.viewWidth ||
        camera.viewHeight !== c.viewHeight
      camera = c
      if (moved && (counters.length > 0 || path)) drawOverlay()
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
    setCounters(next) {
      if (next === counters) return
      counters = next
      drawOverlay()
    },
    setPath(points, daysText) {
      const next = points === null ? null : { points, daysText }
      if (next === null && path === null) return
      if (next && path && next.points === path.points && next.daysText === path.daysText) return
      path = next
      drawOverlay()
    },
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}
