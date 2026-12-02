import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, readCamera, waitForMap } from './launch-app'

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

test('a letter hotkey reaches the action system', async () => {
  await expect(page.getByTestId('last-action')).toHaveText('none')
  await page.keyboard.press('e')
  await expect(page.getByTestId('last-action')).toHaveText('panel.economy')
})

test('the wheel zooms the map', async () => {
  const before = await readCamera(page)
  await page.mouse.move(800, 450)
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => (await readCamera(page)).zoom).toBeGreaterThan(before.zoom)
})

test('holding D pans the map right', async () => {
  await page.keyboard.press('Equal') // zoom in first so there is room to pan
  await expect.poll(async () => (await readCamera(page)).zoom).toBeGreaterThan(0.4)
  const before = await readCamera(page)
  await page.keyboard.down('d')
  await page.waitForTimeout(300)
  await page.keyboard.up('d')
  await expect.poll(async () => (await readCamera(page)).centerX).toBeGreaterThan(before.centerX)
})
