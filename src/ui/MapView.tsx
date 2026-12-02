import { useEffect, useRef } from 'react'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import type { Province } from '../data/map-schema'
import { placeholderMap } from '../data/placeholder-map'
import { attachInput } from '../input/attach-dom'
import { createCamera, type Camera } from '../input/camera'
import { InputController } from '../input/controller'
import { pickAt, polygonCentroid, ProvincePicker } from '../input/picking'
import type { MapModeId } from '../render/map-modes'
import { createMapRenderer } from '../render/map-renderer'
import { installE2EHook } from './e2e-hook'

const MAP = placeholderMap
const MAP_SIZE = { width: MAP.width, height: MAP.height }
const PROVINCES = new Map(MAP.provinces.map((p) => [p.id, p]))
// parseMap has already checked that the capital exists and is land.
const HOME = polygonCentroid(PROVINCES.get(MAP.capitalProvinceId)!.polygon)
const PICKER = new ProvincePicker(MAP.provinces)
const CAMERA_REPORT_SECONDS = 0.1

const MAP_MODE_ACTIONS: Partial<Record<ActionId, MapModeId>> = {
  'mapMode.political': 'political',
  'mapMode.terrain': 'terrain',
}

interface MapViewProps {
  onAction: (action: ActionId) => void
  onCamera: (camera: Camera) => void
  onSelect: (province: Province | null) => void
  onMapMode: (mode: MapModeId) => void
}

/** The map canvas, with the camera, input, picking and map modes wired up. */
export function MapView({ onAction, onCamera, onSelect, onMapMode }: MapViewProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  // Callbacks go through refs so the map isn't rebuilt when the parent re-renders.
  const callbacks = useRef({ onAction, onCamera, onSelect, onMapMode })
  callbacks.current = { onAction, onCamera, onSelect, onMapMode }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let teardown = () => {}

    void createMapRenderer(host, MAP).then((renderer) => {
      // React may unmount (StrictMode does, in dev) before the renderer finishes starting.
      if (disposed) {
        renderer.destroy()
        return
      }
      const controller = new InputController({
        bindings: defaultKeyBindings,
        camera: createCamera(MAP_SIZE, renderer.viewSize()),
        home: HOME,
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
            })
          : () => {}

      /** The province under a point in window coordinates, or null outside the map view or the map. */
      const pickWindow = (x: number, y: number): number | null => {
        const rect = host.getBoundingClientRect()
        const viewX = x - rect.left
        const viewY = y - rect.top
        if (viewX < 0 || viewY < 0 || viewX >= rect.width || viewY >= rect.height) return null
        return pickAt(PICKER, controller.camera, viewX, viewY)
      }

      const offAction = controller.onAction((action) => {
        callbacks.current.onAction(action)
        const mode = MAP_MODE_ACTIONS[action]
        if (mode) {
          renderer.setMapMode(mode)
          callbacks.current.onMapMode(mode)
        }
      })
      const offClick = controller.onClick((x, y) => {
        const id = pickWindow(x, y)
        renderer.setSelection(id)
        callbacks.current.onSelect(id === null ? null : (PROVINCES.get(id) ?? null))
      })

      let sinceReport = CAMERA_REPORT_SECONDS
      renderer.onFrame((dt) => {
        const camera = controller.update(dt)
        renderer.setCamera(camera)
        const cursor = controller.cursor
        renderer.setHover(cursor ? pickWindow(cursor.x, cursor.y) : null)
        sinceReport += dt
        if (sinceReport >= CAMERA_REPORT_SECONDS) {
          sinceReport = 0
          callbacks.current.onCamera(camera)
        }
      })

      teardown = () => {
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

  return <div ref={hostRef} className="map-view" />
}
