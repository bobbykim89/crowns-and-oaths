import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync, gzipSync, createGunzip } from 'node:zlib'
import type { SaveHeader } from '../../data/saves/save-file'
import type { GameSavesApi, RawSaveEntry } from '../save-api'

// The saves folder, kept by the main process: the window can't touch the disk. A save is one gzip file
// holding two lines, the header as JSON and then the state as JSON. File names come from the save's kind
// (and a named save's hash), never from a path, so nothing outside the folder can be reached.

/** Every file name a save may have. */
export const SAVE_FILE = /^(quick|autosave-[1-3]|save-[0-9a-f]{16})\.crowns$/

const AUTOSAVES = ['autosave-1.crowns', 'autosave-2.crowns', 'autosave-3.crowns']

/**
 * The file a save goes to: the quick save's one slot; the first free autosave slot, or the one saved longest
 * ago (an unreadable one first) when all three are taken; or, for a named save, a hash of its name, so the
 * same name is always the same file. `autos` are the autosaves already in the folder.
 */
export function saveFileFor(
  header: Pick<SaveHeader, 'kind' | 'name'>,
  autos: readonly { file: string; savedAt: number | null }[],
): string {
  if (header.kind === 'quick') return 'quick.crowns'
  if (header.kind === 'auto') {
    const free = AUTOSAVES.find((f) => !autos.some((a) => a.file === f))
    if (free) return free
    const age = (a: { savedAt: number | null }) => a.savedAt ?? -Infinity
    return [...autos].sort((a, b) => age(a) - age(b) || a.file.localeCompare(b.file))[0]!.file
  }
  const hash = createHash('sha256').update(header.name, 'utf8').digest('hex')
  return `save-${hash.slice(0, 16)}.crowns`
}

/** A save's bytes: the header line and the state line, gzipped. */
export function encodeSaveFile(header: SaveHeader, state: string): Buffer {
  return gzipSync(Buffer.from(`${JSON.stringify(header)}\n${state}`, 'utf8'))
}

/** The header of the save at `path`, unzipping only as far as its first line; null when it can't be read. */
function readHeaderLine(path: string): Promise<unknown> {
  return new Promise((resolve) => {
    const input = createReadStream(path)
    const gunzip = createGunzip()
    let text = ''
    let done = false
    const finish = (value: unknown) => {
      if (done) return
      done = true
      input.destroy()
      gunzip.destroy()
      resolve(value)
    }
    gunzip.on('data', (chunk: Buffer) => {
      text += chunk.toString('utf8')
      const end = text.indexOf('\n')
      if (end < 0) return
      try {
        finish(JSON.parse(text.slice(0, end)))
      } catch {
        finish(null)
      }
    })
    gunzip.on('end', () => finish(null))
    gunzip.on('error', () => finish(null))
    input.on('error', () => finish(null))
    input.pipe(gunzip)
  })
}

const isHeader = (value: unknown): value is Pick<SaveHeader, 'kind' | 'name'> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as SaveHeader).name === 'string' &&
  ['manual', 'quick', 'auto'].includes((value as SaveHeader).kind)

/** The saves in `dir`, which is made on the first write. */
export function saveStore(dir: string): GameSavesApi {
  const names = async (): Promise<string[]> =>
    (await readdir(dir).catch(() => [] as string[])).filter((f) => SAVE_FILE.test(f))

  const list = async (): Promise<RawSaveEntry[]> =>
    Promise.all(
      (await names()).map(async (file) => ({
        file,
        header: await readHeaderLine(join(dir, file)),
      })),
    )

  const writeNow = async (header: SaveHeader, state: string): Promise<string> => {
    if (!isHeader(header)) throw new Error('Not a save header')
    const autos =
      header.kind === 'auto'
        ? (await list())
            .filter((e) => AUTOSAVES.includes(e.file))
            .map((e) => ({
              file: e.file,
              savedAt:
                typeof (e.header as SaveHeader | null)?.savedAt === 'number'
                  ? (e.header as SaveHeader).savedAt
                  : null,
            }))
        : []
    const file = saveFileFor(header, autos)
    await mkdir(dir, { recursive: true })
    // Written beside the old save, then renamed over it: a crash mid-write never destroys a save.
    const temp = join(dir, `${file}.tmp`)
    await writeFile(temp, encodeSaveFile(header, state))
    await rename(temp, join(dir, file))
    return file
  }

  // One write at a time: two at once would share a temp file, or pick the same autosave slot.
  let writing: Promise<unknown> = Promise.resolve()

  return {
    list,
    write(header, state) {
      const next = writing.then(() => writeNow(header, state))
      writing = next.catch(() => {})
      return next
    },
    async read(file) {
      if (!SAVE_FILE.test(file)) return null
      try {
        const text = gunzipSync(await readFile(join(dir, file))).toString('utf8')
        const end = text.indexOf('\n')
        if (end < 0) return null
        return { header: JSON.parse(text.slice(0, end)) as unknown, state: text.slice(end + 1) }
      } catch {
        return null
      }
    },
    async remove(file) {
      if (!SAVE_FILE.test(file)) return
      await rm(join(dir, file), { force: true })
    },
  }
}
