import { expect, type Page } from '@playwright/test'
import { mapViewBox } from './launch-app'

// What the navy specs share: points on the map read through the e2e build's hooks, panning to a place, and
// the clock run a day at a time.

type Spot = { x: number; y: number } | null
interface MapHook {
  counterAt(id: string): Spot
  provinceCentre(key: string): Spot
}

/** A point in window coordinates read through the e2e build's hook. */
export async function spot(
  page: Page,
  read: 'counterAt' | 'provinceCentre',
  id: string,
): Promise<{ x: number; y: number }> {
  const at = await page.evaluate(
    ([method, arg]) => (globalThis as unknown as { __e2e: MapHook }).__e2e[method](arg),
    [read, id] as const,
  )
  if (!at) throw new Error(`no ${read} for ${id}`)
  return at
}

/** Screen pixels kept clear between a point and the map's edges, and the left panel's width. */
const MARGIN = 60
const LEFT_PANEL = 420

/**
 * Pans the map until `key`'s centre is on screen, clear of the left panel when one is open. Where the
 * camera stops at the map's edge before that, it zooms in a step, which leaves room to pan.
 */
export async function reveal(
  page: Page,
  key: string,
  leftPanel: boolean,
): Promise<{ x: number; y: number }> {
  const box = await mapViewBox(page)
  const left = box.x + (leftPanel ? LEFT_PANEL : MARGIN)
  let at = await spot(page, 'provinceCentre', key)
  for (let i = 0; i < 80; i++) {
    const press =
      at.x < left
        ? 'ArrowLeft'
        : at.x > box.x + box.width - MARGIN
          ? 'ArrowRight'
          : at.y < box.y + MARGIN
            ? 'ArrowUp'
            : at.y > box.y + box.height - MARGIN
              ? 'ArrowDown'
              : null
    if (press === null) return at
    await page.keyboard.down(press)
    await page.waitForTimeout(100)
    await page.keyboard.up(press)
    const moved = await spot(page, 'provinceCentre', key)
    if (moved.x === at.x && moved.y === at.y) await page.keyboard.press('PageUp')
    at = await spot(page, 'provinceCentre', key)
  }
  throw new Error(`${key} never came into view`)
}

/** Pauses the clock if it is running. */
export async function pause(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Pause' })
  if ((await button.count()) > 0) await button.click()
  await expect(page.getByTestId('speed-display')).toHaveText(/^Paused/)
}

/**
 * Lets the clock run until the date changes, then pauses it, with the top bar's buttons. A ship's notice
 * may be holding it already.
 */
export async function nextDay(page: Page): Promise<void> {
  const date = page.getByTestId('date')
  const before = (await date.textContent())!
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(date).not.toHaveText(before, { timeout: 10_000 })
  await pause(page)
}
