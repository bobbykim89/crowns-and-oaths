import { useEffect, useRef } from 'react'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import type { GameMap } from '../data/content/game-map'
import { attachInput } from '../input/attach-dom'
import { createCamera, screenToWorld, worldToScreen, type Point } from '../input/camera'
import { InputController } from '../input/controller'
import { pickAt } from '../input/picking'
import { counterAt, counterLayout } from '../render/army-counters'
import type { MapModeId, RelationShades, StabilityShade } from '../render/map-modes'
import { createMapRenderer, type MapCounter, type MapRenderer } from '../render/map-renderer'
import { installE2EHook } from './e2e-hook'
import type { MapCover } from './map-cover'

/** The trade routes mode's lines and domestic provinces. */
export interface MapTrade {
  lines: readonly { from: Point; to: Point; active: boolean }[]
  domestic: ReadonlySet<number>
}

/** The selected army's planned path, through each province's centre, and its days. */
export interface MapPath {
  points: readonly Point[]
  daysText: string
}

export interface MapViewProps {
  /** Read once, when the map starts. */
  map: GameMap
  mapMode: MapModeId
  /** Each owned land province's local stability, by province ID, for the stability mode. */
  stability: ReadonlyMap<number, StabilityShade>
  /** Every other country's relationship with the player, for the relationship mode. */
  relations: RelationShades
  /** The player's trade routes, capital to capital, and provinces with a domestic route by ID. */
  trade: MapTrade
  selectedProvinceId: number | null
  /** True while the game menu is open: the map ignores everything but Esc. */
  inputBlocked: boolean
  /** How much of the view the open panels cover; the map can scroll out from under them. */
  cover: MapCover
  /** Every action from the keyboard. */
  onAction: (action: ActionId) => void
  /** Every army's counter, at its province's centre. */
  counters: readonly MapCounter[]
  /** The selected army's planned path, or null. */
  path: MapPath | null
  /** A left click on the map: the province under it, or null outside the map rectangle. */
  onProvinceClick: (provinceId: number | null) => void
  /** A left click on a counter: its army. A counter takes the click before the province under it. */
  onArmyClick: (army: string) => void
  /** A right click (released without dragging): the province under it, or null outside the map. */
  onRightClick: (provinceId: number | null) => void
  /**
   * The counter under the mouse changed, or moved with the camera: its army and the window point just under
   * its box, or (null, null) when the mouse leaves every counter.
   */
  onArmyHover: (army: string | null, at: Point | null) => void
}

/** The map canvas, with the camera, input and picking. Its look follows the props. */
export function MapView(props: MapViewProps) {
  const { mapMode, stability, relations, trade, selectedProvinceId, inputBlocked, cover } = props
  const { counters, path } = props
  const hostRef = useRef<HTMLDivElement>(null)
  // The map starts once; later props reach it through these refs, so it's never rebuilt.
  const latest = useRef(props)
  latest.current = props
  const live = useRef<{ renderer: MapRenderer; controller: InputController } | null>(null)
  /** The world point of the last click that hit a province: revealed if the province panel opens over it. */
  const lastClick = useRef<Point | null>(null)
  /** The left cover the controller last heard. */
  const coverLeft = useRef(0)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const { map } = latest.current
    // The loader has already checked that the capital exists, is land, and is owned by its country.
    const capital = map.provinces.find((p) => p.id === map.capitalProvinceId)!
    let disposed = false
    let teardown = () => {}

    void createMapRenderer(host, map).then((renderer) => {
      // React may unmount (StrictMode does, in dev) before the renderer finishes starting.
      if (disposed) {
        renderer.destroy()
        return
      }
      const controller = new InputController({
        bindings: defaultKeyBindings,
        camera: createCamera({ width: map.width, height: map.height }, renderer.viewSize()),
        home: { x: capital.center[0], y: capital.center[1] },
      })
      const detach = attachInput(controller, host)
      // The MODE check is replaced at build time, so production bundles drop the hook entirely.
      const removeHook =
        import.meta.env.MODE === 'e2e'
          ? installE2EHook({
              camera: () => {
                const { zoom, centerX, centerY } = controller.camera
                return { zoom, centerX, centerY }
              },
              hoveredProvince: () => hovered,
              counterAt: (army) => {
                const box = counterLayout(latest.current.counters, controller.camera).find(
                  (c) => c.army === army,
                )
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
      /** The army whose counter is under a point in window coordinates, or null. */
      const counterWindow = (x: number, y: number): string | null => {
        const rect = host.getBoundingClientRect()
        const layout = counterLayout(latest.current.counters, controller.camera)
        return counterAt(layout, x - rect.left, y - rect.top)
      }

      /** The hovered counter and the window point under its box, as last reported. */
      let hoveredArmy: { army: string; x: number; y: number } | null = null
      const reportHover = (cursor: Point | null) => {
        const rect = host.getBoundingClientRect()
        const layout = counterLayout(latest.current.counters, controller.camera)
        const army = cursor ? counterAt(layout, cursor.x - rect.left, cursor.y - rect.top) : null
        const box = army === null ? undefined : layout.find((c) => c.army === army)
        const next = box
          ? { army: box.army, x: rect.left + box.x, y: rect.top + box.y + box.height + 4 }
          : null
        if (
          next?.army === hoveredArmy?.army &&
          next?.x === hoveredArmy?.x &&
          next?.y === hoveredArmy?.y
        )
          return
        hoveredArmy = next
        latest.current.onArmyHover(next?.army ?? null, next ? { x: next.x, y: next.y } : null)
      }

      const offClick = controller.onClick((x, y) => {
        const army = counterWindow(x, y)
        if (army !== null) {
          latest.current.onArmyClick(army)
          return
        }
        const picked = pickWindow(x, y)
        if (picked !== null) {
          const rect = host.getBoundingClientRect()
          lastClick.current = screenToWorld(controller.camera, x - rect.left, y - rect.top)
        }
        latest.current.onProvinceClick(picked)
      })
      const offRightClick = controller.onRightClick((x, y) =>
        latest.current.onRightClick(pickWindow(x, y)),
      )

      renderer.setStability(latest.current.stability)
      renderer.setRelations(latest.current.relations.values, latest.current.relations.player)
      renderer.setTradeRoutes(latest.current.trade.lines, latest.current.trade.domestic)
      renderer.setMapMode(latest.current.mapMode)
      renderer.setSelection(latest.current.selectedProvinceId)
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
        renderer.setHover(hovered)
        reportHover(cursor)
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

  useEffect(() => live.current?.renderer.setMapMode(mapMode), [mapMode])
  useEffect(() => live.current?.renderer.setStability(stability), [stability])
  useEffect(
    () => live.current?.renderer.setRelations(relations.values, relations.player),
    [relations],
  )
  useEffect(() => live.current?.renderer.setTradeRoutes(trade.lines, trade.domestic), [trade])
  useEffect(() => live.current?.renderer.setSelection(selectedProvinceId), [selectedProvinceId])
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
  }, [cover])

  return <div ref={hostRef} className="map-view" />
}
