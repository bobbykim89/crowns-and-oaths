import { expect, test } from 'vitest'
import { WINDOW_CHANNELS } from '../window-api'
import { handleWindowCommand } from './window-commands'

function target(full = false) {
  const t = {
    full,
    closed: false,
    isFullScreen: () => t.full,
    setFullScreen: (flag: boolean) => {
      t.full = flag
    },
    close: () => {
      t.closed = true
    },
  }
  return t
}

test('toggle-fullscreen flips the window fullscreen state', () => {
  const t = target()
  handleWindowCommand(WINDOW_CHANNELS.toggleFullscreen, t)
  expect(t.full).toBe(true)
  handleWindowCommand(WINDOW_CHANNELS.toggleFullscreen, t)
  expect(t.full).toBe(false)
})

test('set-fullscreen sets the flag it is given, and ignores anything else', () => {
  const t = target()
  handleWindowCommand(WINDOW_CHANNELS.setFullscreen, t, true)
  expect(t.full).toBe(true)
  handleWindowCommand(WINDOW_CHANNELS.setFullscreen, t, true)
  expect(t.full).toBe(true)
  handleWindowCommand(WINDOW_CHANNELS.setFullscreen, t, 'no')
  expect(t.full).toBe(true)
  handleWindowCommand(WINDOW_CHANNELS.setFullscreen, t, false)
  expect(t.full).toBe(false)
})

test('quit closes the window', () => {
  const t = target()
  handleWindowCommand(WINDOW_CHANNELS.quit, t)
  expect(t.closed).toBe(true)
})

test('unknown channels do nothing', () => {
  const t = target()
  handleWindowCommand('window:explode', t)
  expect(t).toMatchObject({ full: false, closed: false })
})
