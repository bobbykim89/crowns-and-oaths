import type { ActionId } from '../data/key-bindings'
import type { Camera } from '../input/camera'

interface DebugOverlayProps {
  camera: Camera | null
  lastAction: ActionId | null
}

/** Temporary Phase 1b readout of the camera and the last action. PR 1d replaces it with the real layout. */
export function DebugOverlay({ camera, lastAction }: DebugOverlayProps) {
  return (
    <div className="debug-overlay">
      <h1>Crowns and Oaths</h1>
      <p data-testid="camera-readout">
        {camera
          ? `Zoom ${camera.zoom.toFixed(2)} · Center ${Math.round(camera.centerX)}, ${Math.round(camera.centerY)}`
          : 'Starting…'}
      </p>
      <p>
        Last action: <span data-testid="last-action">{lastAction ?? 'none'}</span>
      </p>
      <p>Debug view (Phase 1b). The real layout arrives in PR 1d.</p>
    </div>
  )
}
