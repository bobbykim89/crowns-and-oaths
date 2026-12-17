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

const date = () => page.getByTestId('date')

test('paused at start, the date stays put', async () => {
  await expect(date()).toHaveText('1 January 149')
  await page.waitForTimeout(1000)
  await expect(date()).toHaveText('1 January 149')
})

test('at x5 the date moves; paused again, it stops', async () => {
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(date()).not.toHaveText('1 January 149', { timeout: 2000 })
  await page.keyboard.press('Space')
  const stopped = await date().textContent()
  await page.waitForTimeout(1000)
  await expect(date()).toHaveText(stopped!)
})

test('the game menu holds time until it closes', async () => {
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(date()).not.toHaveText('1 January 149', { timeout: 2000 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Game menu' })).toBeVisible()
  const held = await date().textContent()
  await page.waitForTimeout(1000)
  await expect(date()).toHaveText(held!)
  await page.keyboard.press('Escape')
  await expect(date()).not.toHaveText(held!, { timeout: 2000 })
})
