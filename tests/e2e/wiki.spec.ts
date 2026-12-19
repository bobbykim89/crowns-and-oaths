import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, mapViewBox, startNewGame } from './launch-app'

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

const wiki = () => page.getByTestId('wiki-panel')
const articleTitle = () => wiki().locator('.wiki-article h2')

test('H opens the wiki with the cursor in the search box and pauses', async () => {
  await page.keyboard.press('Space')
  await expect(page.getByTestId('speed-display')).toHaveText('x1')
  await page.keyboard.press('h')
  await expect(wiki()).toBeVisible()
  await expect(page.getByRole('searchbox')).toBeFocused()
  await expect(page.getByTestId('speed-display')).toHaveText('Paused · x1')
})

test('typing in the search box never fires hotkeys', async () => {
  await page.keyboard.press('h')
  await page.keyboard.type('economy')
  await expect(page.getByTestId('economy-panel')).toHaveCount(0)
  await expect(wiki().getByRole('listitem').first()).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('economy')
})

test('a typo finds Hotkeys, whose table shows E for Economy', async () => {
  await page.keyboard.press('h')
  await page.keyboard.type('hotkys')
  await page.keyboard.press('Enter')
  await expect(articleTitle()).toHaveText('Hotkeys')
  const row = wiki().getByRole('row').filter({ hasText: 'Open Economy' })
  await expect(row.locator('kbd')).toHaveText(['E'])
})

test('following a link, then Back, returns to the first article', async () => {
  await page.keyboard.press('h')
  await expect(articleTitle()).toHaveText('Using the wiki')
  await wiki().locator('.wiki-link').first().click()
  await expect(articleTitle()).not.toHaveText('Using the wiki')
  await wiki().getByTitle('Back').click()
  await expect(articleTitle()).toHaveText('Using the wiki')
})

test('Esc closes the wiki from the search box', async () => {
  await page.keyboard.press('h')
  await expect(page.getByRole('searchbox')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(wiki()).toHaveCount(0)
})

test('clicking the map takes the cursor out of the search box, so hotkeys work again', async () => {
  await page.keyboard.press('h')
  await expect(page.getByRole('searchbox')).toBeFocused()
  const box = await mapViewBox(page)
  await page.mouse.click(box.x + 50, box.y + box.height / 2)
  await page.keyboard.press('e')
  await expect(page.getByTestId('economy-panel')).toBeVisible()
})
