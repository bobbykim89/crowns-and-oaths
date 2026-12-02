import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'

/**
 * Launches the built app (package.json "main" → out/main/index.js; run `pnpm build:e2e` first).
 * Playwright adds --no-sandbox on Linux unless told otherwise, so the sandbox is turned back on here
 * to test the app the way players run it.
 */
export function launchApp(): Promise<ElectronApplication> {
  return electron.launch({ args: ['.'], chromiumSandbox: true })
}

interface CameraReading {
  zoom: number
  centerX: number
  centerY: number
}

/** Waits until the map is running: the e2e build's camera hook exists once the renderer has started. */
export async function waitForMap(page: Page): Promise<void> {
  await page.waitForFunction(() => '__e2e' in globalThis)
}

/** The province highlighted under the cursor, read through the e2e build's test-only hook. */
export function readHovered(page: Page): Promise<number | null> {
  return page.evaluate(() =>
    (
      globalThis as unknown as { __e2e: { hoveredProvince(): number | null } }
    ).__e2e.hoveredProvince(),
  )
}

/** The camera, read through the e2e build's test-only hook. */
export function readCamera(page: Page): Promise<CameraReading> {
  return page.evaluate(() =>
    (globalThis as unknown as { __e2e: { camera(): CameraReading } }).__e2e.camera(),
  )
}

/** The map view's box in the window: the area between the top and bottom bars. */
export async function mapViewBox(
  page: Page,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator('.map-view').boundingBox()
  if (!box) throw new Error('The map view is not visible')
  return box
}
