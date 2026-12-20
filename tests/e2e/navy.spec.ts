import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
import {
  nextDay as nextDayOn,
  pause as pauseOn,
  reveal as revealOn,
  spot as spotOn,
} from './navy-helpers'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await startNewGame(page)
})

test.afterEach(async () => {
  await app.close()
})

interface NavyHook {
  finishShips(): void
  finishResearch(project: string): void
  stock(stock: string, amount: number): void
}

const spot = (read: 'counterAt' | 'provinceCentre', id: string) => spotOn(page, read, id)
const reveal = (key: string, leftPanel: boolean) => revealOn(page, key, leftPanel)
const pause = () => pauseOn(page)
const nextDay = () => nextDayOn(page)

/** Makes every one of the player's ship orders and refits due tomorrow, through the e2e build's hook. */
async function finishShips(): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: NavyHook }).__e2eGame.finishShips(),
  )
}

/** `project` finished at once for the player, through the e2e build's hook. */
async function finishResearch(project: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (id) => (globalThis as unknown as { __e2eGame: NavyHook }).__e2eGame.finishResearch(id),
    project,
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
  await page.getByTestId('province-tab-navy').click()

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

test('Galleons researched, a galleon is built at Torvik and refitted', async () => {
  test.slow()
  await page.keyboard.press('Home')
  const torvik = await reveal('torvik', false)
  await page.mouse.click(torvik.x, torvik.y)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText('Torvik')
  await page.keyboard.press('n')
  const merchant = page.getByTestId('navy-merchant')
  await expect(merchant).toContainText('Galleons 0')
  await page.getByTestId('province-tab-navy').click()

  // Locked until the Galleons research is done.
  const build = page.getByTestId('build-ship-galleon')
  await expect(build).toBeDisabled()
  await expect(build).toHaveAttribute('title', /Needs the Galleons research/)
  await finishResearch('galleons')
  await setStock('gold', 500)
  await setStock('goods', 100)
  await expect(build).toBeEnabled()

  await build.click()
  await finishShips()
  await nextDay()
  const popup = page.getByTestId('event-popup')
  await expect(popup).toContainText('Galleon finished')
  await page.getByTestId('event-option-ok').click()
  await expect(popup).toHaveCount(0)
  await pause()
  await expect(merchant).toContainText('Galleons 1')

  // Refitted, it docks at Torvik as a warship and stays a galleon.
  await setStock('equipment', 50)
  await page.getByTestId('refit-galleon').click()
  await expect(merchant).toContainText('Galleons 0')
  await finishShips()
  await nextDay()
  const docked = page.locator('[data-testid^="navy-fleet-"]', { hasText: 'Docked at Torvik' })
  await expect(docked).toHaveCount(1)
  await docked.click()
  await expect(page.getByTestId('fleet-panel')).toContainText('Galleon')
})
