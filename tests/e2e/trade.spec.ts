import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, showTooltip, startNewGame } from './launch-app'

type BuildingHook = { building(province: string, building: string, staffed: boolean): void }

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

test('opening a route lists it in the Trade panel and the gold tooltip', async () => {
  await page.keyboard.press('t')
  await expect(page.getByTestId('trade-panel')).toBeVisible()
  await expect(page.getByTestId('trade-merchants')).toContainText('0 of 1')
  await page.getByTestId('trade-partner').selectOption('leon')
  await page.getByTestId('trade-good').selectOption('luxuries')
  await page.getByTestId('trade-direction-buy').click()
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-merchants')).toContainText('1 of 1')
  const route = page.getByTestId('trade-route-route-1')
  await expect(route).toContainText('Leon')
  await expect(route).toContainText('Buy luxuries')
  await showTooltip(page, 'stat-gold')
  await expect(page.getByTestId('tooltip')).toContainText('Routes opened')
})

test('the best deals fill in a new route, which opens at the price shown', async () => {
  await page.keyboard.press('t')
  const deal = page.locator('[data-testid^="trade-deal-"]').first()
  const id = (await deal.getAttribute('data-testid'))!
  const [, partner, direction, good] = /^trade-deal-(.+)-(buy|sell)-(.+)$/.exec(id)!
  const price = await deal.locator('td').nth(2).innerText()
  await deal.click()
  await expect(page.getByTestId('trade-partner')).toHaveValue(partner!)
  await expect(page.getByTestId('trade-good')).toHaveValue(good!)
  await expect(page.getByTestId(`trade-direction-${direction}`)).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByTestId('trade-forecast')).toContainText(`Price there: ${price}`)
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-route-route-1')).toContainText(`Price ${price}`)
  // It is open now, so no longer a deal.
  await expect(page.getByTestId(id)).toHaveCount(0)
})

test('a sea route to an inland kingdom says where its goods land', async () => {
  // A kingdom of its own: the other tests play Seirone.
  await app.close()
  app = await launchApp()
  page = await app.firstWindow()
  await startNewGame(page, { province: 'mercia' })
  await page.keyboard.press('t')
  await page.getByTestId('trade-partner').selectOption('himesh')
  await page.getByTestId('trade-good').selectOption('food')
  await page.getByTestId('trade-direction-buy').click()
  const landing = 'Lands at Paschimar, then overland'
  await expect(page.getByTestId('trade-forecast')).toContainText(landing)
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-route-route-1')).toContainText(landing)
})

test('a middleman deal opens a route between two others, at the prices shown', async () => {
  await app.close()
  app = await launchApp()
  page = await app.firstWindow()
  await startNewGame(page, { province: 'mercia' })
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  // Mercia starts with one merchant, and a middleman route takes two.
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: BuildingHook }).__e2eGame.building(
      'mercia',
      'merchant_guild',
      true,
    ),
  )
  await page.keyboard.press('t')
  await page.getByTestId('trade-deals-middleman').click()
  const deal = page.locator('[data-testid^="trade-deal-middleman-"]').first()
  const [ends, what, prices] = await deal.locator('td').allInnerTexts()
  expect(ends).toContain(' → ')
  expect(prices).toMatch(/^[\d.]+ → [\d.]+$/)
  await deal.click()
  await expect(page.getByTestId('trade-partner')).toHaveCount(0)
  await expect(page.getByTestId('trade-seller')).not.toHaveValue('')
  await expect(page.getByTestId('trade-buyer')).not.toHaveValue('')
  await expect(page.getByTestId('trade-direction-middleman')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const [buys, sells] = prices!.split(' → ')
  const forecast = page.getByTestId('trade-forecast')
  await expect(forecast).toContainText(`sells at ${buys}`)
  await expect(forecast).toContainText(`pays ${sells}`)
  // Nothing in the panel is wider than it.
  const panel = page.getByTestId('trade-panel')
  expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-merchants')).toContainText('2 of 3')
  const route = page.getByTestId('trade-route-route-1')
  await expect(route).toContainText(ends!)
  await expect(route).toContainText(what!)
  await expect(route).toContainText(`Price ${prices!}`)
  await expect(page.getByTestId('trade-edit-route-1')).toHaveCount(0)
})

test('F3 shows the trade routes', async () => {
  const button = page.getByRole('button', { name: 'Trade routes' })
  await page.keyboard.press('F3')
  await expect(button).toHaveAttribute('aria-pressed', 'true')
})
