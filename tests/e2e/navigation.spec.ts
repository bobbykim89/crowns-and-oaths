import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, mapViewBox, readCamera, startNewGame } from './launch-app'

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

test('E opens and closes the Economy panel', async () => {
  await expect(page.getByTestId('economy-panel')).toHaveCount(0)
  await page.keyboard.press('e')
  await expect(page.getByTestId('economy-panel')).toContainText('Economy')
  await expect(page.getByTestId('economy-panel')).toContainText('Every province is a core.')
  await page.keyboard.press('e')
  await expect(page.getByTestId('economy-panel')).toHaveCount(0)
})

test('the wheel zooms the map', async () => {
  const before = await readCamera(page)
  const box = await mapViewBox(page)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => (await readCamera(page)).zoom).toBeGreaterThan(before.zoom)
})

test('holding D pans the map right', async () => {
  const start = await readCamera(page)
  for (let i = 0; i < 4; i++) await page.keyboard.press('Equal') // zoom in first so there is room to pan
  await expect.poll(async () => (await readCamera(page)).zoom).toBeGreaterThan(start.zoom * 1.7)
  const before = await readCamera(page)
  await page.keyboard.down('d')
  await page.waitForTimeout(300)
  await page.keyboard.up('d')
  await expect.poll(async () => (await readCamera(page)).centerX).toBeGreaterThan(before.centerX)
})
