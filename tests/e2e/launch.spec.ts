import { _electron as electron, expect, test } from '@playwright/test'

test('the built app opens one window with the title and placeholder heading', async () => {
  const app = await electron.launch({ args: ['.'] }) // package.json "main" → out/main/index.js
  const page = await app.firstWindow()
  await expect(page).toHaveTitle('Crowns and Oaths')
  await expect(page.getByRole('heading', { name: 'Crowns and Oaths' })).toBeVisible()
  expect(app.windows()).toHaveLength(1)
  const minSize = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.getMinimumSize(),
  )
  expect(minSize).toEqual([1280, 720])
  await app.close()
})

test('the window refuses to open new windows', async () => {
  const app = await electron.launch({ args: ['.'] })
  const page = await app.firstWindow()
  await page.evaluate(() => window.open('https://example.com')) // runs in the renderer
  await page.waitForTimeout(500)
  expect(app.windows()).toHaveLength(1)
  await app.close()
})
