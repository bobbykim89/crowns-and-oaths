import { useCallback, useReducer, useRef, type ComponentType } from 'react'
import type { GameWindowApi } from '../app/window-api'
import type { ActionId } from '../data/key-bindings'
import type { GameMap } from '../data/map-schema'
import { placeholderMap } from '../data/placeholder-map'
import { BottomBar } from './BottomBar'
import { GameMenu } from './GameMenu'
import { MapView, type MapViewProps } from './MapView'
import { ProvincePanel } from './ProvincePanel'
import { SidePanel } from './SidePanel'
import { TopBar } from './TopBar'
import { initialUiState, uiReducer } from './ui-state'

interface AppProps {
  /** Window commands from the preload. */
  windowApi: GameWindowApi
  map?: GameMap
  /** The map component; tests swap in a stub, since PixiJS needs a real browser. */
  MapComponent?: ComponentType<MapViewProps>
}

/** The main screen: top bar, map with its panels, bottom bar, and the game menu over everything. */
export function App({ windowApi, map = placeholderMap, MapComponent = MapView }: AppProps) {
  const [state, dispatch] = useReducer(uiReducer, initialUiState)
  const stateRef = useRef(state)
  stateRef.current = state

  // The one entry point for actions, from the keyboard and from every button alike.
  const handleAction = useCallback(
    (action: ActionId) => {
      if (action === 'window.fullscreen' && !stateRef.current.menuOpen) windowApi.toggleFullscreen()
      dispatch({ type: 'action', action })
    },
    [windowApi],
  )
  const handleProvinceClick = useCallback(
    (provinceId: number | null) => dispatch({ type: 'select', provinceId }),
    [],
  )

  const selected = map.provinces.find((p) => p.id === state.selectedProvinceId) ?? null
  return (
    <div className="app">
      {/* inert while the menu is open: nothing behind it can be clicked or focused */}
      <div className="screen" inert={state.menuOpen}>
        <TopBar state={state} onAction={handleAction} />
        <main className="map-area">
          <MapComponent
            map={map}
            mapMode={state.mapMode}
            selectedProvinceId={state.selectedProvinceId}
            inputBlocked={state.menuOpen}
            onAction={handleAction}
            onProvinceClick={handleProvinceClick}
          />
          {selected && (
            <ProvincePanel
              province={selected}
              realms={map.realms}
              onClose={() => handleProvinceClick(null)}
            />
          )}
          {state.openPanel && <SidePanel panel={state.openPanel} onAction={handleAction} />}
        </main>
        <BottomBar state={state} onAction={handleAction} />
      </div>
      {state.menuOpen && <GameMenu onAction={handleAction} onExit={() => windowApi.quit()} />}
    </div>
  )
}
