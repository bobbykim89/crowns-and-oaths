import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, waitForMap } from './launch-app'
import { selectCapital } from './map-helpers'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await waitForMap(page)
})

test.afterEach(async () => {
  await app.close()
})

/** The first number in a line such as "+412.5 (eats 300.0)". */
const firstNumber = (text: string | null) =>
  Number(/[+-]?[\d,.]+/.exec(text ?? '')![0].replace(/,/g, ''))

test('building a farm in the capital pays for it, finishes, and raises its food', async () => {
  await selectCapital(page)
  const panel = page.getByTestId('province-panel')
  const food = firstNumber(await page.getByTestId('produces-food').textContent())
  await expect(page.getByTestId('stat-gold')).toHaveText(/^Gold 100 /)

  // The game starts paused: the build is paid for at once all the same.
  await page.getByTestId('build-button-farm').click()
  await expect(page.getByTestId('stat-gold')).toHaveText(/^Gold 50 /)
  await expect(page.getByTestId('construction')).toContainText('Farm')

  // At level 5 a farm takes 80 days; x5 runs 10 days a second.
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('construction')).toHaveCount(0, { timeout: 20_000 })
  await page.keyboard.press('Space')
  await expect(panel.locator('.building-list')).toContainText('Farm')
  expect(firstNumber(await page.getByTestId('produces-food').textContent())).toBeGreaterThan(food)
})

test('the capital offers a farm, but not a second royal palace', async () => {
  await selectCapital(page)
  await expect(page.getByTestId('build-button-farm')).toBeVisible()
  await expect(page.getByTestId('build-royal_palace')).toContainText('Already built here')
  await expect(page.getByTestId('build-button-royal_palace')).toHaveCount(0)
})
