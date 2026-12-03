import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import {
  capitalName,
  capitalOwnerName,
  capitalRegionName,
  emptyMapSpot,
  selectCapital,
} from './map-helpers'
import { launchApp, readHovered, waitForMap } from './launch-app'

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

test('F2 switches to the terrain map mode and F1 back; F3 does nothing', async () => {
  const political = page.getByTitle('Political (F1)')
  const terrain = page.getByTitle('Terrain (F2)')
  await expect(political).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('F2')
  await expect(terrain).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('F3')
  await expect(terrain).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('F1')
  await expect(political).toHaveAttribute('aria-pressed', 'true')
  await expect(terrain).toHaveAttribute('aria-pressed', 'false')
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

test('clicking outside the map closes the province panel', async () => {
  await selectCapital(page)
  for (let i = 0; i < 40; i++) await page.keyboard.press('PageDown') // all the way out
  const spot = await emptyMapSpot(page)
  await page.mouse.click(spot.x, spot.y)
  await expect(page.getByTestId('province-panel')).toHaveCount(0)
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
  let moving = true
  const wiggle = (async () => {
    for (let i = 0; moving; i++) {
      await freshPage.mouse.move(width / 2 + (i % 2), height / 2)
      await freshPage.waitForTimeout(30)
    }
  })()
  await waitForMap(freshPage)
  await freshPage.waitForTimeout(150)
  moving = false
  await wiggle
  await expect.poll(() => readHovered(freshPage)).not.toBeNull()
  await fresh.close()
})
