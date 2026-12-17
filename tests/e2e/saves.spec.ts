import { rmSync } from 'node:fs'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, newUserData, startNewGame, writeSaveFile } from './launch-app'

let app: ElectronApplication
let page: Page

test.afterEach(async () => {
  await app.close()
})

async function launch(userData?: string) {
  app = await launchApp({ userData })
  page = await app.firstWindow()
  await expect(page.getByTestId('title-screen')).toBeVisible()
}

/** Lets a few days pass, then pauses again. */
async function playAFewDays() {
  await page.keyboard.press('Space')
  await expect(page.getByTestId('date')).not.toHaveText('1 January 149', { timeout: 10_000 })
  await page.keyboard.press('Space')
}

test('save, exit to title, Continue: the same date and country', async () => {
  await launch()
  await startNewGame(page, { province: 'leon' })
  await playAFewDays()
  const date = await page.getByTestId('date').textContent()
  await page.keyboard.press('Escape')
  await page
    .getByRole('dialog', { name: 'Game menu' })
    .getByRole('button', { name: 'Save' })
    .click()
  await page.getByRole('dialog', { name: 'Save' }).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('map-notice')).toHaveText('Game saved')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Exit to title' }).click()
  await page.getByRole('button', { name: 'Leave' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('date')).toHaveText(date!)
  await expect(page.getByTestId('stat-faction')).toContainText('Bond')
})

test('Ctrl+S quick saves, and Load lists it marked "Quick save"', async () => {
  await launch()
  await startNewGame(page)
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('map-notice')).toHaveText('Game saved')
  await page.keyboard.press('Escape')
  await page
    .getByRole('dialog', { name: 'Game menu' })
    .getByRole('button', { name: 'Load' })
    .click()
  const row = page.getByTestId('save-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Quick save')
})

test('Esc in the Save dialog goes back to the game menu', async () => {
  await launch()
  await startNewGame(page)
  await page.keyboard.press('Escape')
  await page
    .getByRole('dialog', { name: 'Game menu' })
    .getByRole('button', { name: 'Save' })
    .click()
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Save' })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Game menu' })).toBeVisible()
})

test('a save from another version is refused with its reason, and can be deleted', async () => {
  const userData = await newUserData()
  try {
    await writeSaveFile(
      userData,
      {
        format: 1,
        game: '0.0.9',
        pack: '0.1.0',
        build: 'old',
        name: 'Old campaign',
        kind: 'manual',
        country: 'leon',
        day: 0,
        difficulty: 'normal',
        savedAt: 1_000,
      },
      '{}',
    )
    await launch(userData)
    await page.getByRole('button', { name: 'Load' }).click()
    const row = page.getByTestId('save-row')
    await expect(row).toContainText('Made with version 0.0.9; this is 0.1.0')
    await expect(row.getByRole('button', { name: 'Load' })).toHaveCount(0)
    await row.getByRole('button', { name: 'Delete' }).click()
    await page
      .getByRole('dialog', { name: /^Delete / })
      .getByRole('button', { name: 'Delete' })
      .click()
    await expect(page.getByText('No saves yet')).toBeVisible()
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
  }
})
