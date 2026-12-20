import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
import { reveal } from './navy-helpers'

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
  building(province: string, building: string): void
}

test('a new mine hires on the 1st', async () => {
  // A month at x5 runs slowly on CI's software-rendered screen.
  test.setTimeout(90_000)
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: BuildingHook }).__e2eGame.building('koskenmaa', 'mine'),
  )
  const koskenmaa = await reveal(page, 'koskenmaa', false)
  await page.mouse.click(koskenmaa.x, koskenmaa.y)
  const panel = page.getByTestId('province-panel')
  await expect(panel.locator('h2')).toHaveText('Koskenmaa')
  await page.getByTestId('province-tab-buildings').click()
  const list = panel.locator('.building-list')
  // Finished, but nobody works there until the 1st.
  await expect(list).toContainText('Mine 0 / 10,000 jobs')

  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('date')).toHaveText(/February 149/, { timeout: 60_000 })
  await page.keyboard.press('Space')
  await expect(list).toContainText(/Mine [1-9][\d,]* \/ 10,000 jobs/)
})
