import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
import { pause, reveal, spot } from './navy-helpers'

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

interface WarHook {
  war(country: string): void
}

/** Seirone at war with `country`, through the e2e build's hook. */
async function declareWar(country: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (c) => (globalThis as unknown as { __e2eGame: WarHook }).__e2eGame.war(c),
    country,
  )
}

/** A right-click on `key`'s centre, brought into view clear of the army panel, with Shift held when `shift`. */
async function rightClick(key: string, shift: boolean): Promise<void> {
  const at = await reveal(page, key, true)
  if (shift) await page.keyboard.down('Shift')
  await page.mouse.click(at.x, at.y, { button: 'right' })
  if (shift) await page.keyboard.up('Shift')
}

/** Runs the clock at x5 until `done`, reading (OK) any notice on the way, then pauses. */
async function runUntil(done: () => Promise<boolean>): Promise<void> {
  const popup = page.getByTestId('event-popup')
  await page.keyboard.press('5')
  for (let i = 0; i < 240; i++) {
    if (await done()) return pause(page)
    if ((await popup.count()) > 0) {
      await page.getByTestId('event-option-ok').click()
      await expect(popup).toHaveCount(0)
    } else if ((await page.getByRole('button', { name: 'Play' }).count()) > 0) {
      await page.getByRole('button', { name: 'Play' }).click()
    }
    await page.waitForTimeout(250)
  }
  throw new Error('the clock ran out')
}

/**
 * Runs the clock at x5 until a notice matching `text` pops up, reading (OK) any other notice on the way,
 * then pauses.
 */
async function runUntilNotice(text: RegExp): Promise<void> {
  const popup = page.getByTestId('event-popup')
  await page.keyboard.press('5')
  for (let i = 0; i < 40; i++) {
    if ((await page.getByRole('button', { name: 'Play' }).count()) > 0) {
      await page.getByRole('button', { name: 'Play' }).click()
    }
    await expect(popup).toBeVisible({ timeout: 30_000 })
    const found = text.test((await popup.textContent()) ?? '')
    if (found) return
    await page.getByTestId('event-option-ok').click()
    await expect(popup).toHaveCount(0)
  }
  throw new Error(`no notice matching ${text}`)
}

test('Shift with a right-click lands half of Army 1 on Aidmir’s Saltmere shore', async () => {
  test.slow()
  await declareWar('aidmir')
  // Seirone's Army 1 stands in its capital, inland.
  await reveal(page, 'seirone', false)
  const army = await spot(page, 'counterAt', 'army-1')
  await page.mouse.click(army.x, army.y)
  const panel = page.getByTestId('army-panel')
  await expect(panel).toContainText('Army 1 of Seirone')
  const notice = page.getByTestId('map-notice')

  // A landing starts from a friendly shore.
  await rightClick('quinara', true)
  await expect(notice).toHaveText("Start from your own or an ally's shore")

  // March to Torvik, on the coast, and let the clock run until it stands there.
  await rightClick('torvik', false)
  await expect(panel).toContainText(/marching to Torvik/)
  await runUntil(async () => ((await panel.textContent()) ?? '').includes('In Torvik'))

  // Five regiments need five cargo ships; Seirone has four.
  await rightClick('quinara', true)
  await expect(notice).toHaveText('Needs 5 cargo ships, 4 free')

  // Half of it fits.
  await page.getByTestId('army-split').click()
  await page.getByTestId('army-split-half').click()
  await rightClick('quinara', true)
  await expect(panel).toContainText('At sea near Whale Road')
  await expect(page.getByTestId('army-split')).toHaveAttribute('title', 'At sea')

  await runUntilNotice(/Army 1 landed at Quinara/)
})
