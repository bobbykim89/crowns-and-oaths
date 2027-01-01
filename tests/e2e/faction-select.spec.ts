import { expect, test, type Page } from '@playwright/test'
import { launchApp, waitForMap } from './launch-app'

/** Clicks the centre of `province` (by key) on faction select's map. */
async function choose(page: Page, province: string): Promise<void> {
  const at = await page.evaluate(
    (key) =>
      (
        globalThis as unknown as {
          __e2e: { provinceCentre(key: string): { x: number; y: number } | null }
        }
      ).__e2e.provinceCentre(key),
    province,
  )
  if (!at) throw new Error(`no province "${province}"`)
  await page.mouse.click(at.x, at.y)
}

test('faction select rates each Kush kingdom on its own, and says why', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await page.getByRole('button', { name: 'New game' }).click()
  await waitForMap(page)
  const summary = page.getByTestId('faction-summary')

  await choose(page, 'gorvana')
  await expect(summary).toContainText('Gorvana')
  await expect(summary).toContainText('How hard the start is: ★★★')
  await expect(summary).toContainText('− No ore of its own')

  await choose(page, 'shvetapur')
  await expect(summary).toContainText('Shvetapur')
  await expect(summary).toContainText('How hard the start is: ★☆☆')
  await expect(summary).not.toContainText('No ore of its own')
  await app.close()
})

test('at 1280 x 720 the longest list still leaves a difficulty level and Play in reach', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1280, 720))
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(1280)
  await page.getByRole('button', { name: 'New game' }).click()
  await waitForMap(page)

  await choose(page, 'leon')
  const summary = page.getByTestId('faction-summary')
  await expect(summary.locator('.start-reasons li')).toHaveCount(7)
  await page.screenshot({ path: test.info().outputPath('leon-1280x720.png') })
  await page.getByRole('button', { name: 'Expert' }).click()
  await expect(page.getByRole('button', { name: 'Expert' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.keyboard.press('b')
  await expect(page.getByTestId('faction-heritage')).toContainText('Explorers')
  await app.close()
})
