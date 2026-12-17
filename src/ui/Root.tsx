import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react'
import type { GameContentApi } from '../app/content-api'
import type { GameSavesApi } from '../app/save-api'
import type { GameSettingsApi } from '../app/settings-api'
import type { GameWindowApi } from '../app/window-api'
import { contentInLanguage, loadContent, type GameContent } from '../data/content/load-content'
import {
  bindingsWith,
  defaultSettings,
  parseSettings,
  type Settings,
} from '../data/settings/settings'
import type { KeyboardLayout } from '../input/rebinding'
import { ErrorScreen } from './ErrorScreen'
import { readKeyboardLayout } from './keyboard-layout'
import { LoadingScreen } from './LoadingScreen'
import { PlayerSettingsProvider, type PlayerSettings } from './settings-context'
import { Shell } from './Shell'

interface RootProps {
  windowApi: GameWindowApi
  contentApi: GameContentApi
  savesApi: GameSavesApi
  settingsApi: GameSettingsApi
  /** What shows once the content loads: the title screen and the games; tests swap in a stub. */
  AppComponent?: ComponentType<{
    windowApi: GameWindowApi
    content: GameContent
    saves: GameSavesApi
  }>
}

type Loading =
  | { state: 'loading' }
  | { state: 'ready'; content: GameContent; layout: KeyboardLayout | null }
  | { state: 'failed'; problems: readonly string[] }

/**
 * Loads the base content pack, the player's settings and their keyboard layout, then shows the title screen
 * in the player's language with their keys, or every problem that stopped the pack from loading.
 */
export function Root({
  windowApi,
  contentApi,
  savesApi,
  settingsApi,
  AppComponent = Shell,
}: RootProps) {
  const [loading, setLoading] = useState<Loading>({ state: 'loading' })
  const [settings, setSettings] = useState<Settings>(defaultSettings)

  useEffect(() => {
    // A cleaned-up load is ignored, so StrictMode's second run can't show a stale or doubled result.
    let current = true
    // A settings file that can't be read is no file: the defaults, rewritten at the next change.
    const file = settingsApi.read().catch(() => null)
    Promise.all([contentApi.loadBasePack(), file, readKeyboardLayout()]).then(
      ([files, saved, layout]) => {
        if (!current) return
        try {
          const result = loadContent(files)
          setSettings(parseSettings(saved))
          setLoading(
            result.ok
              ? { state: 'ready', content: result.content, layout }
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
  }, [contentApi, settingsApi])

  // The window says when it goes fullscreen or back, whether by F11, the menu or the window manager.
  useEffect(
    () => windowApi.onFullscreenChange((on) => setSettings((s) => ({ ...s, fullscreen: on }))),
    [windowApi],
  )

  const change = useCallback<PlayerSettings['change']>(
    (patch) => {
      setSettings((s) => ({ ...s, ...patch }))
      // A write that fails is no worse than the settings not being kept: the next change rewrites the file.
      settingsApi.change(patch).catch(() => {})
    },
    [settingsApi],
  )
  const layout = loading.state === 'ready' ? loading.layout : null
  const keys = useMemo(
    () => ({ bindings: bindingsWith(settings.keys), layout }),
    [settings.keys, layout],
  )
  const player = useMemo<PlayerSettings>(
    () => ({ settings, keys, change, setFullscreen: (on) => windowApi.setFullscreen(on) }),
    [settings, keys, change, windowApi],
  )
  const loaded = loading.state === 'ready' ? loading.content : null
  const content = useMemo(
    () => (loaded ? contentInLanguage(loaded, settings.language) : null),
    [loaded, settings.language],
  )

  if (loading.state === 'loading') return <LoadingScreen />
  if (loading.state === 'failed') {
    return <ErrorScreen problems={loading.problems} onQuit={() => windowApi.quit()} />
  }
  return (
    <PlayerSettingsProvider value={player}>
      <AppComponent windowApi={windowApi} content={content!} saves={savesApi} />
    </PlayerSettingsProvider>
  )
}
