/** What the preload exposes to the renderer as `window.gameWindow`. */
export interface GameWindowApi {
  /** Toggles the window's own fullscreen (not browser fullscreen, which Esc would exit). */
  toggleFullscreen(): void
  /** Puts the window in or out of fullscreen. */
  setFullscreen(on: boolean): void
  /** Calls `listener` whenever the window enters or leaves fullscreen; returns a function that stops it. */
  onFullscreenChange(listener: (on: boolean) => void): () => void
  /** Closes the window, which quits the app. */
  quit(): void
}

/** IPC channels from the renderer to the main process. */
export const WINDOW_CHANNELS = {
  toggleFullscreen: 'window:toggle-fullscreen',
  setFullscreen: 'window:set-fullscreen',
  quit: 'window:quit',
} as const

/** The event from the main process when the window enters or leaves fullscreen, with the new state. */
export const FULLSCREEN_CHANGED = 'window:fullscreen-changed'
