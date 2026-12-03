import type { PackFiles } from '../data/content/pack-files'

/** What the preload exposes to the renderer as `window.gameContent`. */
export interface GameContentApi {
  /** The base content pack's text files, read by the main process. */
  loadBasePack(): Promise<PackFiles>
}

/** IPC channels for content, renderer to main. */
export const CONTENT_CHANNELS = {
  loadBasePack: 'content:load-base-pack',
} as const
