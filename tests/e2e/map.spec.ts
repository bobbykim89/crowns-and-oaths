import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { capitalName, capitalOwnerName, capitalRegionName, selectCapital } from './map-helpers'
import { launchApp, readHovered, startNewGame, waitForMap } from './launch-app'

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

test('F2 switches to the terrain map mode, F4 to naval dominance and F1 back', async () => {
  const political = page.getByTitle('Political (F1)')
  const terrain = page.getByTitle('Terrain (F2)')
  const naval = page.getByTitle(/^Naval dominance \(F4\)/)
  await expect(political).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('F2')
  await expect(terrain).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('F4')
  await expect(naval).toHaveAttribute('aria-pressed', 'true')
  await expect(terrain).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('F1')
  await expect(political).toHaveAttribute('aria-pressed', 'true')
  await expect(terrain).toHaveAttribute('aria-pressed', 'false')
})

test('F8 shows the luxuries with a legend naming each kind', async () => {
  await expect(page.getByTestId('luxury-legend')).toHaveCount(0)
  await page.keyboard.press('F8')
  await expect(page.getByTitle(/^Luxuries \(F8\)/)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('luxury-legend')).toContainText('Spices')
  await page.keyboard.press('F1')
  await expect(page.getByTestId('luxury-legend')).toHaveCount(0)
})

test('clicking the capital after Home shows it in the province panel', async () => {
  await expect(page.getByTestId('province-panel')).toHaveCount(0)
  await selectCapital(page)
  await expect(page.getByTestId('province-panel')).toContainText(`Owner: ${capitalOwnerName}`)
})

test('clicking the capital shows its region', async () => {
  await selectCapital(page)
  await expect(page.getByTestId('province-panel')).toContainText(`Region: ${capitalRegionName}`)
})

test('Esc closes the province panel', async () => {
  await selectCapital(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('province-panel')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(capitalName).not.toBe('')
})

test('hover works when the cursor moved onto the map while it was starting', async () => {
  // A fresh launch, with the mouse moving over the window from before the map starts until just after.
  const fresh = await launchApp()
  const freshPage = await fresh.firstWindow()
  const { width, height } = await freshPage.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
  }))
  // Into faction select, then Play: the game's map starts while the mouse moves.
  await freshPage.getByRole('button', { name: 'New game' }).click()
  await waitForMap(freshPage)
  await freshPage.getByRole('button', { name: 'Play' }).click()
  let moving = true
  const wiggle = (async () => {
    for (let i = 0; moving; i++) {
      await freshPage.mouse.move(width / 2 + (i % 2), height / 2)
      await freshPage.waitForTimeout(30)
    }
  })()
  await freshPage.waitForFunction(() => '__e2eGame' in globalThis)
  await waitForMap(freshPage)
  await freshPage.waitForTimeout(150)
  moving = false
  await wiggle
  await expect.poll(() => readHovered(freshPage)).not.toBeNull()
  await fresh.close()
})
