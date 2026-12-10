import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, mapViewBox, waitForMap } from './launch-app'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await waitForMap(page)
})

test.afterEach(async () => {
  await app.close()
})

type Spot = { x: number; y: number } | null
interface MapHook {
  counterAt(id: string): Spot
  provinceCentre(key: string): Spot
}
interface NavyHook {
  finishShips(): void
  stock(stock: string, amount: number): void
}

/** A point in window coordinates read through the e2e build's hook. */
async function spot(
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
async function reveal(key: string, leftPanel: boolean): Promise<{ x: number; y: number }> {
  const box = await mapViewBox(page)
  const left = box.x + (leftPanel ? LEFT_PANEL : MARGIN)
  let at = await spot('provinceCentre', key)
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
    const moved = await spot('provinceCentre', key)
    if (moved.x === at.x && moved.y === at.y) await page.keyboard.press('PageUp')
    at = await spot('provinceCentre', key)
  }
  throw new Error(`${key} never came into view`)
}

/** Makes every one of the player's ship orders and refits due tomorrow, through the e2e build's hook. */
async function finishShips(): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: NavyHook }).__e2eGame.finishShips(),
  )
}

/** Sets one of the player's stocks, through the e2e build's hook. */
async function setStock(stock: string, amount: number): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([s, a]) => (globalThis as unknown as { __e2eGame: NavyHook }).__e2eGame.stock(s, a),
    [stock, amount] as const,
  )
}

/** Pauses the clock if it is running. */
async function pause(): Promise<void> {
  const button = page.getByRole('button', { name: 'Pause' })
  if ((await button.count()) > 0) await button.click()
  await expect(page.getByTestId('speed-display')).toHaveText(/^Paused/)
}

/**
 * Lets the clock run until the date changes, then pauses it, with the top bar's buttons. A ship's notice
 * may be holding it already.
 */
async function nextDay(): Promise<void> {
  const date = page.getByTestId('date')
  const before = (await date.textContent())!
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(date).not.toHaveText(before, { timeout: 10_000 })
  await pause()
}

test('a route to Dagoria goes by sea and needs cargo ships', async () => {
  await page.keyboard.press('t')
  await page.getByTestId('trade-partner').selectOption('dagoria')
  await page.getByTestId('trade-good').selectOption('luxuries')
  await page.getByTestId('trade-direction-buy').click()
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-route-route-1')).toContainText(/Needs \d+ cargo ships?/)
  await expect(page.getByTestId('trade-cargo')).toContainText(/Cargo 4 of \d+ needed/)
})

test('a caravel built at Torvik joins the merchant fleet; a refitted one sails to Whale Road', async () => {
  test.slow()
  await page.keyboard.press('Home')
  const torvik = await reveal('torvik', false)
  await page.mouse.click(torvik.x, torvik.y)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText('Torvik')
  await page.keyboard.press('n')
  const merchant = page.getByTestId('navy-merchant')
  await expect(merchant).toContainText('Caravels 4')

  // Building is paid at once; the hook makes it due tomorrow.
  await page.getByTestId('build-ship-caravel').click()
  await finishShips()
  await nextDay()
  // Its notice holds the clock until it is read.
  const popup = page.getByTestId('event-popup')
  await expect(popup).toContainText('Caravel finished')
  await page.getByTestId('event-option-ok').click()
  await expect(popup).toHaveCount(0)
  // The notice only held the clock: pause it again.
  await pause()
  await expect(merchant).toContainText('Caravels 5')

  // Seirone starts with no equipment: the hook gives it some for the refit.
  await setStock('equipment', 50)
  await page.getByTestId('refit-caravel').click()
  await expect(merchant).toContainText('Caravels 4')
  await finishShips()
  await nextDay()
  const docked = page.locator('[data-testid^="navy-fleet-"]', { hasText: 'Docked at Torvik' })
  await expect(docked).toHaveCount(1)
  const fleet = (await docked.getAttribute('data-testid'))!.replace('navy-fleet-', '')

  // Close the Navy panel and the province panel, and select the new fleet by its counter on Torvik.
  await page.keyboard.press('n')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('province-panel')).toHaveCount(0)
  await reveal('torvik', false)
  const counter = await spot('counterAt', fleet)
  await page.mouse.click(counter.x, counter.y)
  const panel = page.getByTestId('fleet-panel')
  await expect(panel).toContainText('Docked at Torvik')
  const to = await reveal('whale_road', true)
  await page.mouse.click(to.x, to.y, { button: 'right' })
  await expect(panel).toContainText(/sailing to Whale Road, \d+ days?/)
})
