/** What the preload exposes to the renderer as `window.gameWindow`. */
export interface GameWindowApi {
  /** Toggles the window's own fullscreen (not browser fullscreen, which Esc would exit). */
  toggleFullscreen(): void
  /** Closes the window, which quits the app. */
  quit(): void
}

/** IPC channels from the renderer to the main process. */
export const WINDOW_CHANNELS = {
  toggleFullscreen: 'window:toggle-fullscreen',
  quit: 'window:quit',
} as const
