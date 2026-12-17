import { WINDOW_CHANNELS } from '../window-api'

/** The parts of a BrowserWindow the window commands use. */
export interface CommandTarget {
  isFullScreen(): boolean
  setFullScreen(flag: boolean): void
  close(): void
}

/** Runs a window command sent by the renderer, with its argument. Unknown channels do nothing. */
export function handleWindowCommand(channel: string, target: CommandTarget, arg?: unknown): void {
  if (channel === WINDOW_CHANNELS.toggleFullscreen) target.setFullScreen(!target.isFullScreen())
  else if (channel === WINDOW_CHANNELS.setFullscreen) {
    if (typeof arg === 'boolean' && arg !== target.isFullScreen()) target.setFullScreen(arg)
  } else if (channel === WINDOW_CHANNELS.quit) target.close() // window-all-closed then quits the app
}
