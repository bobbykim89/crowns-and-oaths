import { useEffect, useState, type ComponentType } from 'react'
import type { GameContentApi } from '../app/content-api'
import type { GameSavesApi } from '../app/save-api'
import type { GameWindowApi } from '../app/window-api'
import { loadContent, type GameContent } from '../data/content/load-content'
import { ErrorScreen } from './ErrorScreen'
import { LoadingScreen } from './LoadingScreen'
import { Shell } from './Shell'

interface RootProps {
  windowApi: GameWindowApi
  contentApi: GameContentApi
  savesApi: GameSavesApi
  /** What shows once the content loads: the title screen and the games; tests swap in a stub. */
  AppComponent?: ComponentType<{
    windowApi: GameWindowApi
    content: GameContent
    saves: GameSavesApi
  }>
}

type Loading =
  | { state: 'loading' }
  | { state: 'ready'; content: GameContent }
  | { state: 'failed'; problems: readonly string[] }

/** Loads the base content pack, then shows the title screen, or every problem that stopped it from loading. */
export function Root({ windowApi, contentApi, savesApi, AppComponent = Shell }: RootProps) {
  const [loading, setLoading] = useState<Loading>({ state: 'loading' })

  useEffect(() => {
    // A cleaned-up load is ignored, so StrictMode's second run can't show a stale or doubled result.
    let current = true
    contentApi.loadBasePack().then(
      (files) => {
        if (!current) return
        try {
          const result = loadContent(files)
          setLoading(
            result.ok
              ? { state: 'ready', content: result.content }
              : { state: 'failed', problems: result.problems },
          )
        } catch (error) {
          // A bug, not a broken file; still show it rather than leave the loading screen up forever.
          setLoading({ state: 'failed', problems: [String((error as Error).message ?? error)] })
        }
      },
      (error: unknown) => {
        if (current)
          setLoading({ state: 'failed', problems: [String((error as Error).message ?? error)] })
      },
    )
    return () => {
      current = false
    }
  }, [contentApi])

  if (loading.state === 'loading') return <LoadingScreen />
  if (loading.state === 'failed') {
    return <ErrorScreen problems={loading.problems} onQuit={() => windowApi.quit()} />
  }
  return <AppComponent windowApi={windowApi} content={loading.content} saves={savesApi} />
}
