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

interface ResearchHook {
  finishResearch(project: string): void
}

/** `project` finished at once for Seirone, through the e2e build's hook. */
async function finishResearch(project: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (id) => (globalThis as unknown as { __e2eGame: ResearchHook }).__e2eGame.finishResearch(id),
    project,
  )
}

test("Naval Docks I lets Torvik's military port hold 30 warships, and says so", async () => {
  await page.keyboard.press('Home')
  const torvik = await reveal(page, 'torvik', false)
  await page.mouse.click(torvik.x, torvik.y)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText('Torvik')
  await page.getByTestId('province-tab-navy').click()
  await expect(page.getByTestId('port-warships')).toHaveText(/^Warships \d+ of 25$/)
  await expect(page.getByTestId('port-research')).toHaveCount(0)

  await finishResearch('naval_docks_1')
  await expect(page.getByTestId('port-warships')).toHaveText(/^Warships \d+ of 30$/)
  await expect(page.getByTestId('port-research')).toHaveText(
    'Naval Docks I: Military port capacity +5',
  )
  // The Military tab shows it done.
  await page.keyboard.press('r')
  await page.getByTestId('research-tab-military').click()
  await expect(page.getByTestId('research-cell-naval_docks_1')).toHaveText('I ✓')
})
