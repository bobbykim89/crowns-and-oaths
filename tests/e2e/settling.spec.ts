import { expect, test, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
import { nextDay, pause, reveal } from './navy-helpers'

// Settling land that broke away: Seirone's Torvik breaks away, and Seirone, its neighbour, settles it back.

/** One of the e2e build's game hooks, called with `args`. */
async function hook(page: Page, name: string, ...args: unknown[]): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([n, a]) =>
      (globalThis as unknown as { __e2eGame: Record<string, (...x: unknown[]) => void> }).__e2eGame[
        n as string
      ]!(...(a as unknown[])),
    [name, args] as const,
  )
}

test('a province that broke away is settled back', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await startNewGame(page)
  await pause(page)
  await hook(page, 'breakAway', 'torvik')

  const at = await reveal(page, 'torvik', false)
  await page.mouse.click(at.x, at.y)
  const panel = page.getByTestId('province-panel')
  await expect(panel.getByRole('heading', { name: 'Torvik' })).toBeVisible()
  const section = page.getByTestId('colony-section')
  await expect(section.getByRole('heading', { name: /^Settling/ })).toBeVisible()
  const action = page.getByTestId('colony-action')
  await expect(action).toHaveText('Settle 50 gold · 20 food · 1,000 manpower · 12 months')
  await action.click()
  await expect(section).toContainText('Settling: 12 months left')

  // The Decisions panel's Ongoing section follows it.
  await page.keyboard.press('c')
  await expect(page.getByTestId('ongoing')).toContainText('Settling Torvik')
  await page.keyboard.press('c')

  await hook(page, 'finishSite', 'torvik', null)
  await nextDay(page)
  await expect(page.getByTestId('event-popup')).toContainText('Torvik settled')
  await page.getByTestId('event-option-ok').click()
  // Seirone's again, and a core: no Settling section and no "Not a core" line.
  await expect(section).toHaveCount(0)
  await expect(panel).toContainText('Seirone')
  await expect(page.getByTestId('province-core')).toHaveCount(0)
  await app.close()
})
