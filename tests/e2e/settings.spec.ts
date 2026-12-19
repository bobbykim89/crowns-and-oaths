import { rmSync } from 'node:fs'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, newUserData, startNewGame } from './launch-app'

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

const settings = () => page.getByRole('dialog', { name: 'Settings' })
const keyRow = (action: string) => page.getByTestId(`keys-${action}`)

/** Gives `action`'s first slot the key `key`, on the open Settings screen. */
async function bind(action: string, key: string) {
  await keyRow(action).getByRole('button').first().click()
  await expect(keyRow(action)).toContainText('Press a key')
  await page.keyboard.press(key)
}

test('rebind a panel key, restart, and find it kept', async () => {
  const userData = await newUserData()
  try {
    await launch(userData)
    await page.getByRole('button', { name: 'Settings' }).click()
    await bind('panel.economy', 'k')
    await expect(keyRow('panel.economy').getByRole('button').first()).toHaveText('K')
    await settings().getByRole('button', { name: 'Back' }).click()
    await expect(page.getByTestId('title-screen')).toBeVisible()

    await startNewGame(page)
    await page.keyboard.press('e')
    await expect(page.getByTestId('economy-panel')).toHaveCount(0)
    await page.keyboard.press('k')
    await expect(page.getByTestId('economy-panel')).toContainText('Economy')
    // The tooltip follows the player's key.
    await expect(page.getByTitle('Economy (K)')).toHaveCount(1)
    await app.close()

    await launch(userData)
    await startNewGame(page)
    await page.keyboard.press('k')
    await expect(page.getByTestId('economy-panel')).toContainText('Economy')
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
  }
})

test('Esc in Settings goes back to the game menu', async () => {
  await launch()
  await startNewGame(page)
  await page.keyboard.press('Escape')
  await page
    .getByRole('dialog', { name: 'Game menu' })
    .getByRole('button', { name: 'Settings' })
    .click()
  await expect(settings()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(settings()).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Game menu' })).toBeVisible()
})

test('a taken key leaves its action unbound, and Back waits', async () => {
  await launch()
  await page.getByRole('button', { name: 'Settings' }).click()
  await bind('panel.economy', 't')
  await expect(keyRow('panel.trade')).toContainText('Unbound')
  const back = settings().getByRole('button', { name: 'Back' })
  await expect(back).toHaveAttribute('aria-disabled', 'true')
  await expect(settings()).toContainText('Every action needs a key before you leave')
  // Esc can't leave either, until Trade has a key again.
  await page.keyboard.press('Escape')
  await expect(settings()).toBeVisible()
  await bind('panel.trade', 'y')
  await expect(back).not.toHaveAttribute('aria-disabled', 'true')
})

const isFullScreen = () =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen())

test('fullscreen from Settings is kept across a restart', async () => {
  const userData = await newUserData()
  try {
    await launch(userData)
    await page.getByRole('button', { name: 'Settings' }).click()
    const toggle = settings().getByRole('group', { name: 'Fullscreen' }).getByRole('button')
    await expect(toggle).toHaveText('Off')
    await toggle.click()
    await expect.poll(isFullScreen).toBe(true)
    await expect(toggle).toHaveText('On')
    await app.close()

    await launch(userData)
    await expect.poll(isFullScreen).toBe(true)
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(
      settings().getByRole('group', { name: 'Fullscreen' }).getByRole('button'),
    ).toHaveText('On')
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
  }
})
