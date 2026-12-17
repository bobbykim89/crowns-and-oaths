import { expect, test } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'

test('Seirone shows its coal, and a bribe raises Federation Dominance in the top bar', async () => {
  // The base pack starts as Seirone.
  const app = await launchApp()
  const page = await app.firstWindow()
  await startNewGame(page)

  await expect(page.getByTestId('stat-coal')).toBeVisible()
  await expect(page.getByTestId('stat-faction')).toContainText('Federation Dominance 50')

  await page.keyboard.press('b')
  const bribe = page.getByTestId('decision-bribe_sarga')
  await expect(bribe).toBeVisible()
  await bribe.getByRole('button', { name: 'Take' }).click()
  await expect(page.getByTestId('stat-faction')).toContainText('Federation Dominance 55')
  await app.close()
})
