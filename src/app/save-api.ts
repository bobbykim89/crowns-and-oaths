import type { SaveHeader } from '../data/saves/save-file'

/** A save in the folder: its file name and header, or null for a header that can't be read. */
export interface RawSaveEntry {
  file: string
  header: unknown
}

/** What the preload exposes to the renderer as `window.gameSaves`: the saves folder, through the main process. */
export interface GameSavesApi {
  /** Every save in the folder, unsorted; a file that can't be read is listed with a null header. */
  list(): Promise<RawSaveEntry[]>
  /** Writes a save; the main process picks the file from the header's kind and name. Resolves to the file. */
  write(header: SaveHeader, state: string): Promise<string>
  /** A save's header and state, or null when it's missing, outside the folder or can't be read. */
  read(file: string): Promise<{ header: unknown; state: string } | null>
  /** Deletes a save; a file name outside the folder does nothing. */
  remove(file: string): Promise<void>
}

/** IPC channels for saves, renderer to main. */
export const SAVE_CHANNELS = {
  list: 'saves:list',
  write: 'saves:write',
  read: 'saves:read',
  remove: 'saves:remove',
} as const
