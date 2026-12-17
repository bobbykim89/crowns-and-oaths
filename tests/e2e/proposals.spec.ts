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

interface ProposalsHook {
  relation(country: string, points: number): void
  propose(from: string, treaty: string): void
}

/** Calls one of the e2e build's hooks. */
async function hook<K extends keyof ProposalsHook>(name: K, ...args: Parameters<ProposalsHook[K]>) {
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

test("an AI's treaty proposal opens a dialog, and signing lists the treaty in the Diplomacy panel", async () => {
  await hook('relation', 'leon', 100)
  await hook('propose', 'leon', 'nonAggression')

  const popup = page.getByTestId('event-popup')
  await expect(popup).toBeVisible()
  await expect(popup).toContainText('Leon')
  await expect(popup).toContainText('Non-aggression pact')
  await page.getByTestId('event-option-accept').click()
  await expect(popup).toHaveCount(0)

  await page.keyboard.press('f')
  await expect(page.getByTestId('diplomacy-panel')).toBeVisible()
  await expect(page.getByTestId('diplomacy-row-leon')).toContainText('Non-aggression pact')
})
