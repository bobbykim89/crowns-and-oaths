import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { capitalName, selectCapital } from './map-helpers'
import { launchApp, startNewGame } from './launch-app'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await startNewGame(page)
})

test.afterEach(async () => {
  await app.close().catch(() => {}) // Exit Game may already have closed it
})

const menu = () => page.getByRole('dialog', { name: 'Game menu' })
const isFullScreen = () =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen())

test('Esc opens the game menu and Resume closes it', async () => {
  await page.keyboard.press('Escape')
  await expect(menu()).toBeVisible()
  await page.getByTitle('Resume (Esc)').click()
  await expect(menu()).toHaveCount(0)
})

test('the game menu blocks hotkeys: E does nothing until it closes', async () => {
  await page.keyboard.press('Escape')
  await page.keyboard.press('e')
  await expect(page.getByTestId('economy-panel')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(menu()).toHaveCount(0)
  await page.keyboard.press('e')
  await expect(page.getByTestId('economy-panel')).toBeVisible()
})

test('Exit Game quits the app', async () => {
  const closed = new Promise<void>((resolve) => app.once('close', () => resolve()))
  await page.keyboard.press('Escape')
  // The app can close before Playwright finishes its click bookkeeping, which makes click() reject with
  // "Target page ... has been closed". That is the outcome under test, so only that error is accepted;
  // `closed` is what proves the app quit.
  await page
    .getByTitle('Exit Game')
    .click()
    .catch((e: unknown) => {
      if (!String(e).includes('has been closed')) throw e
    })
  await closed
})

test('F11 toggles window fullscreen', async () => {
  await page.keyboard.press('F11')
  await expect.poll(isFullScreen).toBe(true)
  await page.keyboard.press('F11')
  await expect.poll(isFullScreen).toBe(false)
})

test('after clicking a bar button, Space only toggles pause', async () => {
  await page.getByTitle('Economy (E)').click()
  await expect(page.getByTestId('economy-panel')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('speed-display')).toHaveText('x1')
  await expect(page.getByTestId('economy-panel')).toBeVisible()
})

test('a click inside the side panel does not change the selection', async () => {
  await selectCapital(page)
  await page.keyboard.press('e')
  const panel = await page.getByTestId('economy-panel').boundingBox()
  await page.mouse.click(panel!.x + panel!.width / 2, panel!.y + panel!.height / 2)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText(capitalName)
})

test('at 1280 x 720 every bar button is on screen', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1280, 720))
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(1280)
  const view = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  const buttons = page.locator('.top-bar button, .bottom-bar button')
  // Seirone has no regional meter, so no Legitimacy button.
  expect(await buttons.count()).toBe(20)
  for (const button of await buttons.all()) {
    const box = (await button.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(view.width)
    expect(box.y + box.height).toBeLessThanOrEqual(view.height)
  }
})

test('the top bar holds still while the clock runs: the date and speed buttons never move', async () => {
  test.slow()
  // The date's and each speed button's place, left and top in pixels, and the bar's height. The stats may
  // reflow as their figures grow, but only within their own column.
  const places = () =>
    page.evaluate(() => [
      ...[...document.querySelectorAll('.top-bar [data-testid="date"], .top-bar button')].map(
        (e) => {
          const box = e.getBoundingClientRect()
          return `${e.getAttribute('data-testid') ?? e.getAttribute('title')} ${Math.round(box.left)},${Math.round(box.top)}`
        },
      ),
      `bar height ${Math.round(document.querySelector('.top-bar')!.getBoundingClientRect().height)}`,
    ])
  const before = await places()
  await page.keyboard.press('5')
  await page.getByRole('button', { name: 'Play' }).click()
  // At x5, 6 seconds are about 2 months: the stats' figures and the date change length many times.
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(500)
    expect(await places()).toEqual(before)
  }
})
