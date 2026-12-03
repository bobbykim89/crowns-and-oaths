import { lstat, readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { PackFiles } from '../../data/content/pack-files'

// The main process reads content packs from disk; the window can't. Only the file types the game uses are
// read, and no link may lead out of the pack folder.

const TEXT_FILE = /\.(json|yaml|md)$/
const BINARY_FILE = /\.png$/

/** A path relative to the pack, written with forward slashes on every system. */
export function toPackPath(relativePath: string, separator: string): string {
  return relativePath.split(separator).join('/')
}

/** Reads every .json, .yaml and .md file under `packDir` as UTF-8 and every .png as bytes. Ignores other files and dotfiles. */
export async function readPackFiles(packDir: string): Promise<PackFiles> {
  const top = await lstat(packDir).catch(() => null)
  if (!top?.isDirectory()) throw new Error(`${packDir}: content pack folder not found`)

  const files: Record<string, string | Uint8Array> = {}
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const full = join(dir, entry.name)
      const packPath = toPackPath(relative(packDir, full), sep)
      if (entry.isSymbolicLink())
        throw new Error(`${packPath}: links are not allowed in a content pack`)
      if (entry.isDirectory()) await walk(full)
      else if (entry.isFile() && TEXT_FILE.test(entry.name)) {
        files[packPath] = await readFile(full, 'utf8')
      } else if (entry.isFile() && BINARY_FILE.test(entry.name)) {
        files[packPath] = new Uint8Array(await readFile(full))
      }
    }
  }
  await walk(packDir)
  return files
}

/**
 * The folder that holds the content packs: inside the app's resources when packaged, the repository's
 * `content/` in development and e2e builds, or `override` when a test gives one.
 */
export function contentRoot(
  app: { isPackaged: boolean; getAppPath(): string },
  resourcesPath: string,
  override?: string,
): string {
  if (override) return override
  return app.isPackaged ? join(resourcesPath, 'content') : join(app.getAppPath(), 'content')
}
