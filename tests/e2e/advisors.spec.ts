import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, showTooltip, startNewGame } from './launch-app'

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

test('hiring a chief of treasury pays a salary, and firing empties the post', async () => {
  await page.keyboard.press('g')
  const post = page.getByTestId('advisor-post-treasury')
  await post.locator('[data-testid^="hire-"]').first().click()
  await expect(page.getByTestId('fire-treasury')).toBeVisible()
  await expect(post).not.toContainText('— empty —')
  await page.keyboard.press('g')
  await expect(page.getByTestId('government-panel')).toHaveCount(0)

  // A day or more of salary, then the gold tooltip names it.
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('date')).not.toHaveText('1 January 149', { timeout: 10_000 })
  await page.keyboard.press('Space')
  await showTooltip(page, 'stat-gold')
  await expect(page.getByTestId('tooltip')).toContainText('Advisors')

  await page.keyboard.press('g')
  await page.getByTestId('fire-treasury').click()
  await expect(post).toContainText('— empty —')
  await expect(page.getByTestId('fire-treasury')).toHaveCount(0)
})

test('manpower shows in the top bar', async () => {
  const manpower = page.getByTestId('stat-manpower')
  // The pool and its maximum.
  await expect(manpower).toHaveText(/^Manpower [\d,]+ \/ [\d,]+$/)
  await expect(manpower).not.toHaveClass(/greyed/)
})
