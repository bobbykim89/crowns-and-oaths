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

interface WarsHook {
  setAi(on: boolean): void
  alliance(country: string): void
  declare(attacker: string, target: string): void
}

/** Calls one of the e2e build's hooks. */
async function hook<K extends keyof WarsHook>(name: K, ...args: Parameters<WarsHook[K]>) {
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

test("an ally's war asks the player to join, joining puts it in the war, and L opens the World log", async () => {
  await hook('setAi', true)
  // Seirone allied with Leon; Leon declares on Aidmir.
  await hook('alliance', 'leon')
  await hook('declare', 'leon', 'aidmir')

  const popup = page.getByTestId('event-popup')
  await expect(popup).toBeVisible()
  await expect(popup).toContainText('Leon')
  await page.getByTestId('event-option-accept').click()
  await expect(popup).toHaveCount(0)

  await page.keyboard.press('m')
  await expect(page.getByTestId('military-war')).toContainText('Aidmir')

  await page.keyboard.press('l')
  const log = page.getByTestId('world-log-panel')
  await expect(log).toBeVisible()
  await expect(log.getByTestId('world-log-row').first()).toContainText('Aidmir')
})
