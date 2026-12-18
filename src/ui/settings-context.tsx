import { createContext, useCallback, useContext, type ReactNode } from 'react'
import type { ActionId } from '../data/key-bindings'
import { defaultSettings, type Settings } from '../data/settings/settings'
import { useText } from './content-context'
import { buttonTooltip, defaultKeys, type Keys } from './hotkey-label'

/** The player's settings, their keys as shown, and the ways to change them. */
export interface PlayerSettings {
  settings: Settings
  keys: Keys
  /** Applies the change at once and writes it to the settings file. */
  change(patch: Partial<Pick<Settings, 'keys' | 'autosave' | 'language'>>): void
  /** Asks the window to go fullscreen or not; the settings follow when it does. */
  setFullscreen(on: boolean): void
}

const defaults: PlayerSettings = {
  settings: defaultSettings,
  keys: defaultKeys,
  change: () => {},
  setFullscreen: () => {},
}

const PlayerSettingsContext = createContext<PlayerSettings>(defaults)

export function PlayerSettingsProvider({
  value,
  children,
}: {
  value: PlayerSettings
  children: ReactNode
}) {
  return <PlayerSettingsContext value={value}>{children}</PlayerSettingsContext>
}

/** The player's settings; the defaults outside a provider. */
export function usePlayerSettings(): PlayerSettings {
  return useContext(PlayerSettingsContext)
}

/** `buttonTooltip` with the language's text and the player's keys. */
export function useButtonTooltip(): (
  name: string,
  action: ActionId | null,
  note?: string,
) => string {
  const text = useText()
  const { keys } = usePlayerSettings()
  return useCallback(
    (name: string, action: ActionId | null, note?: string) =>
      buttonTooltip(text, keys, name, action, note),
    [text, keys],
  )
}
