import { cpSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'

test('the app starts through the loading screen to the map', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await startNewGame(page)
  await expect(page.getByTestId('date')).toHaveText('1 January 149')
  await expect(page.getByTestId('loading-screen')).toHaveCount(0)
  await app.close()
})

test('a broken base pack shows the error screen naming the file', async () => {
  const root = mkdtempSync(join(tmpdir(), 'crowns-content-'))
  cpSync('content/base', join(root, 'base'), { recursive: true })
  writeFileSync(join(root, 'base', 'common', 'speeds.json'), '{')

  const app = await launchApp({ env: { CROWNS_CONTENT_DIR: root } })
  const page = await app.firstWindow()
  const error = page.getByTestId('error-screen')
  await expect(error).toContainText("The game's data could not be loaded")
  await expect(error).toContainText('common/speeds.json')

  const closed = new Promise<void>((resolve) => app.once('close', () => resolve()))
  // As with Exit Game, the app may close before Playwright finishes the click; that's the outcome under test.
  await page
    .getByRole('button', { name: 'Quit' })
    .click()
    .catch((e: unknown) => {
      if (!String(e).includes('has been closed')) throw e
    })
  await closed
})
