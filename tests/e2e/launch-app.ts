import { _electron as electron, type ElectronApplication } from '@playwright/test'

/**
 * Launches the built app (package.json "main" → out/main/index.js; run `pnpm build` first).
 * Playwright adds --no-sandbox on Linux unless told otherwise, so the sandbox is turned back on here
 * to test the app the way players run it.
 */
export function launchApp(): Promise<ElectronApplication> {
  return electron.launch({ args: ['.'], chromiumSandbox: true })
}
