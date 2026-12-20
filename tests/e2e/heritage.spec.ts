import { expect, test } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'

test("Mercia's Faction panel shows Island Nation", async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await startNewGame(page, { province: 'mercia' })

  await page.keyboard.press('b')
  const heritage = page.getByTestId('faction-heritage')
  await expect(heritage).toContainText('Island Nation')
  await expect(heritage).toContainText("Ships' gold and goods -10%")
  await app.close()
})
