/// <reference types="vite/client" />

import type { GameContentApi } from '../content-api'
import type { GameWindowApi } from '../window-api'

declare global {
  interface Window {
    /** Set by the preload; missing only in tests that render without Electron. */
    gameWindow?: GameWindowApi
    /** Set by the preload: reads content packs through the main process. */
    gameContent?: GameContentApi
  }
}
