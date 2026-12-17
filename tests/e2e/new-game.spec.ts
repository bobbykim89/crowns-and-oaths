import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { fall, launchApp, startNewGame, toYearEnd } from './launch-app'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.getByTestId('title-screen')).toBeVisible()
})

test.afterEach(async () => {
  await app.close()
})

test('start as Leon on Expert from the title screen', async () => {
  await startNewGame(page, { province: 'leon', difficulty: 'Expert' })
  await expect(page.getByTestId('date')).toHaveText('1 January 149')
  // Leon's meter is the bond with its colonies.
  await expect(page.getByTestId('stat-faction')).toContainText('Bond')
})

test('Exit to title, then a new game starts fresh', async () => {
  await startNewGame(page)
  await page.keyboard.press('Space')
  await expect(page.getByTestId('date')).not.toHaveText('1 January 149', { timeout: 10_000 })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Exit to title' }).click()
  await page.getByRole('button', { name: 'Leave' }).click()
  await expect(page.getByTestId('title-screen')).toBeVisible()
  await startNewGame(page)
  await expect(page.getByTestId('date')).toHaveText('1 January 149')
})

test('a fallen realm shows its summary, and Back to title returns to the title', async () => {
  await startNewGame(page)
  await fall(page)
  await page.keyboard.press('Space')
  const summary = page.getByTestId('summary-screen')
  await expect(summary.locator('h1')).toHaveText('The realm has fallen', { timeout: 10_000 })
  await expect(summary).toContainText('Fate')
  await page.getByRole('button', { name: 'Back to title' }).click()
  await expect(page.getByTestId('title-screen')).toBeVisible()
})

test('the year 500 asks, and End campaign shows the summary', async () => {
  await startNewGame(page)
  await toYearEnd(page)
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog', { name: 'The year 500' })).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'End campaign' }).click()
  await expect(page.getByTestId('summary-screen').locator('h1')).toHaveText('The campaign is over')
})
