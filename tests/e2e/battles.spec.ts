import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { MAX_ZOOM } from '../../src/input/tuning'
import { launchApp, raiseRevolt, readCamera, startNewGame } from './launch-app'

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

type Spot = { x: number; y: number } | null
interface ArmyHook {
  counterAt(id: string): Spot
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

/**
 * Runs the clock at x5 with the top bar's button. It doesn't wait to see it running: a notice that arrives
 * at once shows the clock paused again.
 */
async function play(): Promise<void> {
  await page.keyboard.press('5')
  await page.getByRole('button', { name: 'Play' }).click()
}

/** Pauses the clock if it is running. */
async function pause(): Promise<void> {
  const button = page.getByRole('button', { name: 'Pause' })
  if ((await button.count()) > 0) await button.click()
  await expect(page.getByTestId('speed-display')).toHaveText('Paused · x5')
}

/** Screen pixels below a province's centre that miss the counters standing on it. */
const BELOW_COUNTERS = 24

test('a revolt raises rebels; marching on them wins the battle and ends the revolt', async () => {
  // A month of game time zoomed all the way in: slow on CI's software renderer, where frames are slow.
  test.slow()
  // Koskenmaa, beside Seirone's capital where its Army 1 stands, is Seirone's.
  await raiseRevolt(page, 'koskenmaa')
  await play()
  const popup = page.getByTestId('event-popup')
  await expect(popup).toContainText('Rebels rise in Koskenmaa', { timeout: 10_000 })
  await page.getByTestId('event-option-ok').click()
  await expect(popup).toHaveCount(0)
  // The notice only held the clock: pause it before ordering the march.
  await pause()

  // Zoomed all the way in, the capital's and Koskenmaa's centres are far apart.
  for (let i = 0; i < 40 && (await readCamera(page)).zoom < MAX_ZOOM; i++) {
    await page.keyboard.press('PageUp')
  }
  await page.keyboard.press('Home')
  const counter = await spot('counterAt', 'army-1')
  await page.mouse.click(counter.x, counter.y)
  await expect(page.getByTestId('army-panel')).toContainText('Army 1 of Seirone')
  const to = await spot('provinceCentre', 'koskenmaa')
  await page.mouse.click(to.x, to.y + BELOW_COUNTERS, { button: 'right' })
  await expect(page.getByTestId('army-panel')).toContainText(/marching to Koskenmaa/)

  await play()
  await expect(popup).toContainText('Victory at Koskenmaa', { timeout: 60_000 })
  await expect(popup).toContainText('The rebels were annihilated.')
  await page.getByTestId('event-option-ok').click()

  await page.mouse.click(to.x, to.y + BELOW_COUNTERS)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText('Koskenmaa')
  await expect(page.getByTestId('province-revolt')).toHaveCount(0)
})
