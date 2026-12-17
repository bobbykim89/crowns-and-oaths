import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, mapViewBox, readCamera, startNewGame } from './launch-app'
import { mapSize } from './map-helpers'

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

/** Where world x `wx` is on screen, in map-view pixels. */
async function screenX(wx: number): Promise<number> {
  const box = await mapViewBox(page)
  const c = await readCamera(page)
  return box.width / 2 + (wx - c.centerX) * c.zoom
}

/** The province panel's right edge, in map-view pixels. */
async function panelEdge(): Promise<number> {
  const box = await mapViewBox(page)
  const panel = await page.getByTestId('province-panel').boundingBox()
  if (!panel) throw new Error('The province panel is not open')
  return panel.x + panel.width - box.x
}

/** Clicks the map at a map-view point and returns the world x under it. */
async function clickView(x: number, y: number): Promise<number> {
  const box = await mapViewBox(page)
  const c = await readCamera(page)
  await page.mouse.click(box.x + x, box.y + y)
  return c.centerX + (x - box.width / 2) / c.zoom
}

/** Waits until the camera stops moving (two reads 100 ms apart agree) and returns its center x. */
async function settledCenterX(): Promise<number> {
  let last = (await readCamera(page)).centerX
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(100)
    const now = (await readCamera(page)).centerX
    if (now === last) return now
    last = now
  }
  throw new Error('The camera never stopped moving')
}

test('zoomed all the way out, the map fills the map view', async () => {
  for (let i = 0; i < 40; i++) await page.keyboard.press('PageDown')
  const box = await mapViewBox(page)
  const { zoom } = await readCamera(page)
  const across = zoom * mapSize.width
  const down = zoom * mapSize.height
  expect(across).toBeGreaterThanOrEqual(box.width - 0.5)
  expect(down).toBeGreaterThanOrEqual(box.height - 0.5)
  expect(Math.min(across - box.width, down - box.height)).toBeLessThan(0.5)
})

test('a province clicked where the province panel opens slides clear of it', async () => {
  const box = await mapViewBox(page)
  const clicked = await clickView(100, box.height / 2)
  await expect(page.getByTestId('province-panel')).toBeVisible()
  const target = (await panelEdge()) + 48
  await expect.poll(() => screenX(clicked)).toBeGreaterThan(target - 2)
  await expect.poll(() => screenX(clicked)).toBeLessThan(target + 2)

  // Another click with the panel already open moves nothing.
  const before = await settledCenterX() // the slide may still be easing in its last 2 px
  await clickView(box.width / 2, box.height / 2)
  await page.waitForTimeout(300)
  expect((await readCamera(page)).centerX).toBe(before)
})

test('with the province panel open, the map edge scrolls out from under it; closing it slides back', async () => {
  const box = await mapViewBox(page)
  await clickView(box.width / 2, box.height / 2)
  await expect(page.getByTestId('province-panel')).toBeVisible()

  await page.keyboard.down('KeyA')
  await settledCenterX()
  await page.keyboard.up('KeyA')
  const edge = await panelEdge()
  expect(Math.abs((await screenX(0)) - edge)).toBeLessThan(2)

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('province-panel')).toHaveCount(0)
  await expect.poll(async () => Math.abs(await screenX(0))).toBeLessThan(1)
})
