import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './launch-app'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.getByTestId('camera-readout')).toContainText('Zoom') // map is running
})

test.afterEach(async () => {
  await app.close()
})

/** Parses the debug readout, "Zoom 0.39 · Center 2048, 1024". */
async function readout(page: Page): Promise<{ zoom: number; x: number; y: number }> {
  const text = (await page.getByTestId('camera-readout').textContent()) ?? ''
  const match = /Zoom ([\d.]+) · Center (-?\d+), (-?\d+)/.exec(text)
  if (!match) throw new Error(`Unexpected camera readout: ${text}`)
  return { zoom: Number(match[1]), x: Number(match[2]), y: Number(match[3]) }
}

test('a letter hotkey reaches the action system', async () => {
  await expect(page.getByTestId('last-action')).toHaveText('none')
  await page.keyboard.press('e')
  await expect(page.getByTestId('last-action')).toHaveText('panel.economy')
})

test('the wheel zooms the map', async () => {
  const before = await readout(page)
  await page.mouse.move(800, 450)
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => (await readout(page)).zoom).toBeGreaterThan(before.zoom)
})

test('holding D pans the map right', async () => {
  await page.keyboard.press('Equal') // zoom in first so there is room to pan
  await expect.poll(async () => (await readout(page)).zoom).toBeGreaterThan(0.4)
  const before = await readout(page)
  await page.keyboard.down('d')
  await page.waitForTimeout(300)
  await page.keyboard.up('d')
  await expect.poll(async () => (await readout(page)).x).toBeGreaterThan(before.x)
})
