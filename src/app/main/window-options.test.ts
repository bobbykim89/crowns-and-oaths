import { expect, test } from 'vitest'
import { mainWindowOptions } from './window-options'

test('main window matches the Phase 1 size and title', () => {
  expect(mainWindowOptions()).toMatchObject({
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
  expect(mainWindowOptions().webPreferences).toMatchObject({
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  })
})
