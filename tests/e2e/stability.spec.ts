import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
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

test('very high tax lowers stability over the months', async () => {
  await expect(page.getByTestId('stat-stability')).toHaveText('Stability 55')
  await page.keyboard.press('g')
  await page.getByTestId('tax-very_high').click()
  await expect(page.getByTestId('tax-very_high')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('g')
  await expect(page.getByTestId('government-panel')).toHaveCount(0)

  // Queen Aldona's Wise and Benevolent trait adds 5. x5 runs 10 days a second; on 1 February
  // stability moves 2 toward its new target of 35.
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('stat-stability')).toHaveText(/^Stability 53 -2/, {
    timeout: 20_000,
  })
  await page.keyboard.press('Space')
})

test('F6 colors the map by stability', async () => {
  await page.keyboard.press('F6')
  await expect(page.getByTitle('Stability (F6)')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('F1')
  await expect(page.getByTitle('Political (F1)')).toHaveAttribute('aria-pressed', 'true')
})

test('the capital shows its stability and no revolt risk', async () => {
  await selectCapital(page)
  await expect(page.getByTestId('province-stability')).toContainText('Stability')
  await expect(page.getByTestId('province-risk')).toHaveText('Revolt risk: none')
})
