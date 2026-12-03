import { useEffect, useRef } from 'react'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import type { GameMap } from '../data/content/game-map'
import { attachInput } from '../input/attach-dom'
import { createCamera } from '../input/camera'
import { InputController } from '../input/controller'
import { ringCentroid } from '../data/map/geometry'
import { pickAt, ProvincePicker } from '../input/picking'
import type { MapModeId } from '../render/map-modes'
import { createMapRenderer, type MapRenderer } from '../render/map-renderer'
import { installE2EHook } from './e2e-hook'

export interface MapViewProps {
  /** Read once, when the map starts. */
  map: GameMap
  mapMode: MapModeId
  selectedProvinceId: number | null
  /** True while the game menu is open: the map ignores everything but Esc. */
  inputBlocked: boolean
  /** Every action from the keyboard. */
  onAction: (action: ActionId) => void
  /** A left click on the map: the province under it, or null outside the map rectangle. */
  onProvinceClick: (provinceId: number | null) => void
}

/** The map canvas, with the camera, input and picking. Its look follows the props. */
export function MapView(props: MapViewProps) {
  const { mapMode, selectedProvinceId, inputBlocked } = props
  const hostRef = useRef<HTMLDivElement>(null)
  // The map starts once; later props reach it through these refs, so it's never rebuilt.
  const latest = useRef(props)
  latest.current = props
  const live = useRef<{ renderer: MapRenderer; controller: InputController } | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const { map } = latest.current
    const picker = new ProvincePicker(map.provinces)
    // parseMap has already checked that the capital exists and is land.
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
        home: ringCentroid(capital.polygon),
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
        return pickAt(picker, controller.camera, viewX, viewY)
      }

      const offAction = controller.onAction((action) => latest.current.onAction(action))
      const offClick = controller.onClick((x, y) =>
        latest.current.onProvinceClick(pickWindow(x, y)),
      )

      renderer.setMapMode(latest.current.mapMode)
      renderer.setSelection(latest.current.selectedProvinceId)
      controller.setBlocked(latest.current.inputBlocked)
      live.current = { renderer, controller }

      renderer.onFrame((dt) => {
        renderer.setCamera(controller.update(dt))
        const cursor = overMap && !controller.blocked ? controller.cursor : null
        hovered = cursor ? pickWindow(cursor.x, cursor.y) : null
        renderer.setHover(hovered)
      })

      teardown = () => {
        live.current = null
        host.removeEventListener('pointerenter', onEnter)
        host.removeEventListener('pointerleave', onLeave)
        removeHook()
        offAction()
        offClick()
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
  useEffect(() => live.current?.renderer.setSelection(selectedProvinceId), [selectedProvinceId])
  useEffect(() => live.current?.controller.setBlocked(inputBlocked), [inputBlocked])

  return <div ref={hostRef} className="map-view" />
}
