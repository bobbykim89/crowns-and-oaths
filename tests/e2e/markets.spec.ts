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

interface BuildingHook {
  building(province: string, building: string, staffed?: boolean): void
}

test('a market pays its gold on the 1st', async () => {
  // A month at x5 runs slowly on CI's software-rendered screen.
  test.setTimeout(90_000)
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  // A staffed market in Seirone's capital, earning from the 2nd of January.
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: BuildingHook }).__e2eGame.building(
      'seirone',
      'market',
      true,
    ),
  )
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('date')).toHaveText(/February 149/, { timeout: 60_000 })
  await page.keyboard.press('Space')

  await showTooltip(page, 'stat-gold')
  const row = page.getByTestId('tooltip').locator('tr', { hasText: 'Markets' })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText(/\+\d/)
})
