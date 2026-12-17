import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
import { nextDay, pause, reveal } from './navy-helpers'

/** Moves the player's site in `province` on through the e2e build's hook. */
async function finishSite(page: Page, province: string, response: string | null): Promise<void> {
  await page.evaluate(
    ([key, answer]) =>
      (
        globalThis as unknown as {
          __e2eGame: { finishSite(province: string, response: string | null): void }
        }
      ).__e2eGame.finishSite(key, answer),
    [province, response] as const,
  )
}

/** Sets one of the player's stocks through the e2e build's hook. */
async function setStock(page: Page, stock: string, amount: number): Promise<void> {
  await page.evaluate(
    ([id, value]) =>
      (
        globalThis as unknown as { __e2eGame: { stock(stock: string, amount: number): void } }
      ).__e2eGame.stock(id, value),
    [stock, amount] as const,
  )
}

test('Leon explores and settles Ombrasi, and the bond rises for the new colony', async () => {
  // A copy of the base pack that starts as Leon.
  const root = mkdtempSync(join(tmpdir(), 'crowns-content-'))
  cpSync('content/base', join(root, 'base'), { recursive: true })
  const scenario = join(root, 'base', 'scenarios', '149', 'scenario.json')
  writeFileSync(
    scenario,
    readFileSync(scenario, 'utf8').replace(
      '"defaultCountry": "seirone"',
      '"defaultCountry": "leon"',
    ),
  )
  const app = await launchApp({ env: { CROWNS_CONTENT_DIR: root } })
  const page = await app.firstWindow()
  await startNewGame(page)
  await pause(page)
  await setStock(page, 'gold', 500)
  await setStock(page, 'food', 500)

  const at = await reveal(page, 'ombrasi', false)
  await page.mouse.click(at.x, at.y)
  const panel = page.getByTestId('province-panel')
  await expect(panel.getByRole('heading', { name: 'Ombrasi' })).toBeVisible()
  const action = page.getByTestId('colony-action')
  await expect(action).toHaveText('Explore 45 gold · 15 food · 6 months')
  await action.click()
  await expect(panel).toContainText('Exploring: 6 months left')

  await finishSite(page, 'ombrasi', 'welcome')
  await expect(page.getByTestId('event-popup')).toContainText('Ombrasi explored')
  await page.getByTestId('event-option-ok').click()
  await expect(panel).toContainText('The natives welcome us')
  await expect(action).toHaveText('Settle 75 gold · 30 food · 1,500 manpower · 9 months')
  await action.click()
  await expect(panel).toContainText('Settling: 9 months left')

  await finishSite(page, 'ombrasi', null)
  await nextDay(page)
  await expect(page.getByTestId('event-popup')).toContainText('Ombrasi settled')
  await page.getByTestId('event-option-ok').click()
  await expect(panel).toContainText('Colony · Bond with Colonies')

  await page.keyboard.press('b')
  await expect(page.getByTestId('faction-panel')).toContainText('Colonies settled +3')
  await app.close()
})
