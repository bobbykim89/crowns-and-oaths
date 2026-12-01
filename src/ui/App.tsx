import { useState } from 'react'
import type { ActionId } from '../data/key-bindings'
import type { Province } from '../data/map-schema'
import { placeholderMap } from '../data/placeholder-map'
import type { Camera } from '../input/camera'
import type { MapModeId } from '../render/map-modes'
import { DebugOverlay } from './DebugOverlay'
import { MapView } from './MapView'

export function App() {
  const [camera, setCamera] = useState<Camera | null>(null)
  const [lastAction, setLastAction] = useState<ActionId | null>(null)
  const [mapMode, setMapMode] = useState<MapModeId>('political')
  const [selected, setSelected] = useState<Province | null>(null)
  return (
    <main className="app">
      <MapView
        onAction={setLastAction}
        onCamera={setCamera}
        onSelect={setSelected}
        onMapMode={setMapMode}
      />
      <DebugOverlay
        camera={camera}
        lastAction={lastAction}
        mapMode={mapMode}
        selected={selected}
        realms={placeholderMap.realms}
      />
    </main>
  )
}
