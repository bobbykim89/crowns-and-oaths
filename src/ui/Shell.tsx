import { useState, type ComponentType } from 'react'
import type { GameWindowApi } from '../app/window-api'
import type { GameContent } from '../data/content/load-content'
import { newGame, type GameState } from '../sim'
import { App } from './App'
import { ContentProvider } from './content-context'
import { aiAtStart, e2eRules } from './e2e-hook'
import type { MapViewProps } from './MapView'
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

/** Which screen shows: the title, or a game from its start. */
export type Screen = { kind: 'title' } | { kind: 'game'; start: GameState }

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!

/**
 * The screens around a game: the title, and the game itself. Each game mounts a fresh App, so nothing of the
 * last one (its panels, its menu, its clock) carries over.
 */
export function Shell({ windowApi, content, MapComponent, frames }: ShellProps) {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' })
  // A new number for each game, as the App's key.
  const [games, setGames] = useState(0)

  const startGame = (player: string, difficulty: string) => {
    const start = newGame(e2eRules(content.rules), randomSeed(), player, {
      ai: aiAtStart(),
      difficulty,
    })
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
      />
    )
  }
  return (
    <ContentProvider content={content}>
      <TitleScreen
        onNewGame={() => startGame(content.defaultCountry, content.rules.difficulty.default)}
        onQuit={() => windowApi.quit()}
      />
    </ContentProvider>
  )
}
