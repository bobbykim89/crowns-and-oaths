import { rmSync } from 'node:fs'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Page,
} from '@playwright/test'
import { encodeSaveFile, saveFileFor } from '../../src/app/main/save-store'
import type { SaveHeader } from '../../src/data/saves/save-file'

/** A new, empty user-data folder for one launch of the app, so a test never touches the player's saves. */
export function newUserData(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'crowns-e2e-'))
}

/** Writes a save into `userData`'s saves folder, named as the app names it, before the app launches. */
export async function writeSaveFile(
  userData: string,
  header: SaveHeader,
  state: string,
): Promise<void> {
  const dir = join(userData, 'saves')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, saveFileFor(header, [])), encodeSaveFile(header, state))
}

/**
 * Launches the built app (package.json "main" → out/main/index.js; run `pnpm build:e2e` first).
 * Playwright adds --no-sandbox on Linux unless told otherwise, so the sandbox is turned back on here
 * to test the app the way players run it. `env` is added to the app's environment, for e2e-only settings such
 * as `CROWNS_CONTENT_DIR`, which points the e2e build at a copy of the content. The app keeps its saves in
 * `userData`, or in a new empty folder that is deleted when the app closes.
 */
export async function launchApp(
  options: { env?: Record<string, string>; userData?: string } = {},
): Promise<ElectronApplication> {
  const userData = options.userData ?? (await newUserData())
  const env = {
    ...(process.env as Record<string, string>),
    ...options.env,
    CROWNS_USER_DATA_DIR: userData,
  }
  const app = await electron.launch({ args: ['.'], chromiumSandbox: true, env })
  // A folder made here goes when the app closes: Chromium's cache fills it with a few megabytes.
  if (options.userData === undefined) {
    app.once('close', () => rmSync(userData, { recursive: true, force: true }))
  }
  return app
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

/** Fires `event` for the player now (in `province`, for a province event), through the e2e build's hook. */
export async function fireEvent(page: Page, event: string, province: string | null): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([e, p]) =>
      (
        globalThis as unknown as {
          __e2eGame: { fireEvent(event: string, province: string | null): void }
        }
      ).__e2eGame.fireEvent(e!, p ?? null),
    [event, province] as const,
  )
}

/** Puts `province` in revolt now, through the e2e build's hook; rebels rise for it the next day. */
export async function raiseRevolt(page: Page, province: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (p) =>
      (globalThis as unknown as { __e2eGame: { revolt(province: string): void } }).__e2eGame.revolt(
        p,
      ),
    province,
  )
}

/**
 * Hovers `testId` until its tooltip shows. In the first seconds after start-up Chromium sometimes sends a
 * stray pointerleave right after the pointer enters, so the tooltip's timer is cancelled; moving away and
 * back again opens it, as it would for a player.
 */
export async function showTooltip(page: Page, testId: string): Promise<void> {
  await expect(async () => {
    await page.mouse.move(0, 400)
    await page.getByTestId(testId).hover()
    await expect(page.getByTestId('tooltip')).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 10_000 })
}

interface WarHook {
  relation(country: string, points: number): void
  claim(country: string): void
  battlePoints(points: number): void
}

/** Sets the player's relationship with `country` to `points`, through the e2e build's hook. */
export async function setRelation(page: Page, country: string, points: number): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([c, p]) => (globalThis as unknown as { __e2eGame: WarHook }).__e2eGame.relation(c, p),
    [country, points] as const,
  )
}

/** Grants the player a claim on `country` now, as a finished justification would. */
export async function grantClaim(page: Page, country: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (c) => (globalThis as unknown as { __e2eGame: WarHook }).__e2eGame.claim(c),
    country,
  )
}

/** Sets the war's battle points, as months of battles would leave them. */
export async function setBattlePoints(page: Page, points: number): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (p) => (globalThis as unknown as { __e2eGame: WarHook }).__e2eGame.battlePoints(p),
    points,
  )
}

/**
 * From the title screen into a game: New game, then on faction select the country owning `province` (by key)
 * and the difficulty level named `difficulty`, if given, then Play. Waits until the game's map is running.
 */
export async function startNewGame(
  page: Page,
  options: { province?: string; difficulty?: string } = {},
): Promise<void> {
  await page.getByRole('button', { name: 'New game' }).click()
  // Faction select's map.
  await waitForMap(page)
  if (options.province !== undefined) {
    const at = await page.evaluate(
      (key) =>
        (
          globalThis as unknown as {
            __e2e: { provinceCentre(key: string): { x: number; y: number } | null }
          }
        ).__e2e.provinceCentre(key),
      options.province,
    )
    if (!at) throw new Error(`no province "${options.province}"`)
    await page.mouse.click(at.x, at.y)
  }
  if (options.difficulty !== undefined) {
    await page.getByRole('button', { name: options.difficulty }).click()
  }
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await waitForMap(page)
}

/** Every province the player owns given away, through the e2e build's hook: the realm falls at the day's end. */
export async function fall(page: Page): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: { fall(): void } }).__e2eGame.fall(),
  )
}

/** The day set to 31 December 499, through the e2e build's hook: the next day asks the year-500 question. */
export async function toYearEnd(page: Page): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: { yearEnd(): void } }).__e2eGame.yearEnd(),
  )
}

/** `province` handed to the player as a fresh conquest, free to start integrating today, through the e2e build's hook. */
/** The player's gold set through the e2e build's hook. */
export async function setGold(page: Page, amount: number): Promise<void> {
  await page.evaluate(
    (value) =>
      (
        globalThis as unknown as { __e2eGame: { stock(stock: string, amount: number): void } }
      ).__e2eGame.stock('gold', value),
    amount,
  )
}

export async function cedeIntegrable(page: Page, province: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate((key) => {
    const hook = (
      globalThis as unknown as {
        __e2eGame: { cede(p: string): void; integrableNow(p: string): void }
      }
    ).__e2eGame
    hook.cede(key)
    hook.integrableNow(key)
  }, province)
}

/** The running integration in `province` due tomorrow, through the e2e build's hook. */
export async function finishIntegration(page: Page, province: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (key) =>
      (
        globalThis as unknown as { __e2eGame: { finishIntegration(p: string): void } }
      ).__e2eGame.finishIntegration(key),
    province,
  )
}
