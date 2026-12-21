import { useEffect, useRef } from 'react'
import type { ActionId } from '../data/key-bindings'
import type { GameMap } from '../data/content/game-map'
import { attachInput } from '../input/attach-dom'
import { createCamera, screenToWorld, worldToScreen, type Point } from '../input/camera'
import { InputController } from '../input/controller'
import { pickAt } from '../input/picking'
import { counterAt, counterLayout } from '../render/army-counters'
import type {
  DominanceShades,
  MapModeId,
  RelationShades,
  StabilityShade,
} from '../render/map-modes'
import {
  counterWidth,
  createMapRenderer,
  type MapCounter,
  type MapPeace,
  type MapRenderer,
  type TradeLine,
} from '../render/map-renderer'
import { installE2EHook } from './e2e-hook'
import type { MapCover } from './map-cover'
import { usePlayerSettings } from './settings-context'

/** The trade routes mode's lines and domestic provinces. */
export interface MapTrade {
  lines: readonly TradeLine[]
  domestic: ReadonlySet<number>
}

/** The selected army's planned path, through each province's centre, and its days. */
export interface MapPath {
  points: readonly Point[]
  daysText: string
}

/** How long after a focus a change of cover (the province panel opening) centres on it again, in ms. */
const FOCUS_COVER_MS = 1000

export interface MapViewProps {
  /** Read once, when the map starts. */
  map: GameMap
  /** The province Home centres on, by ID: the player's capital. Read once, when the map starts; the scenario's default country's capital without one. */
  home?: number
  mapMode: MapModeId
  /** Each owned land province's local stability, by province ID, for the stability mode. */
  stability: ReadonlyMap<number, StabilityShade>
  /** Every other country's relationship with the player, for the relationship mode. */
  relations: RelationShades
  /** The player's naval dominance in each sea zone, by province ID, for the naval dominance mode. */
  dominance: DominanceShades
  /** The player's legitimacy (0-100) in each of its provinces it covers, by province ID, for its mode. */
  legitimacy: ReadonlyMap<number, number>
  /** Each land province's owner now, by province ID: conquests recolor the map. */
  owners: ReadonlyMap<number, string | null>
  /** The occupied provinces, by province ID, and who holds each: striped in the occupier's color. */
  occupied: ReadonlyMap<number, string>
  /** The player's trade routes, port to port through the sea or capital to capital, and provinces with a domestic route by ID. */
  trade: MapTrade
  selectedProvinceId: number | null
  /** The sea zones picked for a patrol or raid, by province ID: outlined. */
  picked: ReadonlySet<number>
  /** The open peace dialog's takeable provinces (outlined) and ticked ones (filled), or null. */
  peace: MapPeace | null
  /** A province lit as if the pointer were over it, such as a hovered peace row; null leaves the pointer's. */
  highlightProvinceId: number | null
  /** True while the game menu is open: the map ignores everything but Esc. */
  inputBlocked: boolean
  /** How much of the view the open panels cover; the map can scroll out from under them. */
  cover: MapCover
  /** Each new `seq` slides the map so the province's centre is in the middle of the uncovered view. */
  focus: { provinceId: number; seq: number } | null
  /** Every action from the keyboard. */
  onAction: (action: ActionId) => void
  /** Every army's counter and every battle's marker, at its province's centre. */
  counters: readonly MapCounter[]
  /** The selected army's planned path, or null. */
  path: MapPath | null
  /** A left click on the map: the province under it, or null outside the map rectangle. */
  onProvinceClick: (provinceId: number | null) => void
  /** A left click on a counter: its army. A counter takes the click before the province under it. */
  onArmyClick: (army: string) => void
  /** A left click on a battle's marker: the battle. */
  onBattleClick: (battle: string) => void
  /** A left click on a fleet's counter: the fleet. */
  onFleetClick: (fleet: string) => void
  /** A left click on a naval battle's marker: the naval battle. */
  onNavalBattleClick: (battle: string) => void
  /** A right click (released without dragging): the province under it, or null outside the map. */
  /** A right-click on a province (null off the map), and whether Shift was held. */
  onRightClick: (provinceId: number | null, shift: boolean) => void
  /**
   * The counter under the mouse changed, or moved with the camera: its army's or battle's ID and the window
   * point just under its box, or (null, null) when the mouse leaves every counter.
   */
  onCounterHover: (id: string | null, at: Point | null) => void
  /**
   * In the naval dominance mode, the province under the mouse changed while no counter is under it: its ID
   * and the window point just under the cursor, or (null, null) when there is none.
   */
  onZoneHover: (provinceId: number | null, at: Point | null) => void
}

/** The map canvas, with the camera, input and picking. Its look follows the props. */
export function MapView(props: MapViewProps) {
  const { mapMode, stability, relations, dominance, trade, selectedProvinceId, inputBlocked } =
    props
  const { legitimacy } = props
  const { cover, picked, peace, focus } = props
  const { counters, path, owners, occupied } = props
  const hostRef = useRef<HTMLDivElement>(null)
  const { bindings } = usePlayerSettings().keys
  /** The player's bindings now, for a controller that starts after they change. */
  const latestBindings = useRef(bindings)
  latestBindings.current = bindings
  // The map starts once; later props reach it through these refs, so it's never rebuilt.
  const latest = useRef(props)
  latest.current = props
  const live = useRef<{ renderer: MapRenderer; controller: InputController } | null>(null)
  /** The world point of the last click that hit a province: revealed if the province panel opens over it. */
  const lastClick = useRef<Point | null>(null)
  /** The left cover the controller last heard. */
  const coverLeft = useRef(0)
  /** The point last focused and when: a panel that opens just after it re-centres on it. */
  const focused = useRef<{ point: Point; at: number } | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const { map, home } = latest.current
    // The loader has already checked that the default capital exists, is land, and is owned by its country.
    const capital =
      map.provinces.find((p) => p.id === home) ??
      map.provinces.find((p) => p.id === map.capitalProvinceId)!
    let disposed = false
    let teardown = () => {}

    void createMapRenderer(host, map).then((renderer) => {
      // React may unmount (StrictMode does, in dev) before the renderer finishes starting.
      if (disposed) {
        renderer.destroy()
        return
      }
      const controller = new InputController({
        bindings: latestBindings.current,
        camera: createCamera({ width: map.width, height: map.height }, renderer.viewSize()),
        home: { x: capital.center[0], y: capital.center[1] },
      })
      const detach = attachInput(controller, host)
      /** Every counter's box for the camera now. */
      const layoutNow = () =>
        counterLayout(
          latest.current.counters.map((c) => ({ id: c.id, at: c.at, width: counterWidth(c) })),
          controller.camera,
        )
      // The MODE check is replaced at build time, so production bundles drop the hook entirely.
      const removeHook =
        import.meta.env.MODE === 'e2e'
          ? installE2EHook({
              camera: () => {
                const { zoom, centerX, centerY } = controller.camera
                return { zoom, centerX, centerY }
              },
              hoveredProvince: () => hovered,
              counterAt: (id) => {
                const box = layoutNow().find((c) => c.id === id)
                if (!box) return null
                const rect = host.getBoundingClientRect()
                return {
                  x: rect.left + box.x + box.width / 2,
                  y: rect.top + box.y + box.height / 2,
                }
              },
              provinceCentre: (key) => {
                const province = map.provinces.find((p) => p.key === key)
                if (!province) return null
                const at = worldToScreen(controller.camera, province.center[0], province.center[1])
                const rect = host.getBoundingClientRect()
                return { x: rect.left + at.x, y: rect.top + at.y }
              },
            })
          : () => {}

      // Hover only while the pointer is over the map itself, not over a panel on top of it.
      // The cursor may already be over the map: pointerenter fired before this listener existed.
      let overMap = host.matches(':hover')
      let hovered: number | null = null
      const onEnter = () => (overMap = true)
      const onLeave = () => (overMap = false)
      host.addEventListener('pointerenter', onEnter)
      host.addEventListener('pointerleave', onLeave)

      /** The province under a point in window coordinates, or null outside the map view or the map. */
      const pickWindow = (x: number, y: number): number | null => {
        const rect = host.getBoundingClientRect()
        const viewX = x - rect.left
        const viewY = y - rect.top
        if (viewX < 0 || viewY < 0 || viewX >= rect.width || viewY >= rect.height) return null
        return pickAt(map, controller.camera, viewX, viewY)
      }

      const offAction = controller.onAction((action) => latest.current.onAction(action))
      /** The counter (army or battle) under a point in window coordinates, or undefined. */
      const counterWindow = (x: number, y: number): MapCounter | undefined => {
        const rect = host.getBoundingClientRect()
        const id = counterAt(layoutNow(), x - rect.left, y - rect.top)
        return id === null ? undefined : latest.current.counters.find((c) => c.id === id)
      }

      /** The hovered counter and the window point under its box, as last reported. */
      let hoveredCounter: { id: string; x: number; y: number } | null = null
      const reportHover = (cursor: Point | null) => {
        const rect = host.getBoundingClientRect()
        const layout = layoutNow()
        const id = cursor ? counterAt(layout, cursor.x - rect.left, cursor.y - rect.top) : null
        const box = id === null ? undefined : layout.find((c) => c.id === id)
        const next = box
          ? { id: box.id, x: rect.left + box.x, y: rect.top + box.y + box.height + 4 }
          : null
        if (
          next?.id === hoveredCounter?.id &&
          next?.x === hoveredCounter?.x &&
          next?.y === hoveredCounter?.y
        )
          return
        hoveredCounter = next
        latest.current.onCounterHover(next?.id ?? null, next ? { x: next.x, y: next.y } : null)
      }
      /** The zone last reported to `onZoneHover`, with the point it was reported at. */
      let hoveredZone: { id: number; x: number; y: number } | null = null
      const reportZone = (cursor: Point | null, province: number | null) => {
        const next =
          cursor &&
          province !== null &&
          hoveredCounter === null &&
          latest.current.mapMode === 'navalDominance'
            ? { id: province, x: cursor.x + 12, y: cursor.y + 16 }
            : null
        if (
          next?.id === hoveredZone?.id &&
          next?.x === hoveredZone?.x &&
          next?.y === hoveredZone?.y
        )
          return
        hoveredZone = next
        latest.current.onZoneHover(next?.id ?? null, next ? { x: next.x, y: next.y } : null)
      }

      const offClick = controller.onClick((x, y) => {
        const counter = counterWindow(x, y)
        if (counter) {
          if (counter.kind === 'battle') latest.current.onBattleClick(counter.id)
          else if (counter.kind === 'fleet') latest.current.onFleetClick(counter.id)
          else if (counter.kind === 'navalBattle') latest.current.onNavalBattleClick(counter.id)
          else latest.current.onArmyClick(counter.id)
          return
        }
        const picked = pickWindow(x, y)
        if (picked !== null) {
          const rect = host.getBoundingClientRect()
          lastClick.current = screenToWorld(controller.camera, x - rect.left, y - rect.top)
        }
        latest.current.onProvinceClick(picked)
      })
      const offRightClick = controller.onRightClick((x, y, shift) =>
        latest.current.onRightClick(pickWindow(x, y), shift),
      )

      renderer.setOwners(latest.current.owners)
      renderer.setOccupied(latest.current.occupied)
      renderer.setStability(latest.current.stability)
      renderer.setRelations(latest.current.relations.values, latest.current.relations.player)
      renderer.setDominance(latest.current.dominance.values, latest.current.dominance.player)
      renderer.setLegitimacy(latest.current.legitimacy)
      renderer.setTradeRoutes(latest.current.trade.lines, latest.current.trade.domestic)
      renderer.setMapMode(latest.current.mapMode)
      renderer.setSelection(latest.current.selectedProvinceId)
      renderer.setPicked(latest.current.picked)
      renderer.setPeace(latest.current.peace)
      renderer.setCounters(latest.current.counters)
      const firstPath = latest.current.path
      renderer.setPath(firstPath?.points ?? null, firstPath?.daysText ?? '')
      controller.setBlocked(latest.current.inputBlocked)
      controller.setCover(latest.current.cover.left, latest.current.cover.right, null)
      coverLeft.current = latest.current.cover.left
      live.current = { renderer, controller }

      renderer.onFrame((dt) => {
        renderer.setCamera(controller.update(dt))
        const cursor = overMap && !controller.blocked ? controller.cursor : null
        hovered = cursor ? pickWindow(cursor.x, cursor.y) : null
        renderer.setHover(latest.current.highlightProvinceId ?? hovered)
        reportHover(cursor)
        reportZone(cursor, hovered)
      })

      teardown = () => {
        live.current = null
        host.removeEventListener('pointerenter', onEnter)
        host.removeEventListener('pointerleave', onLeave)
        removeHook()
        offAction()
        offClick()
        offRightClick()
        detach()
        renderer.destroy()
      }
    })

    return () => {
      disposed = true
      teardown()
    }
  }, [])

  useEffect(() => live.current?.controller.setBindings(bindings), [bindings])
  useEffect(() => live.current?.renderer.setMapMode(mapMode), [mapMode])
  useEffect(() => live.current?.renderer.setStability(stability), [stability])
  useEffect(() => live.current?.renderer.setLegitimacy(legitimacy), [legitimacy])
  useEffect(() => live.current?.renderer.setOwners(owners), [owners])
  useEffect(() => live.current?.renderer.setOccupied(occupied), [occupied])
  useEffect(
    () => live.current?.renderer.setRelations(relations.values, relations.player),
    [relations],
  )
  useEffect(
    () => live.current?.renderer.setDominance(dominance.values, dominance.player),
    [dominance],
  )
  useEffect(() => live.current?.renderer.setTradeRoutes(trade.lines, trade.domestic), [trade])
  useEffect(() => live.current?.renderer.setSelection(selectedProvinceId), [selectedProvinceId])
  useEffect(() => live.current?.renderer.setPicked(picked), [picked])
  useEffect(() => live.current?.renderer.setPeace(peace), [peace])
  useEffect(() => live.current?.renderer.setCounters(counters), [counters])
  useEffect(
    () => live.current?.renderer.setPath(path?.points ?? null, path?.daysText ?? ''),
    [path],
  )
  useEffect(() => live.current?.controller.setBlocked(inputBlocked), [inputBlocked])
  useEffect(() => {
    const controller = live.current?.controller
    if (!controller) return
    // A province panel opening (the left cover growing) slides the clicked point out from under it.
    const reveal = cover.left > coverLeft.current ? lastClick.current : null
    coverLeft.current = cover.left
    controller.setCover(cover.left, cover.right, reveal)
    // The province panel a focus opened has just covered part of the view: centre again on what's left.
    const f = focused.current
    if (f && performance.now() - f.at < FOCUS_COVER_MS) controller.focusOn(f.point)
  }, [cover])
  useEffect(() => {
    if (focus === null) return
    const province = latest.current.map.provinces.find((p) => p.id === focus.provinceId)
    if (!province) return
    const point = { x: province.center[0], y: province.center[1] }
    focused.current = { point, at: performance.now() }
    lastClick.current = null
    live.current?.controller.focusOn(point)
  }, [focus])

  return <div ref={hostRef} className="map-view" />
}
