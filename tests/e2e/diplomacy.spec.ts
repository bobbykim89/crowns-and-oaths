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

test('the Diplomacy panel lists the neighbours and opens an embassy', async () => {
  await expect(page.getByTestId('stat-diplomacy')).toHaveText('Diplomacy 50/100')
  await page.keyboard.press('f')
  await expect(page.getByTestId('diplomacy-panel')).toBeVisible()
  await page.getByTestId('diplomacy-row-leon').click()
  await expect(page.getByTestId('diplomacy-relation')).toContainText('Relationship 70')
  await expect(page.getByTestId('diplomacy-stage')).toContainText('Aims: Guarding the colonies')
  await expect(page.getByTestId('diplomacy-detail')).toContainText('Will accept (+30)')
  await page.getByTestId('diplomacy-propose-embassy').click()
  await expect(page.getByTestId('diplomacy-row-leon')).toContainText('Embassy')
  await expect(page.getByTestId('diplomacy-break-embassy')).toBeVisible()
  await expect(page.getByTestId('stat-diplomacy')).toHaveText('Diplomacy 20/100')
})

test('insulting a country drops the relationship by 20', async () => {
  await page.keyboard.press('f')
  await page.getByTestId('diplomacy-row-leon').click()
  await expect(page.getByTestId('diplomacy-relation')).toContainText('Relationship 70')
  await page.getByTestId('diplomacy-insult').click()
  await expect(page.getByTestId('diplomacy-relation')).toContainText('Relationship 50')
  await expect(page.getByTestId('stat-diplomacy')).toHaveText('Diplomacy 30/100')
  await expect(page.getByTestId('diplomacy-insulted')).toContainText(
    "Insulted: they can't make up until",
  )
})

test('improving a relationship raises it as the days pass', async () => {
  await page.keyboard.press('f')
  await page.getByTestId('diplomacy-row-leon').click()
  await page.getByTestId('diplomacy-improve').click()
  await expect(page.getByTestId('diplomacy-row-leon')).toContainText('▲')
  await page.keyboard.press('5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('diplomacy-relation')).toContainText('Relationship 71', {
    timeout: 20_000,
  })
})

test('F5 colors the map by relationship', async () => {
  const button = page.getByRole('button', { name: 'Relationship' })
  await page.keyboard.press('F5')
  await expect(button).toHaveAttribute('aria-pressed', 'true')
})
