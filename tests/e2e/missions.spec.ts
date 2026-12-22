import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'
import { nextDay, pause, reveal } from './navy-helpers'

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

interface MissionsHook {
  pirates(zone: string, ships: number): void
  clearZone(zone: string): void
  routeZones(partner: string): string[]
}

/** The sea zones the player's route to `partner` sails, through the e2e build's hook. */
async function routeZones(partner: string): Promise<string[]> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  return page.evaluate(
    (p) => (globalThis as unknown as { __e2eGame: MissionsHook }).__e2eGame.routeZones(p),
    partner,
  )
}

/** A pirate fleet of `ships` in `zone`, through the e2e build's hook. */
async function placePirates(zone: string, ships: number): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    ([z, n]) => (globalThis as unknown as { __e2eGame: MissionsHook }).__e2eGame.pirates(z, n),
    [zone, ships] as const,
  )
}

/** Every fleet but the player's taken out of `zone` (other countries' fleets fight pirates too). */
async function clearZone(zone: string): Promise<void> {
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(
    (z) => (globalThis as unknown as { __e2eGame: MissionsHook }).__e2eGame.clearZone(z),
    zone,
  )
}

/** Seirone's one fleet, selected from the Navy panel, which is closed again. */
async function selectOurFleet(): Promise<void> {
  await page.keyboard.press('n')
  await page.locator('[data-testid^="navy-fleet-"]').first().click()
  await page.keyboard.press('n')
  await expect(page.getByTestId('fleet-panel')).toContainText('Fleet 1 of Seirone')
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

test('a patrol over a Saltmere zone raises dominance on F4', async () => {
  test.slow()
  await selectOurFleet()
  const panel = page.getByTestId('fleet-panel')
  await page.getByTestId('fleet-operation').click()
  await page.getByTestId('fleet-op-patrol').click()
  const picker = page.getByTestId('zone-picker')
  await expect(picker).toContainText('Patrol: pick sea zones')
  // The fleet keeps station in the Grey Reach: its counter stands for the zone while picking.
  const station = await reveal(page, 'grey_reach', true)
  await page.mouse.click(station.x, station.y)
  await expect(picker).toContainText('Grey Reach')
  await page.getByTestId('zone-picker-done').click()
  await expect(picker).toHaveCount(0)
  await expect(panel).toContainText('Patrol: Grey Reach')

  for (let day = 0; day < 3; day++) await nextDay(page)
  await page.keyboard.press('F4')
  // Hover the zone beside the counters on its centre, until its tooltip names our fleet there.
  const at = await reveal(page, 'grey_reach', true)
  const tooltip = page.getByTestId('zone-tooltip')
  for (const [dx, dy] of [
    [0, 40],
    [0, -40],
    [50, 0],
    [-50, 0],
    [0, 70],
    [70, 0],
  ] as const) {
    await page.mouse.move(at.x + dx, at.y + dy)
    await page.waitForTimeout(150)
    if ((await tooltip.count()) > 0 && (await tooltip.textContent())!.includes('Seirone')) break
  }
  await expect(tooltip).toContainText('Fleet 1 of Seirone')
  await expect(tooltip).toContainText(/Dominance [1-9]\d*/)
})

test('pirates sink cargo on the Dagoria route and a convoy sinks them', async () => {
  // Sails and waits on two notices at x5: on a slow CI runner that runs past test.slow()'s 90 seconds.
  test.setTimeout(180_000)
  // Seirone's food goes to Dagoria by sea.
  await page.keyboard.press('t')
  await page.getByTestId('trade-partner').selectOption('dagoria')
  await page.getByTestId('trade-good').selectOption('food')
  await page.getByTestId('trade-direction-sell').click()
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-route-route-1')).toBeVisible()
  await page.keyboard.press('t')
  expect(await routeZones('dagoria')).toEqual(['grey_reach'])

  // Seirone's fleet keeps station on the route: send it a zone off, so the pirates meet no one at first.
  await selectOurFleet()
  const panel = page.getByTestId('fleet-panel')
  const off = await reveal(page, 'whale_road', true)
  await page.mouse.click(off.x, off.y, { button: 'right' })
  await expect(panel).toContainText(/sailing to Whale Road/)
  for (let day = 0; day < 20 && (await panel.textContent())!.includes('sailing'); day++) {
    await nextDay(page)
  }
  await expect(panel).toContainText('In Whale Road')

  // Dagoria's fleet stands in Grey Reach too, and would fight them: take it off.
  await clearZone('grey_reach')
  await placePirates('grey_reach', 2)
  await runUntilNotice(/Pirates sank \d+ cargo ships? near Grey Reach/)
  await page.getByTestId('event-option-ok').click()
  await pause(page)

  // A convoy of the route sails out and fights them.
  await page.getByTestId('fleet-operation').click()
  await page.getByTestId('fleet-op-convoy:route-1').click()
  await expect(panel).toContainText('Convoy to Dagoria')
  await runUntilNotice(/Naval victory at Grey Reach/)
  await expect(page.getByTestId('event-popup')).toContainText('the pirates lost')
})
