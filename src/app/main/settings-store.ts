import { readFile, rename, writeFile } from 'node:fs/promises'
import type { GameSettingsApi } from '../settings-api'

// The settings file, kept by the main process. The renderer gives it meaning (src/data/settings); here it
// is only a JSON object whose top-level fields are replaced by each change, written atomically.

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The settings in `file`, which is made on the first change. */
export function settingsStore(file: string): GameSettingsApi {
  const read = async (): Promise<unknown> => {
    try {
      const value: unknown = JSON.parse(await readFile(file, 'utf8'))
      return isPlainObject(value) ? value : null
    } catch {
      return null
    }
  }

  const changeNow = async (patch: Record<string, unknown>): Promise<void> => {
    const current = await read()
    const next = { ...(isPlainObject(current) ? current : {}), ...patch }
    // Written beside the old file, then renamed over it: a crash mid-write keeps the old settings.
    const temp = `${file}.tmp`
    await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`)
    await rename(temp, file)
  }

  // One change at a time, so two at once both land.
  let changing: Promise<unknown> = Promise.resolve()

  return {
    read,
    change(patch) {
      if (!isPlainObject(patch)) return Promise.reject(new Error('Not a settings change'))
      const next = changing.then(() => changeNow(patch))
      changing = next.catch(() => {})
      return next
    },
  }
}
