import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import type { GameSavesApi } from '../app/save-api'
import type { GameWindowApi } from '../app/window-api'
import type { GameContent } from '../data/content/load-content'
import { decodeSave } from '../data/saves/save-file'
import type { GameState } from '../sim'
import { App } from './App'
import { currentStamp } from './build-info'
import { ContentProvider } from './content-context'
import type { MapViewProps } from './MapView'
import { FactionSelect } from './FactionSelect'
import { LoadScreen } from './LoadScreen'
import { MapView } from './MapView'
import { saveRows } from './save-list-view'
import { SettingsScreen } from './SettingsScreen'
import { SummaryScreen } from './SummaryScreen'
import { TitleScreen } from './TitleScreen'
import type { FrameSource } from './use-game-clock'

export interface ShellProps {
  windowApi: GameWindowApi
  content: GameContent
  /** The saves folder, through the main process. */
  saves: GameSavesApi
  /** The map component; tests swap in a stub, since PixiJS needs a real browser. */
  MapComponent?: ComponentType<MapViewProps>
  /** What drives the clock; tests drive it by hand. */
  frames?: FrameSource
}

/**
 * Which screen shows: the title, faction select, Load, Settings, a game from its start, or a game's summary
 * at its end.
 */
export type Screen =
  | { kind: 'title' }
  | { kind: 'select' }
  | { kind: 'load' }
  | { kind: 'settings' }
  | { kind: 'game'; start: GameState }
  | { kind: 'summary'; game: GameState; fallen: boolean }

/**
 * The screens around a game: the title, faction select, and the game itself. Each game mounts a fresh App, so nothing of the
 * last one (its panels, its menu, its clock) carries over.
 */
export function Shell({ windowApi, content, saves, MapComponent = MapView, frames }: ShellProps) {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' })
  // A new number for each game, as the App's key.
  const [games, setGames] = useState(0)
  const stamp = useMemo(() => currentStamp(content), [content])
  // Continue's saves: those whose headers say they can load, newest first, looked up each time the title shows.
  const [loadable, setLoadable] = useState<readonly string[]>([])
  const onTitle = screen.kind === 'title'
  useEffect(() => {
    if (!onTitle) return
    let current = true
    saves.list().then(
      (entries) => {
        const files = saveRows(entries, content, stamp)
          .filter((r) => r.refusal === null)
          .map((r) => r.file)
        if (current) setLoadable(files)
      },
      () => {
        if (current) setLoadable([])
      },
    )
    return () => {
      current = false
    }
  }, [onTitle, saves, content, stamp])

  // Counts screen changes, so a Continue still reading after the player moved on loads nothing.
  const moves = useRef(0)
  useEffect(() => {
    moves.current++
  }, [screen])

  const play = (start: GameState) => {
    setGames((n) => n + 1)
    setScreen({ kind: 'game', start })
  }
  const toTitle = () => setScreen({ kind: 'title' })
  // The newest save that loads: a file whose game turns out damaged, or that changed since the list was
  // read, is passed over for the next. With none left, Load shows why.
  const continueGame = async (files: readonly string[]) => {
    const at = moves.current
    for (const file of files) {
      const save = await saves.read(file).catch(() => null)
      if (moves.current !== at) return
      const loaded =
        save === null ? null : decodeSave(save.header, save.state, stamp, content.rules)
      if (loaded?.ok) return play(loaded.game)
    }
    setScreen({ kind: 'load' })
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
        saves={saves}
        onLoad={play}
      />
    )
  }
  return (
    <ContentProvider content={content}>
      {screen.kind === 'load' ? (
        <LoadScreen
          saves={saves}
          stamp={stamp}
          onLoad={play}
          onBack={toTitle}
          askFirst={false}
          escapeKey
        />
      ) : screen.kind === 'settings' ? (
        <SettingsScreen onBack={toTitle} />
      ) : screen.kind === 'summary' ? (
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
          onContinue={loadable.length === 0 ? undefined : () => void continueGame(loadable)}
          onNewGame={() => setScreen({ kind: 'select' })}
          onLoad={() => setScreen({ kind: 'load' })}
          onSettings={() => setScreen({ kind: 'settings' })}
          onQuit={() => windowApi.quit()}
        />
      )}
    </ContentProvider>
  )
}
