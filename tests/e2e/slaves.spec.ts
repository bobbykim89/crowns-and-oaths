import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launchApp, mapViewBox, startNewGame } from './launch-app'

/** Villeas's centre in window coordinates, read through the e2e build's hook. */
async function villeas(page: Page): Promise<{ x: number; y: number }> {
  const at = await page.evaluate(() =>
    (
      globalThis as unknown as {
        __e2e: { provinceCentre(key: string): { x: number; y: number } | null }
      }
    ).__e2e.provinceCentre('villeas'),
  )
  if (!at) throw new Error('no centre for villeas')
  return at
}

/** "12,345 (Slaves 3,000 · 24%)": the slaves as a number. */
const slavesIn = (text: string) => Number(/Slaves ([\d,]+)/.exec(text)![1]!.replaceAll(',', ''))

test('Slave Infantry raised in Villeas costs its slaves and Aravell two points of legitimacy', async () => {
  // A copy of the base pack that starts as Aidmir.
  const root = mkdtempSync(join(tmpdir(), 'crowns-content-'))
  cpSync('content/base', join(root, 'base'), { recursive: true })
  const scenario = join(root, 'base', 'scenarios', '149', 'scenario.json')
  writeFileSync(
    scenario,
    readFileSync(scenario, 'utf8').replace(
      '"defaultCountry": "seirone"',
      '"defaultCountry": "aidmir"',
    ),
  )
  const app = await launchApp({ env: { CROWNS_CONTENT_DIR: root } })
  const page = await app.firstWindow()
  await startNewGame(page)
  // Slave Infantry is a base unit, raised only at war: Aidmir declares on the Steppe, which has no allies.
  await page.waitForFunction(() => '__e2eGame' in globalThis)
  await page.evaluate(() =>
    (globalThis as unknown as { __e2eGame: { war(country: string): void } }).__e2eGame.war(
      'steppe',
    ),
  )

  // Home centres on Aidmir's capital; zoom out until Villeas is on the map, then click it.
  await page.keyboard.press('Home')
  await expect(async () => {
    const box = await mapViewBox(page)
    const at = await villeas(page)
    const inside =
      at.x > box.x + 20 &&
      at.x < box.x + box.width - 20 &&
      at.y > box.y + 20 &&
      at.y < box.y + box.height - 20
    if (!inside) await page.keyboard.press('PageDown')
    expect(inside).toBe(true)
  }).toPass({ timeout: 10_000 })
  const at = await villeas(page)
  await page.mouse.click(at.x, at.y)
  const panel = page.getByTestId('province-panel')
  await expect(panel.locator('h2')).toHaveText('Villeas')

  const population = page.getByTestId('province-population')
  const before = slavesIn((await population.textContent())!)
  // The game starts paused, and recruiting is paid at once.
  await page.getByTestId('province-tab-army').click()
  await page.getByTestId('recruit-slave_infantry').click()
  await page.getByTestId('province-tab-overview').click()
  await expect.poll(async () => slavesIn((await population.textContent())!)).toBe(before - 1000)

  await page.keyboard.press('b')
  await expect(page.getByTestId('meter-region-aravell')).toContainText('Aravell 58')
  await app.close()
})
