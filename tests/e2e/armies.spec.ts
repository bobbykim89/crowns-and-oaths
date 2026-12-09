import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { MAX_ZOOM } from '../../src/input/tuning'
import { launchApp, readCamera, waitForMap } from './launch-app'
import { selectCapital } from './map-helpers'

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
interface ArmyHook {
  counterAt(army: string): Spot
  provinceCentre(key: string): Spot
}

/** A point in window coordinates read through the e2e build's hook. */
async function spot(
  read: 'counterAt' | 'provinceCentre',
  id: string,
): Promise<{ x: number; y: number }> {
  const at = await page.evaluate(
    ([method, arg]) => (globalThis as unknown as { __e2e: ArmyHook }).__e2e[method](arg),
    [read, id] as const,
  )
  if (!at) throw new Error(`no ${read} for ${id}`)
  return at
}

test('recruiting a regiment shows it training in the Military panel', async () => {
  await selectCapital(page)
  // Seirone's cheapest unit; the game starts paused, and recruiting is paid at once.
  await page.getByTestId('recruit-militia').click()
  await page.keyboard.press('m')
  const panel = page.getByTestId('military-panel')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText(/Seirone: Militia ×1, \d+ days/)
})

test('selecting an army and right-clicking moves it, showing the path and days', async () => {
  // Seirone's Army 1 stands in its capital; Koskenmaa, beside it, is Seirone's too. Zoomed all the way in,
  // their centres are far apart.
  for (let i = 0; i < 40 && (await readCamera(page)).zoom < MAX_ZOOM; i++) {
    await page.keyboard.press('PageUp')
  }
  await page.keyboard.press('Home')
  const counter = await spot('counterAt', 'army-1')
  // Hovering the counter shows its tooltip.
  await page.mouse.move(counter.x, counter.y)
  const tooltip = page.getByTestId('counter-tooltip')
  await expect(tooltip).toContainText('Army 1 of Seirone')
  await expect(tooltip).toContainText(/Soldiers [\d,]+ \/ [\d,]+/)
  await page.mouse.click(counter.x, counter.y)
  const panel = page.getByTestId('army-panel')
  await expect(panel).toContainText('Army 1 of Seirone')
  const to = await spot('provinceCentre', 'koskenmaa')
  await page.mouse.click(to.x, to.y, { button: 'right' })
  await expect(panel).toContainText(/marching to Koskenmaa, \d+ days?/)
})
