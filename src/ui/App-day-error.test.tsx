// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { memorySaves } from '../../tests/support/memory-saves'
import { bindingsWith, defaultSettings } from '../data/settings/settings'
import type { ActionId } from '../data/key-bindings'
import { App } from './App'
import { e2eRules } from './e2e-hook'
import { defaultKeys } from './hotkey-label'
import type { MapViewProps } from './MapView'
import { PlayerSettingsProvider } from './settings-context'
import type { FrameSource } from './use-game-clock'

// Should a day ever throw (a bug, or a save from an older build missing a field), the player must see the
// error and keep a game they can save, instead of a clock that silently stops. Days are faked here to
// throw while `broken.days` is above 0.
const broken = vi.hoisted(() => ({ days: 0 }))
vi.mock('../sim', async (importOriginal) => {
  const sim = await importOriginal<typeof import('../sim')>()
  return {
    ...sim,
    advanceDay: (...args: Parameters<typeof sim.advanceDay>) => {
      if (broken.days > 0) {
        broken.days--
        throw new Error('a broken day')
      }
      return sim.advanceDay(...args)
    },
  }
})

afterEach(() => {
  cleanup()
  broken.days = 0
  vi.restoreAllMocks()
})

const base = await loadBaseContent()
const content = { ...base, rules: e2eRules(base.rules, 'e2e') }

let mapProps: MapViewProps
function StubMap(props: MapViewProps) {
  mapProps = props
  return <div data-testid="map" />
}

function renderApp() {
  const listeners = new Set<(seconds: number) => void>()
  const frames: FrameSource = (onFrame) => {
    listeners.add(onFrame)
    return () => listeners.delete(onFrame)
  }
  render(
    <PlayerSettingsProvider
      value={{
        settings: defaultSettings,
        keys: { ...defaultKeys, bindings: bindingsWith({}) },
        change: () => {},
        setFullscreen: () => {},
      }}
    >
      <App
        windowApi={{
          toggleFullscreen: () => {},
          setFullscreen: () => {},
          onFullscreenChange: () => () => {},
          quit: () => {},
        }}
        content={content}
        MapComponent={StubMap}
        frames={frames}
        seed={2}
        saves={memorySaves()}
        onLoad={() => {}}
      />
    </PlayerSettingsProvider>,
  )
  return (seconds: number) => act(() => listeners.forEach((l) => l(seconds)))
}

const date = () => screen.getByTestId('date').textContent
const press = (action: ActionId) => act(() => mapProps.onAction(action))

test('a day that throws stops the clock and shows the error, and the game waits paused', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  const advance = renderApp()
  press('speed.pause') // unpause
  press('speed.set5') // ten days a second
  broken.days = 1
  advance(0.1)
  expect(date()).toBe('1 January 149')
  const dialog = screen.getByRole('dialog', { name: content.text.t('ui.dayError.title') })
  expect(dialog.textContent).toContain('a broken day')
  expect(logged).toHaveBeenCalledWith(expect.objectContaining({ message: 'a broken day' }))

  // Frames keep arriving while it shows; the day isn't tried again behind it.
  broken.days = 1
  advance(0.1)
  expect(broken.days).toBe(1)
  broken.days = 0

  // Closing it leaves the game paused; unpausing tries the day again.
  act(() => {
    fireEvent.click(
      within(dialog).getByRole('button', { name: content.text.t('ui.dayError.close') }),
    )
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  advance(0.1)
  expect(date()).toBe('1 January 149')
  press('speed.pause')
  advance(0.1)
  expect(date()).toBe('2 January 149')
})

test('while the error shows, nothing behind it acts but Esc for the game menu', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const advance = renderApp()
  press('speed.pause')
  press('speed.set5')
  broken.days = 1
  advance(0.1)
  const title = content.text.t('ui.dayError.title')
  expect(screen.getByRole('dialog', { name: title })).toBeTruthy()
  // Nothing behind it can be focused or clicked, and the map takes no input.
  expect(screen.getByTestId('date').closest('[inert]')).not.toBeNull()
  expect(mapProps.inputBlocked).toBe(true)
  // Hotkeys don't reach the game behind it.
  press('speed.set1')
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
  press('panel.government')
  expect(screen.getByRole('dialog', { name: title })).toBeTruthy()
  // Esc opens the game menu, where the game can be saved; the error waits behind it.
  press('menu.escape')
  expect(screen.getByRole('dialog', { name: 'Game menu' })).toBeTruthy()
  expect(screen.queryByRole('dialog', { name: title })).toBeNull()
  press('menu.escape')
  expect(screen.getByRole('dialog', { name: title })).toBeTruthy()
})
