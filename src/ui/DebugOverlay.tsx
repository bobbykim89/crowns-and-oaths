import type { ActionId } from '../data/key-bindings'
import type { Province, Realm } from '../data/map-schema'
import type { Camera } from '../input/camera'
import type { MapModeId } from '../render/map-modes'

interface DebugOverlayProps {
  camera: Camera | null
  lastAction: ActionId | null
  mapMode: MapModeId
  selected: Province | null
  realms: readonly Realm[]
}

/** Temporary readout of the camera, input and selection. PR 1d replaces it with the real layout. */
export function DebugOverlay({ camera, lastAction, mapMode, selected, realms }: DebugOverlayProps) {
  const owner = selected?.owner ? realms.find((r) => r.id === selected.owner)?.name : undefined
  const ownerText = selected?.kind === 'sea' ? 'Sea zone' : (owner ?? 'Unowned')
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
      <p>
        Map mode: <span data-testid="map-mode">{mapMode}</span> (F1 political, F2 terrain)
      </p>
      <p>
        Selected: <span data-testid="selected-province">{selected?.name ?? 'none'}</span>
        {selected && ` · #${selected.id} · ${selected.terrain} · ${ownerText}`}
      </p>
      <p>Debug view (Phase 1c). The real layout arrives in PR 1d.</p>
    </div>
  )
}
