import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { fireEvent, launchApp, setGold, showTooltip, startNewGame } from './launch-app'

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

test('an event holds the clock until it is answered', async () => {
  // Koskenmaa is one of Seirone's provinces.
  await fireEvent(page, 'famine', 'koskenmaa')
  const popup = page.getByTestId('event-popup')
  await expect(popup).toBeVisible()
  await expect(popup).toContainText('Famine in Koskenmaa')

  // Space is ignored while it waits, and no time passes.
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('speed-display')).toHaveText('Paused · x5')
  await page.waitForTimeout(2000)
  await expect(page.getByTestId('date')).toHaveText('1 January 149')

  await page.getByTestId('event-option-fend').click()
  await expect(popup).toHaveCount(0)
  // Its stability push waits for the 1st, and the tooltip says so.
  await showTooltip(page, 'stat-stability')
  await expect(page.getByTestId('tooltip')).toContainText('Events -5 on the 1st')
  await page.mouse.move(0, 0)
  await page.keyboard.press('Space')
  await expect(page.getByTestId('date')).not.toHaveText('1 January 149', { timeout: 10_000 })
  await page.keyboard.press('Space')
})

test('the royal festival is taken from the Decisions panel', async () => {
  // 3 months of tax: just over the starting 100 since Phase 17c's populations.
  await setGold(page, 1_000)
  const gold = await page.getByTestId('stat-gold').textContent()
  await page.keyboard.press('c')
  await page.getByTestId('take-royal_festival').click()
  await expect(page.getByTestId('stat-gold')).not.toHaveText(gold!)
  await expect(page.getByTestId('take-royal_festival')).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByTestId('decision-royal_festival')).toContainText(
    'Cooldown: 60 months left',
  )
  await showTooltip(page, 'stat-stability')
  await expect(page.getByTestId('tooltip')).toContainText('Hold a royal festival +10')
})
