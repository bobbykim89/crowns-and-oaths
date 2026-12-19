import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { cedeIntegrable, finishIntegration, launchApp, startNewGame } from './launch-app'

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

/** The player's gold set through the e2e build's hook. */
async function setGold(amount: number): Promise<void> {
  await page.evaluate(
    (value) =>
      (
        globalThis as unknown as { __e2eGame: { stock(stock: string, amount: number): void } }
      ).__e2eGame.stock('gold', value),
    amount,
  )
}

test('integrate a conquered province', async () => {
  // Aidmir's Villeas, beside Seirone, handed to Seirone and free to start integrating today.
  await cedeIntegrable(page, 'villeas')
  await setGold(500)

  // The Economy panel lists it; its row opens its province.
  await page.keyboard.press('e')
  const row = page.getByTestId('economy-non-core')
  await expect(row).toContainText('Villeas')
  await expect(row).toContainText('Can integrate now')
  await row.click()
  await expect(page.getByTestId('province-core')).toContainText('Not a core')
  const integrate = page.getByTestId('province-integrate')
  await expect(integrate).toContainText('Integrate: 75 gold, 18 months')
  await expect(integrate).not.toHaveAttribute('aria-disabled', 'true')
  await integrate.click()
  await expect(page.getByTestId('province-integration')).toContainText(
    'Integrating: 0 of 18 months',
  )

  // Months of integrating, done at once: the next day makes it a core, with a notice.
  await finishIntegration(page, 'villeas')
  await page.keyboard.press('5')
  await page.getByRole('button', { name: 'Play' }).click()
  const popup = page.getByTestId('event-popup')
  await expect(popup).toContainText('Integration of Villeas is complete', { timeout: 10_000 })
  await page.getByTestId('event-option-ok').click()
  await expect(popup).toHaveCount(0)
  await expect(page.getByTestId('province-core')).toHaveCount(0)
})
