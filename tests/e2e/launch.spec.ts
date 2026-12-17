import { expect, test } from '@playwright/test'
import { launchApp, startNewGame } from './launch-app'

test('the built app opens one window with the title and the main screen', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await expect(page).toHaveTitle('Crowns and Oaths')
  await expect(page.getByTestId('title-screen')).toBeVisible()
  await startNewGame(page)
  await expect(page.getByTestId('date')).toHaveText('1 January 149')
  await expect(page.getByTitle('Economy (E)')).toBeVisible()
  expect(app.windows()).toHaveLength(1)
  const minSize = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.getMinimumSize(),
  )
  expect(minSize).toEqual([1280, 720])
  await app.close()
})

test('the window refuses to open new windows', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  await page.evaluate(() => window.open('https://example.com')) // runs in the renderer
  await page.waitForTimeout(500)
  expect(app.windows()).toHaveLength(1)
  await app.close()
})

test('the app runs with the Chromium sandbox on', async () => {
  const app = await launchApp()
  await app.firstWindow()
  const noSandbox = await app.evaluate(({ app }) => app.commandLine.hasSwitch('no-sandbox'))
  expect(noSandbox).toBe(false)
  await app.close()
})

test('the app starts with one map canvas and no console errors', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.reload()
  await startNewGame(page)
  await expect(page.locator('canvas')).toHaveCount(1)
  await page.waitForTimeout(1000)
  expect(errors).toEqual([])
  await app.close()
})

test('the app starts without breaking its Content Security Policy', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  // Blocked eval attempts don't always log a console error, so listen for the violation events themselves.
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { cspViolations: seen })
    document.addEventListener('securitypolicyviolation', (e) =>
      seen.push(`${e.violatedDirective} ${e.blockedURI}`),
    )
  })
  await page.reload()
  await startNewGame(page)
  const violations = await page.evaluate(
    () => (window as unknown as { cspViolations: string[] }).cspViolations,
  )
  expect(violations).toEqual([])
  await app.close()
})
