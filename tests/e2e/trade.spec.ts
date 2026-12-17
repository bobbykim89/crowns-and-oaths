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

test('opening a route lists it in the Trade panel and the gold tooltip', async () => {
  await page.keyboard.press('t')
  await expect(page.getByTestId('trade-panel')).toBeVisible()
  await expect(page.getByTestId('trade-merchants')).toContainText('0 of 1')
  await page.getByTestId('trade-partner').selectOption('leon')
  await page.getByTestId('trade-good').selectOption('luxuries')
  await page.getByTestId('trade-direction-buy').click()
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-merchants')).toContainText('1 of 1')
  const route = page.getByTestId('trade-route-route-1')
  await expect(route).toContainText('Leon')
  await expect(route).toContainText('Buy luxuries')
  await showTooltip(page, 'stat-gold')
  await expect(page.getByTestId('tooltip')).toContainText('Routes opened')
})

test('F3 shows the trade routes', async () => {
  const button = page.getByRole('button', { name: 'Trade routes' })
  await page.keyboard.press('F3')
  await expect(button).toHaveAttribute('aria-pressed', 'true')
})
