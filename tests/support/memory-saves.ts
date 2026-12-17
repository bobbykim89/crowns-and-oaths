import { saveFileFor } from '../../src/app/main/save-store'
import type { GameSavesApi } from '../../src/app/save-api'
import type { SaveHeader } from '../../src/data/saves/save-file'

/** A save folder in memory for UI tests, naming its files as the main process does. */
export function memorySaves(): GameSavesApi & {
  files: Map<string, { header: unknown; state: string }>
} {
  const files = new Map<string, { header: unknown; state: string }>()
  return {
    files,
    list: () => Promise.resolve([...files].map(([file, save]) => ({ file, header: save.header }))),
    write(header: SaveHeader, state: string) {
      const autos = [...files]
        .filter(([file]) => file.startsWith('autosave-'))
        .map(([file, save]) => ({ file, savedAt: (save.header as SaveHeader).savedAt }))
      const file = saveFileFor(header, autos)
      files.set(file, { header, state })
      return Promise.resolve(file)
    },
    read: (file) => Promise.resolve(files.get(file) ?? null),
    remove(file) {
      files.delete(file)
      return Promise.resolve()
    },
  }
}
