import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, showTooltip, startNewGame } from './launch-app'
import { selectCapital } from './map-helpers'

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

const stat = (id: string) => page.getByTestId(`stat-${id}`)

test('gold and food change once a month has run', async () => {
  const gold = await stat('gold').textContent()
  expect(gold).toMatch(/^Gold 100 /)
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  // x5 runs 10 days a second: February arrives in about three seconds.
  await expect(page.getByTestId('date')).toContainText('February', { timeout: 10_000 })
  await page.keyboard.press('Space')
  await expect(stat('gold')).not.toHaveText(gold!)
  await expect(stat('gold')).toHaveText(/^Gold [\d,]+ \+\d/)
  await expect(stat('food')).toHaveText(/[+-]\d/)
})

test('the gold tooltip shows tax and its link opens the wiki', async () => {
  await showTooltip(page, 'stat-gold')
  const tooltip = page.getByTestId('tooltip')
  await expect(tooltip).toContainText('Tax')
  // The mouse crosses from the number into the tooltip, which stays open, and follows its link.
  await tooltip.getByRole('button', { name: 'See Gold and tax' }).click()
  await expect(tooltip).toHaveCount(0)
  await expect(page.getByTestId('wiki-panel').locator('.wiki-article h2')).toHaveText(
    'Gold and tax',
  )
})

test('the capital shows its population and royal palace', async () => {
  await selectCapital(page)
  const panel = page.getByTestId('province-panel')
  await expect(panel).toContainText('Population')
  await expect(panel).toContainText('Produces per month')
  await page.getByTestId('province-tab-buildings').click()
  await expect(panel).toContainText('Royal palace')
})
