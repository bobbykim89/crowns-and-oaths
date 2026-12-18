import { expect, test } from 'vitest'
import { mainWindowOptions } from './window-options'

test('main window matches the Phase 1 size and title', () => {
  expect(mainWindowOptions('/app/out/preload/index.cjs')).toMatchObject({
    width: 1600,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    resizable: true,
    title: 'Crowns and Oaths',
    show: false,
  })
})

test('main window uses the Electron security baseline', () => {
  expect(mainWindowOptions('/app/out/preload/index.cjs').webPreferences).toMatchObject({
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  })
})

test('main window loads the preload and keeps the sandbox', () => {
  expect(mainWindowOptions('/app/out/preload/index.cjs').webPreferences).toMatchObject({
    preload: '/app/out/preload/index.cjs',
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
  })
})

test('the window opens fullscreen when asked', () => {
  expect(mainWindowOptions('/p').fullscreen).toBeFalsy()
  expect(mainWindowOptions('/p', { fullscreen: true }).fullscreen).toBe(true)
})
