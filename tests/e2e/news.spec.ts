import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'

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

interface NewsHook {
  setAi(on: boolean): void
  declare(attacker: string, target: string): void
}

/** Calls one of the e2e build's hooks. */
async function hook<K extends keyof NewsHook>(name: K, ...args: Parameters<NewsHook[K]>) {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([n, a]) => {
      const game = (
        globalThis as unknown as { __e2eGame: Record<string, (...x: unknown[]) => void> }
      ).__e2eGame
      game[n]!(...a)
    },
    [name, args] as const,
  )
}

test('news from abroad is a card that closes by itself without stopping the clock', async () => {
  await hook('setAi', false)
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  // Aidmir borders Seirone; Seirone has no treaty with Mercia (Dagoria would draw in Seirone's federation).
  await hook('declare', 'aidmir', 'mercia')

  const card = page.getByTestId('news-card')
  await expect(card).toBeVisible()
  await expect(card).toContainText('Aidmir declared war on Mercia')
  await expect(page.getByTestId('event-popup')).toHaveCount(0)
  const date = page.getByTestId('date')
  const shown = await date.textContent()
  await expect(date).not.toHaveText(shown!)
  await expect(card).toBeVisible()
  await expect(card).toHaveCount(0, { timeout: 15_000 })
})

test('news cards step left of an open side panel', async () => {
  await hook('setAi', false)
  await page.keyboard.press('t')
  const panel = page.locator('.side-panel')
  await expect(panel).toBeVisible()
  await hook('declare', 'aidmir', 'mercia')
  const stack = page.getByTestId('news-cards')
  await expect(page.getByTestId('news-card')).toBeVisible()
  const panelBox = (await panel.boundingBox())!
  const stackBox = (await stack.boundingBox())!
  expect(stackBox.x + stackBox.width).toBeLessThanOrEqual(panelBox.x)
})
