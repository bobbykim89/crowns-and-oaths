import { useState, type ComponentType } from 'react'
import type { GameWindowApi } from '../app/window-api'
import type { GameContent } from '../data/content/load-content'
import type { GameState } from '../sim'
import { App } from './App'
import { ContentProvider } from './content-context'
import type { MapViewProps } from './MapView'
import { FactionSelect } from './FactionSelect'
import { MapView } from './MapView'
import { SummaryScreen } from './SummaryScreen'
import { TitleScreen } from './TitleScreen'
import type { FrameSource } from './use-game-clock'

export interface ShellProps {
  windowApi: GameWindowApi
  content: GameContent
  /** The map component; tests swap in a stub, since PixiJS needs a real browser. */
  MapComponent?: ComponentType<MapViewProps>
  /** What drives the clock; tests drive it by hand. */
  frames?: FrameSource
}

/** Which screen shows: the title, faction select, a game from its start, or a game's summary at its end. */
export type Screen =
  | { kind: 'title' }
  | { kind: 'select' }
  | { kind: 'game'; start: GameState }
  | { kind: 'summary'; game: GameState; fallen: boolean }

/**
 * The screens around a game: the title, faction select, and the game itself. Each game mounts a fresh App, so nothing of the
 * last one (its panels, its menu, its clock) carries over.
 */
export function Shell({ windowApi, content, MapComponent = MapView, frames }: ShellProps) {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' })
  // A new number for each game, as the App's key.
  const [games, setGames] = useState(0)

  const play = (start: GameState) => {
    setGames((n) => n + 1)
    setScreen({ kind: 'game', start })
  }

  if (screen.kind === 'game') {
    return (
      <App
        key={games}
        windowApi={windowApi}
        content={content}
        MapComponent={MapComponent}
        frames={frames}
        startGame={screen.start}
        onExitToTitle={() => setScreen({ kind: 'title' })}
        onCampaignEnd={(game, fallen) => setScreen({ kind: 'summary', game, fallen })}
      />
    )
  }
  return (
    <ContentProvider content={content}>
      {screen.kind === 'summary' ? (
        <SummaryScreen game={screen.game} onBack={() => setScreen({ kind: 'title' })} />
      ) : screen.kind === 'select' ? (
        <FactionSelect
          content={content}
          MapComponent={MapComponent}
          onPlay={play}
          onBack={() => setScreen({ kind: 'title' })}
        />
      ) : (
        <TitleScreen
          onNewGame={() => setScreen({ kind: 'select' })}
          onQuit={() => windowApi.quit()}
        />
      )}
    </ContentProvider>
  )
}
