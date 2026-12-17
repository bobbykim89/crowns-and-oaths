import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { fireEvent, launchApp, showTooltip, startNewGame } from './launch-app'

test("Muberk's court quarrel moves the Balance of Power, in the top bar and the Faction panel", async () => {
  // A copy of the base pack that starts as Muberk.
  const root = mkdtempSync(join(tmpdir(), 'crowns-content-'))
  cpSync('content/base', join(root, 'base'), { recursive: true })
  const scenario = join(root, 'base', 'scenarios', '149', 'scenario.json')
  writeFileSync(
    scenario,
    readFileSync(scenario, 'utf8').replace(
      '"defaultCountry": "seirone"',
      '"defaultCountry": "muberk"',
    ),
  )
  const app = await launchApp({ env: { CROWNS_CONTENT_DIR: root } })
  const page = await app.firstWindow()
  await startNewGame(page)

  await expect(page.getByTestId('stat-faction')).toHaveText('Balance of Power 50')
  await fireEvent(page, 'muberk_court_quarrel', null)
  await page.getByTestId('event-option-back_emperor').click()
  await expect(page.getByTestId('event-popup')).toHaveCount(0)

  // Ten points now, and half a point a month for two years.
  await expect(page.getByTestId('stat-faction')).toHaveText('Balance of Power 60 (+0.5)')
  await showTooltip(page, 'stat-faction')
  await expect(page.getByTestId('tooltip')).toContainText('A quarrel at court (lean)+0.5')
  await page.mouse.move(0, 0)

  await page.keyboard.press('b')
  const panel = page.getByTestId('faction-panel')
  await expect(panel).toContainText('Emperor strong')
  await expect(panel).toContainText('Army attack +5%')
  await expect(page.getByTestId('decision-restore_the_empire')).toBeVisible()
  await app.close()
})
