import { readPackFiles } from '../../src/app/main/pack-reader'
import { loadContent, type GameContent } from '../../src/data/content/load-content'

let cached: Promise<GameContent> | undefined

/**
 * The real base content pack, read from content/base, for unit tests. A key the code asks for that's
 * missing from the English text throws, so a component test fails on it instead of showing the key.
 */
export function loadBaseContent(): Promise<GameContent> {
  cached ??= readPackFiles('content/base').then((files) => {
    const result = loadContent(files, {
      onMissingText: (key) => {
        throw new Error(`Missing English text for "${key}"`)
      },
    })
    if (!result.ok) throw new Error(`content/base doesn't load:\n${result.problems.join('\n')}`)
    return result.content
  })
  return cached
}

/** The base content pack with `extra` files added or replaced, such as a test language; not cached. */
export async function loadBaseContentWith(
  extra: Readonly<Record<string, string>>,
): Promise<GameContent> {
  const files = { ...(await readPackFiles('content/base')), ...extra }
  const result = loadContent(files)
  if (!result.ok) throw new Error(`content/base doesn't load:\n${result.problems.join('\n')}`)
  return result.content
}
