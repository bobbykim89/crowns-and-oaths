/// <reference types="vite/client" />

import type { GameContentApi } from '../content-api'
import type { GameSavesApi } from '../save-api'
import type { GameSettingsApi } from '../settings-api'
import type { GameWindowApi } from '../window-api'

declare global {
  /** The game's version, from package.json, stamped in at build time. */
  const __GAME_VERSION__: string
  /** The build ID, stamped in at build time (scripts/build-stamp.ts). */
  const __BUILD_ID__: string
  interface Window {
    /** Set by the preload; missing only in tests that render without Electron. */
    gameWindow?: GameWindowApi
    /** Set by the preload: reads content packs through the main process. */
    gameContent?: GameContentApi
    /** Set by the preload: lists, writes, reads and deletes saves through the main process. */
    gameSaves?: GameSavesApi
    /** Set by the preload: reads and changes the settings file through the main process. */
    gameSettings?: GameSettingsApi
  }
}
