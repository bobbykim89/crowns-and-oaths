import { useState } from 'react'
import type { ActionId } from '../data/key-bindings'
import type { Camera } from '../input/camera'
import { DebugOverlay } from './DebugOverlay'
import { MapView } from './MapView'

export function App() {
  const [camera, setCamera] = useState<Camera | null>(null)
  const [lastAction, setLastAction] = useState<ActionId | null>(null)
  return (
    <main className="app">
      <MapView onAction={setLastAction} onCamera={setCamera} />
      <DebugOverlay camera={camera} lastAction={lastAction} />
    </main>
  )
}
