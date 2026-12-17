import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, showTooltip, startNewGame } from './launch-app'
import { selectCapital } from './map-helpers'
import { pause } from './navy-helpers'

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

interface ResearchHook {
  researchPool(amount: number): void
  building(province: string, building: string): void
}

/** Seirone's research pool at `amount`, through the e2e build's hook. */
async function setPool(amount: number): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (n) => (globalThis as unknown as { __e2eGame: ResearchHook }).__e2eGame.researchPool(n),
    amount,
  )
}

/** A finished `building` in `province`, through the e2e build's hook. */
async function build(province: string, building: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([p, b]) => (globalThis as unknown as { __e2eGame: ResearchHook }).__e2eGame.building(p!, b!),
    [province, building],
  )
}

/**
 * Runs the clock at x5 until a notice matching `text` pops up, reading (OK) any other notice on the way,
 * then pauses.
 */
async function runUntilNotice(text: RegExp): Promise<void> {
  const popup = page.getByTestId('event-popup')
  await page.keyboard.press('5')
  for (let i = 0; i < 40; i++) {
    if ((await page.getByRole('button', { name: 'Play' }).count()) > 0) {
      await page.getByRole('button', { name: 'Play' }).click()
    }
    await expect(popup).toBeVisible({ timeout: 30_000 })
    const found = text.test((await popup.textContent()) ?? '')
    if (found) return
    await page.getByTestId('event-option-ok').click()
    await expect(popup).toHaveCount(0)
  }
  throw new Error(`no notice matching ${text}`)
}

test('a pool of 6,000 finishes Crop Rotation I, the next level goes on, and the farm says so', async () => {
  test.slow()
  // A farm in the capital and a pool that covers a level I.
  await build('seirone', 'farm')
  await setPool(6000)
  await page.keyboard.press('r')
  const panel = page.getByTestId('research-panel')
  await expect(panel).toBeVisible()
  await expect(page.getByTestId('research-pool')).toHaveText('Pool: 6,000')
  await page.getByTestId('research-cell-crop_rotation_1').click()
  await expect(page.getByTestId('research-active')).toContainText('Crop Rotation I')

  await runUntilNotice(/Crop Rotation I finished/)
  await expect(page.getByTestId('event-popup')).toContainText('Next: Crop Rotation II.')
  await page.getByTestId('event-option-ok').click()
  await pause(page)
  await expect(page.getByTestId('research-cell-crop_rotation_1')).toHaveText('I ✓')
  await expect(page.getByTestId('research-cell-crop_rotation_2')).toHaveText(/^II ▶/)
  await expect(page.getByTestId('research-active')).toContainText('Crop Rotation II')

  await page.keyboard.press('r')
  await selectCapital(page)
  await showTooltip(page, 'produces-food')
  await expect(page.getByTestId('tooltip')).toContainText('Crop Rotation I: Farm efficiency +10%')
})
