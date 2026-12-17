// The game version and build ID, stamped in at build time (electron.vite.config.ts, vitest.config.ts).
import type { GameContent } from '../data/content/load-content'
import type { SaveStamp } from '../data/saves/save-file'

/** The game's version, from package.json. */
export const GAME_VERSION: string = __GAME_VERSION__
/** The build: a commit for release builds, "test" for dev, e2e and unit-test builds. */
export const BUILD_ID: string = __BUILD_ID__

/** What a save must match to load in this build: the game version, the base pack's version and the build. */
export function currentStamp(content: GameContent): SaveStamp {
  return { game: GAME_VERSION, pack: content.pack.version, build: BUILD_ID }
}
