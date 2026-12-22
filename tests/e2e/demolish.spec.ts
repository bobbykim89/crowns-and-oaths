import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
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

test('demolishing a building in the capital frees its slot at once, while paused', async () => {
  await selectCapital(page)
  await page.getByTestId('province-tab-buildings').click()
  const panel = page.getByTestId('province-panel')
  const labels = await panel.locator('.building-list .building-label').allTextContents()
  const index = labels.findIndex((l) => !l.startsWith('Royal palace'))
  expect(index).toBeGreaterThanOrEqual(0)
  const name = labels[index]!.split(' ')[0]!
  const heading = panel.getByRole('heading', { name: /^Buildings · / })
  const used = Number(/(\d+) of/.exec((await heading.textContent()) ?? '')![1])

  await page.getByTestId(`demolish-${index}`).click()
  const ask = page.getByRole('dialog', { name: new RegExp(`^Demolish the ${name}`) })
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'Demolish' }).click()

  await expect(ask).toHaveCount(0)
  await expect(panel.locator('.building-list .building-label')).toHaveCount(labels.length - 1)
  await expect(heading).toHaveText(new RegExp(`· ${used - 1} of`))
})
