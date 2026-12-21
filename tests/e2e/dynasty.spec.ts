import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, setGold, startNewGame } from './launch-app'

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

test('the family shows in the Government panel', async () => {
  await page.keyboard.press('g')
  await expect(page.getByTestId('family-ruler')).toContainText('Queen Aldona II')
  await expect(page.getByTestId('family-spouse')).toContainText('Prince Tadas')
  await expect(page.getByTestId('family-heir')).toContainText('Prince Vilius')
  await expect(page.getByTestId('family-heir')).toContainText('(eldest son)')
})

test('a child sent to a monastery leaves the family', async () => {
  // 3 months of tax: just over the starting 100 since Phase 17c's populations.
  await setGold(page, 1_000)
  const gold = await page.getByTestId('stat-gold').textContent()
  await page.keyboard.press('g')
  const mindas = page.locator('[data-testid^="family-child-"]', { hasText: 'Prince Mindas' })
  await expect(mindas).toHaveCount(1)
  await mindas.locator('[data-testid^="plot-monastery-"]').click()
  await expect(
    page.locator('[data-testid^="family-child-"]', { hasText: 'Prince Mindas' }),
  ).toHaveCount(0)
  await expect(page.getByTestId('family-section')).not.toContainText('Mindas')
  await expect(page.getByTestId('stat-gold')).not.toHaveText(gold!)
})
