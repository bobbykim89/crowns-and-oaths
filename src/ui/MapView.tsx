import { useEffect, useRef } from 'react'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import { attachInput } from '../input/attach-dom'
import { createCamera, type Camera } from '../input/camera'
import { InputController } from '../input/controller'
import { createMapRenderer } from '../render/map-renderer'

// Phase 1b debug map. PR 1c replaces these with the placeholder map file and its capital.
const MAP_SIZE = { width: 4096, height: 2048 }
const HOME = { x: 1024, y: 512 }
const CAMERA_REPORT_SECONDS = 0.1

interface MapViewProps {
  onAction: (action: ActionId) => void
  onCamera: (camera: Camera) => void
}

/** The map canvas, with the camera and input wired up. */
export function MapView({ onAction, onCamera }: MapViewProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  // Callbacks go through refs so the map isn't rebuilt when the parent re-renders.
  const onActionRef = useRef(onAction)
  const onCameraRef = useRef(onCamera)
  onActionRef.current = onAction
  onCameraRef.current = onCamera

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let teardown = () => {}

    void createMapRenderer(host, MAP_SIZE, HOME).then((renderer) => {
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
      const unsubscribe = controller.onAction((action) => onActionRef.current(action))

      let sinceReport = CAMERA_REPORT_SECONDS
      renderer.onFrame((dt) => {
        const camera = controller.update(dt)
        renderer.setCamera(camera)
        sinceReport += dt
        if (sinceReport >= CAMERA_REPORT_SECONDS) {
          sinceReport = 0
          onCameraRef.current(camera)
        }
      })

      teardown = () => {
        unsubscribe()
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
