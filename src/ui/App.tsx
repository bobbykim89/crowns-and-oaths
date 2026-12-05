import { useCallback, useMemo, useReducer, useRef, useState, type ComponentType } from 'react'
import type { GameWindowApi } from '../app/window-api'
import type { GameContent } from '../data/content/load-content'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import { buildLibrary } from '../wiki/library'
import { createWiki } from '../wiki/search'
import { BottomBar } from './BottomBar'
import { provinceEconomyView, topBarView } from './economy-view'
import { ContentProvider } from './content-context'
import { GameMenu } from './GameMenu'
import { useMapCover } from './map-cover'
import { MapView, type MapViewProps } from './MapView'
import { ProvincePanel } from './ProvincePanel'
import { advisorsView } from './advisors-view'
import { GovernmentPanel } from './GovernmentPanel'
import { SidePanel } from './SidePanel'
import {
  governmentView,
  stabilityShades,
  stabilitySignature,
  stabilityView,
} from './stability-view'
import { TopBar } from './TopBar'
import { createInitialUiState, uiReducer } from './ui-state'
import { animationFrames, useGameClock, usePageVisible, type FrameSource } from './use-game-clock'
import { WikiLinksProvider, type WikiLinks } from './wiki-link'
import { WikiPanel } from './wiki/WikiPanel'

export interface AppProps {
  /** Window commands from the preload. */
  windowApi: GameWindowApi
  /** The loaded content pack: the map, rules, text and wiki. */
  content: GameContent
  /** The map component; tests swap in a stub, since PixiJS needs a real browser. */
  MapComponent?: ComponentType<MapViewProps>
  /** The new game's dice seed. Defaults to a random one; tests pass a fixed seed. */
  seed?: number
  /** What drives the clock. Defaults to the browser's animation frames; tests drive it by hand. */
  frames?: FrameSource
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!

/** The main screen: top bar, map with its panels, bottom bar, and the game menu over everything. */
export function App({
  windowApi,
  content,
  MapComponent = MapView,
  seed,
  frames = animationFrames,
}: AppProps) {
  const { map } = content
  const [state, dispatch] = useReducer(uiReducer, content.wiki.start, createInitialUiState)
  const wiki = useMemo(
    () =>
      createWiki(
        buildLibrary(content.wiki.sources, content.wiki.topics),
        defaultKeyBindings,
        content,
      ),
    [content],
  )
  const [gameSeed] = useState(() => seed ?? randomSeed())
  const pageVisible = usePageVisible()
  // Time passes only while the player can see and act: unpaused, no game menu, window not hidden.
  const { date, game, apply } = useGameClock({
    rules: content.rules,
    speeds: content.speeds,
    text: content.text,
    seed: gameSeed,
    running: !state.paused && !state.menuOpen && pageVisible,
    speed: state.speed,
    frames,
  })
  const stats = useMemo(
    () => topBarView(game, content.rules, content.defaultCountry, content.text),
    [game, content],
  )
  const stability = useMemo(
    () => stabilityView(game, content.rules, content.defaultCountry, content.text),
    [game, content],
  )
  // The map's stability shades change only on a 1st or when a building stands: keyed on what they read.
  const provinceIds = useMemo(() => new Map(map.provinces.map((p) => [p.key, p.id])), [map])
  const shadesKey = stabilitySignature(game)
  const gameRef = useRef(game)
  gameRef.current = game
  const shades = useMemo(
    () => stabilityShades(gameRef.current, content.rules, provinceIds),
    // The signature stands for the game here.
    [shadesKey, content, provinceIds],
  )
  const wikiLinks = useMemo<WikiLinks>(
    () => ({
      title: (articleId) => wiki.library.articles.get(articleId)?.title ?? articleId,
      open: (articleId) => dispatch({ type: 'wikiOpen', articleId }),
    }),
    [wiki],
  )
  const stateRef = useRef(state)
  stateRef.current = state
  const mapAreaRef = useRef<HTMLElement>(null)
  const mapCover = useMapCover(mapAreaRef)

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
  const selectedKey = selected?.key ?? null
  const selectedEconomy = useMemo(
    () =>
      selectedKey === null
        ? null
        : provinceEconomyView(
            game,
            content.rules,
            selectedKey,
            content.text,
            content.defaultCountry,
          ),
    [game, content, selectedKey],
  )
  return (
    <ContentProvider content={content}>
      <WikiLinksProvider value={wikiLinks}>
        <div className="app">
          {/* inert while the menu is open: nothing behind it can be clicked or focused */}
          <div className="screen" inert={state.menuOpen} data-tooltip-layer>
            <TopBar
              state={state}
              date={date}
              stats={stats}
              stability={stability}
              onAction={handleAction}
            />
            <main className="map-area" ref={mapAreaRef}>
              <MapComponent
                map={map}
                mapMode={state.mapMode}
                stability={shades}
                selectedProvinceId={state.selectedProvinceId}
                inputBlocked={state.menuOpen}
                cover={mapCover}
                onAction={handleAction}
                onProvinceClick={handleProvinceClick}
              />
              {selected && (
                <ProvincePanel
                  province={selected}
                  countries={map.countries}
                  economy={selectedEconomy}
                  onClose={() => handleProvinceClick(null)}
                  onCommand={(command) => apply(content.defaultCountry, command)}
                />
              )}
              {state.openPanel === 'wiki' ? (
                <WikiPanel
                  wiki={wiki}
                  nav={state.wiki}
                  bindings={defaultKeyBindings}
                  onOpen={(articleId) => dispatch({ type: 'wikiOpen', articleId })}
                  onBack={() => dispatch({ type: 'wikiBack' })}
                  onClose={() => handleAction('panel.wiki')}
                />
              ) : state.openPanel === 'government' ? (
                <GovernmentPanel
                  view={governmentView(
                    game,
                    content.rules,
                    content.defaultCountry,
                    content.text,
                    (key) => map.provinces.find((p) => p.key === key)?.name ?? key,
                  )}
                  advisors={advisorsView(game, content.rules, content.defaultCountry, content.text)}
                  onCommand={(command) => apply(content.defaultCountry, command)}
                  onSelectProvince={(key) => {
                    const province = map.provinces.find((p) => p.key === key)
                    if (province) handleProvinceClick(province.id)
                  }}
                  onClose={() => handleAction('panel.government')}
                />
              ) : (
                state.openPanel && <SidePanel panel={state.openPanel} onAction={handleAction} />
              )}
            </main>
            <BottomBar state={state} onAction={handleAction} />
          </div>
          {state.menuOpen && <GameMenu onAction={handleAction} onExit={() => windowApi.quit()} />}
        </div>
      </WikiLinksProvider>
    </ContentProvider>
  )
}
