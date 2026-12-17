/** What the preload exposes to the renderer as `window.gameSettings`. */
export interface GameSettingsApi {
  /** The settings file's JSON, or null when it is missing or damaged. */
  read(): Promise<unknown>
  /** Merges `patch`'s top-level fields into the file and writes it. */
  change(patch: Record<string, unknown>): Promise<void>
}

/** IPC channels for settings, renderer to main. */
export const SETTINGS_CHANNELS = {
  read: 'settings:read',
  change: 'settings:change',
} as const
