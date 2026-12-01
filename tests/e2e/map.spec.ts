import { readFileSync } from 'node:fs'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch-app'

let app: ElectronApplication
let page: Page

const mapFile = JSON.parse(
  readFileSync(new URL('../../src/data/maps/placeholder-map.json', import.meta.url), 'utf8'),
) as { capitalProvinceId: number; provinces: { id: number; name: string }[] }
const capitalName = mapFile.provinces.find((p) => p.id === mapFile.capitalProvinceId)!.name

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.getByTestId('camera-readout')).toContainText('Zoom') // map is running
})

test.afterEach(async () => {
  await app.close()
})

async function viewSize(page: Page): Promise<{ width: number; height: number }> {
  return page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
}

/** Zooms in enough that Home can center exactly on the capital, presses Home and clicks the center. */
async function selectCapital(page: Page): Promise<void> {
  for (let i = 0; i < 6; i++) await page.keyboard.press('PageUp') // zoom 0.9: Home isn't clamped
  await page.keyboard.press('Home')
  const { width, height } = await viewSize(page)
  await page.mouse.click(width / 2, height / 2)
  await expect(page.getByTestId('selected-province')).toHaveText(capitalName)
}

test('F2 switches to the terrain map mode and F1 back; F3 does nothing', async () => {
  await expect(page.getByTestId('map-mode')).toHaveText('political')
  await page.keyboard.press('F2')
  await expect(page.getByTestId('map-mode')).toHaveText('terrain')
  await page.keyboard.press('F3')
  await expect(page.getByTestId('map-mode')).toHaveText('terrain')
  await page.keyboard.press('F1')
  await expect(page.getByTestId('map-mode')).toHaveText('political')
})

test('clicking the capital after Home selects it', async () => {
  await expect(page.getByTestId('selected-province')).toHaveText('none')
  await selectCapital(page)
})

test('clicking outside the map clears the selection', async () => {
  await selectCapital(page)
  for (let i = 0; i < 10; i++) await page.keyboard.press('PageDown')
  // Fully zoomed out, the map is centered vertically with empty space above it.
  const { width } = await viewSize(page)
  await page.mouse.click(width / 2, 5)
  await expect(page.getByTestId('selected-province')).toHaveText('none')
})
