/// <reference types="vite/client" />

import type { GameWindowApi } from '../window-api'

declare global {
  interface Window {
    /** Set by the preload; missing only in tests that render without Electron. */
    gameWindow?: GameWindowApi
  }
}
