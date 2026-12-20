import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, setBattlePoints, startNewGame } from './launch-app'
import { selectCapital } from './map-helpers'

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

/** Runs the clock at x5 with the top bar's button. */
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

test('militia raised for a war go home at the peace', async () => {
  // A month at x5 runs slowly on CI's software-rendered screen.
  test.setTimeout(90_000)
  // Seirone at war with Aidmir, through the e2e build's hook.
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: { war(country: string): void } }).__e2eGame.war(
      'aidmir',
    ),
  )
  const popup = page.getByTestId('event-popup')
  await expect(popup).toContainText('War with Aidmir')
  await popup.getByRole('button').click()
  await selectCapital(page)
  await page.getByTestId('province-tab-army').click()
  await page.getByTestId('recruit-militia').click()
  await page.keyboard.press('m')
  const panel = page.getByTestId('military-panel')
  await expect(panel).toContainText(/Seirone: Militia ×1, \d+ days/)

  // A month on, the militia have joined Seirone's army.
  await play()
  await expect(panel).not.toContainText(/Militia ×1, \d+ days/, { timeout: 60_000 })
  await pause()

  // Months of battles, done at once: a white peace.
  await setBattlePoints(page, 60)
  await expect(page.getByTestId('military-war')).toContainText('Aidmir')
  await page.getByTestId('military-make-peace').click()
  await expect(page.getByTestId('peace-dialog')).toBeVisible()
  await page.getByTestId('peace-offer').click()
  await expect(popup).toContainText('Peace with Aidmir', { timeout: 10_000 })
  await page.getByTestId('event-option-ok').click()

  // The next day they go home.
  await play()
  await expect(popup).toContainText('1 levy regiment went home', { timeout: 10_000 })
  await page.getByTestId('event-option-ok').click()
  await pause()

  // Seirone's army keeps its Pikemen, with no Militia left. The Military panel is still open.
  await expect(panel).toBeVisible()
  await page.locator('[data-testid^="military-army-"]').first().click()
  const army = page.getByTestId('army-panel')
  await expect(army).toContainText('Pikemen')
  await expect(army).not.toContainText('Militia')
})
