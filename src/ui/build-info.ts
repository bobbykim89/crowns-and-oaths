// The game version and build ID, stamped in at build time (electron.vite.config.ts, vitest.config.ts).

/** The game's version, from package.json. */
export const GAME_VERSION: string = __GAME_VERSION__
/** The build: a commit for release builds, "test" for dev, e2e and unit-test builds. */
export const BUILD_ID: string = __BUILD_ID__
