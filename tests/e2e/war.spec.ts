import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { grantClaim, launchApp, setBattlePoints, setRelation, startNewGame } from './launch-app'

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

type Spot = { x: number; y: number } | null
interface ArmyHook {
  counterAt(id: string): Spot
  provinceCentre(key: string): Spot
}

/** A point in window coordinates read through the e2e build's hook. */
async function spot(
  read: 'counterAt' | 'provinceCentre',
  id: string,
): Promise<{ x: number; y: number }> {
  const at = await page.evaluate(
    ([method, arg]) => (globalThis as unknown as { __e2e: ArmyHook }).__e2e[method](arg),
    [read, id] as const,
  )
  if (!at) throw new Error(`no ${read} for ${id}`)
  return at
}

/** Runs the clock at x5 with the top bar's button. */
async function play(): Promise<void> {
  await page.keyboard.press('5')
  await page.getByRole('button', { name: 'Play' }).click()
}

/** Pauses the clock if it is running. */
async function pause(): Promise<void> {
  const button = page.getByRole('button', { name: 'Pause' })
  if ((await button.count()) > 0) await button.click()
  await expect(page.getByTestId('speed-display')).toHaveText('Paused · x5')
}

/** Screen pixels above a province's centre that miss the counter standing on it. */
const ABOVE_COUNTERS = 16

test('justify a claim, declare war, occupy a province and take it in a peace', async () => {
  // Weeks of game time and several dialogs: slow on CI's software renderer.
  test.slow()
  // Aidmir is the only neighbour Seirone may declare on (the base-pack test pins it); Villeas, beside
  // Seirone's Gate of Seiranii, has no fortress and no army.
  await setRelation(page, 'aidmir', 10)
  await page.keyboard.press('f')
  await page.getByTestId('diplomacy-row-aidmir').click()
  await page.getByTestId('diplomacy-justify-claim').click()
  await expect(page.getByTestId('diplomacy-claim')).toContainText('Justifying')

  // Months of justifying, done at once.
  await grantClaim(page, 'aidmir')
  await expect(page.getByTestId('diplomacy-claim')).toContainText('Claim until')
  // Its tooltip lists the war's cost and, with a claim, no stability penalty.
  await expect(page.getByTestId('diplomacy-declare-war')).toHaveAttribute('title', /Costs 20/)
  await expect(page.getByTestId('diplomacy-declare-war')).not.toHaveAttribute('title', /No claim/)
  await page.getByTestId('diplomacy-declare-war').click()
  const popup = page.getByTestId('event-popup')
  await expect(popup).toContainText('War with Aidmir', { timeout: 10_000 })
  await page.getByTestId('event-option-ok').click()
  await expect(popup).toHaveCount(0)
  // The war-points box under the date shows the war while it lasts.
  await expect(page.getByTestId('war-points-box')).toContainText('Aidmir')
  await page.keyboard.press('f')

  // Army 1 marches from Seirone's capital to Villeas and takes it.
  // At the starting zoom, centred on the capital, Villeas is on screen well above the bottom bar.
  await page.keyboard.press('Home')
  const counter = await spot('counterAt', 'army-1')
  await page.mouse.click(counter.x, counter.y)
  await expect(page.getByTestId('army-panel')).toContainText('Army 1 of Seirone')
  // The army panel covers the map's left side: pan until Villeas is clear of it.
  let villeas = await spot('provinceCentre', 'villeas')
  for (let i = 0; i < 40 && villeas.x < 700; i++) {
    await page.keyboard.down('ArrowLeft')
    await page.waitForTimeout(100)
    await page.keyboard.up('ArrowLeft')
    villeas = await spot('provinceCentre', 'villeas')
  }
  // No counter stands on Villeas: its centre takes the click.
  await page.mouse.click(villeas.x, villeas.y, { button: 'right' })
  await expect(page.getByTestId('army-panel')).toContainText(/marching to Villeas/)
  await play()
  // Taking it is a card at the side, not a pop-up: the clock keeps running.
  const card = page.getByTestId('news-card').filter({ hasText: 'We took Villeas' })
  await expect(card).toBeVisible({ timeout: 120_000 })
  const date = await page.getByTestId('date').textContent()
  await expect(page.getByTestId('date')).not.toHaveText(date!, { timeout: 10_000 })
  // The card shows the province.
  await card.click()
  await expect(page.getByTestId('province-panel')).toContainText('Villeas')
  await pause()

  // Months of battles, done at once: the Military panel's Make peace opens.
  await setBattlePoints(page, 60)
  await page.keyboard.press('m')
  await expect(page.getByTestId('military-war')).toContainText('Aidmir')
  await page.getByTestId('military-make-peace').click()
  await expect(page.getByTestId('peace-dialog')).toBeVisible()
  // Drag the dialog aside by its title (it opens over Villeas), and tick Villeas on the map: just above Army 1's counter, which a
  // click while the dialog is open passes over.
  const header = page.getByTestId('peace-dialog').locator('.panel-header')
  const box = (await header.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 300, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  const taken = await spot('provinceCentre', 'villeas')
  await page.mouse.click(taken.x, taken.y - ABOVE_COUNTERS)
  await expect(page.getByTestId('peace-province-villeas')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('peace-verdict')).toContainText('Will accept')
  await page.getByTestId('peace-offer').click()
  await expect(page.getByTestId('peace-dialog')).toHaveCount(0)
  await expect(popup).toContainText('Peace with Aidmir', { timeout: 10_000 })
  await expect(popup).toContainText('We take Villeas.')
  await page.getByTestId('event-option-ok').click()
  await expect(page.getByTestId('war-points-box')).toHaveCount(0)

  // Villeas is Seirone's now, and not yet a core.
  await page.keyboard.press('m')
  // Army 1 stands on Villeas now: click just above its counter, inside the province.
  const at = await spot('provinceCentre', 'villeas')
  await page.mouse.click(at.x, at.y - ABOVE_COUNTERS)
  await expect(page.getByTestId('province-panel').locator('h2')).toHaveText('Villeas')
  await expect(page.getByTestId('province-panel')).toContainText('Seirone')
  await expect(page.getByTestId('province-core')).toContainText('Not a core')
})
