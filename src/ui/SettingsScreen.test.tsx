// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContentWith } from '../../tests/support/base-content'
import { defaultKeyBindings, type ActionId, type KeyBindings } from '../data/key-bindings'
import {
  bindingsWith,
  defaultSettings,
  overridesOf,
  type KeyOverrides,
  type Settings,
} from '../data/settings/settings'
import { assignKey } from '../input/rebinding'
import { ContentProvider } from './content-context'
import { PlayerSettingsProvider, type PlayerSettings } from './settings-context'
import { SettingsScreen } from './SettingsScreen'

afterEach(cleanup)

const content = await loadBaseContentWith({
  'localization/xx/ui.yaml': 'language:\n  name: Test\n',
})

/** The screen under a player whose settings change as the screen asks, with every call recorded. */
function open(start: { keys?: KeyOverrides } = {}) {
  const change = vi.fn<PlayerSettings['change']>()
  const setFullscreen = vi.fn<PlayerSettings['setFullscreen']>()
  const onBack = vi.fn()
  function Harness() {
    const [settings, setSettings] = useState<Settings>({ ...defaultSettings, ...start })
    const player: PlayerSettings = {
      settings,
      keys: { bindings: bindingsWith(settings.keys), layout: null },
      change: (patch) => {
        change(patch)
        setSettings((s) => ({ ...s, ...patch }))
      },
      setFullscreen: (on) => {
        setFullscreen(on)
        setSettings((s) => ({ ...s, fullscreen: on }))
      },
    }
    return (
      <ContentProvider content={content}>
        <PlayerSettingsProvider value={player}>
          <SettingsScreen onBack={onBack} />
        </PlayerSettingsProvider>
      </ContentProvider>
    )
  }
  render(<Harness />)
  return { change, setFullscreen, onBack }
}

const row = (action: ActionId) => screen.getByTestId(`keys-${action}`)
const slots = (action: ActionId) => within(row(action)).getAllByRole('button')
const slotLabels = (action: ActionId) => slots(action).map((b) => b.textContent)
const key = (init: {
  key: string
  code: string
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
}) =>
  act(() => {
    fireEvent.keyDown(window, init)
  })
const back = () => screen.getByRole('button', { name: 'Back' })

/** Economy's first slot moved to T, which leaves Trade unbound. */
function moveEconomyToT() {
  fireEvent.click(slots('panel.economy')[0]!)
  key({ key: 't', code: 'KeyT' })
}

test('it lists every action by group with two slots, Esc greyed', () => {
  open()
  const dialog = screen.getByRole('dialog', { name: 'Settings' })
  const headings = (level: number) =>
    within(dialog)
      .getAllByRole('heading', { level })
      .map((h) => h.textContent)
  expect(headings(3)).toEqual(['Keys', 'Fullscreen', 'Autosave every year', 'Language'])
  expect(headings(4)).toEqual(['Time', 'Panels', 'The map', 'The game'])
  for (const action of Object.keys(defaultKeyBindings) as ActionId[]) {
    expect(slots(action)).toHaveLength(2)
  }
  expect(slotLabels('zoom.in')).toEqual(['+', '='])
  expect(slotLabels('pan.up')).toEqual(['Up', 'W'])
  expect(slotLabels('panel.economy')).toEqual(['E', ''])
  for (const slot of slots('menu.escape')) {
    expect(slot.getAttribute('aria-disabled')).toBe('true')
    expect(slot.title).toBe('Esc always opens the game menu')
  }
  fireEvent.click(slots('menu.escape')[0]!)
  expect(slotLabels('menu.escape')).toEqual(['Esc', ''])
})

test('a slot takes the next key, and a taken key leaves its old action unbound in red', () => {
  open()
  fireEvent.click(slots('panel.economy')[0]!)
  expect(slotLabels('panel.economy')[0]).toBe('Press a key (Esc cancels)')
  // A modifier alone is not a key: the slot keeps waiting.
  key({ key: 'Shift', code: 'ShiftLeft' })
  expect(slotLabels('panel.economy')[0]).toBe('Press a key (Esc cancels)')
  key({ key: 't', code: 'KeyT' })
  expect(slotLabels('panel.economy')).toEqual(['T', ''])
  expect(row('panel.trade').textContent).toContain('Unbound')
  expect(row('panel.trade').classList).toContain('unbound')
  expect(row('panel.economy').classList).not.toContain('unbound')
})

test('Back is greyed while an action is unbound, then saves the keys', () => {
  const { change, onBack } = open()
  moveEconomyToT()
  expect(back().getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByText('Every action needs a key before you leave')).toBeTruthy()
  fireEvent.click(back())
  expect(onBack).not.toHaveBeenCalled()
  fireEvent.click(slots('panel.trade')[0]!)
  key({ key: 'y', code: 'KeyY' })
  expect(screen.queryByText('Every action needs a key before you leave')).toBeNull()
  fireEvent.click(back())
  let expected: KeyBindings = assignKey(defaultKeyBindings, 'panel.economy', 0, { key: 't' }, null)
  expected = assignKey(expected, 'panel.trade', 0, { key: 'y' }, null)
  expect(change).toHaveBeenCalledTimes(1)
  expect(change).toHaveBeenCalledWith({ keys: overridesOf(expected) })
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('Back with no key changed writes nothing', () => {
  const { change, onBack } = open()
  fireEvent.click(back())
  expect(change).not.toHaveBeenCalled()
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('Esc cancels a waiting slot, does nothing while an action is unbound, and otherwise goes back', () => {
  const { onBack } = open()
  const later = vi.fn()
  window.addEventListener('keydown', later)
  try {
    fireEvent.click(slots('panel.economy')[0]!)
    key({ key: 'Escape', code: 'Escape' })
    expect(slotLabels('panel.economy')).toEqual(['E', ''])
    expect(onBack).not.toHaveBeenCalled()
    moveEconomyToT()
    key({ key: 'Escape', code: 'Escape' })
    expect(onBack).not.toHaveBeenCalled()
    fireEvent.click(slots('panel.trade')[0]!)
    key({ key: 'y', code: 'KeyY' })
    key({ key: 'Escape', code: 'Escape' })
    expect(onBack).toHaveBeenCalledTimes(1)
    // The screen took every one of those keys: no hotkey heard them.
    expect(later).not.toHaveBeenCalled()
  } finally {
    window.removeEventListener('keydown', later)
  }
})

test('a key that is not for the screen passes through when no slot waits', () => {
  open()
  const later = vi.fn()
  window.addEventListener('keydown', later)
  try {
    key({ key: 'e', code: 'KeyE' })
    expect(later).toHaveBeenCalledTimes(1)
  } finally {
    window.removeEventListener('keydown', later)
  }
})

test('Alt combinations are never captured', () => {
  open()
  fireEvent.click(slots('panel.economy')[0]!)
  key({ key: 'k', code: 'KeyK', altKey: true })
  expect(slotLabels('panel.economy')[0]).toBe('Press a key (Esc cancels)')
  key({ key: 'k', code: 'KeyK', ctrlKey: true })
  expect(slotLabels('panel.economy')).toEqual(['Ctrl+K', ''])
})

test('a digit typed with Shift takes the digit key from the speed it belongs to', () => {
  open()
  fireEvent.click(slots('panel.economy')[0]!)
  key({ key: '!', code: 'Digit1', shiftKey: true })
  expect(slotLabels('panel.economy')).toEqual(['1', ''])
  expect(row('speed.set1').textContent).toContain('Unbound')
})

test('Reset to defaults puts every key back', () => {
  const { change } = open({ keys: { 'panel.wiki': [{ key: 'j' }] } })
  expect(slotLabels('panel.wiki')).toEqual(['J', ''])
  moveEconomyToT()
  fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }))
  expect(slotLabels('panel.economy')).toEqual(['E', ''])
  expect(slotLabels('panel.trade')).toEqual(['T', ''])
  expect(slotLabels('panel.wiki')).toEqual(['H', ''])
  fireEvent.click(back())
  expect(change).toHaveBeenCalledWith({ keys: {} })
})

test('the fullscreen and autosave toggles, and the language list, take effect at once', () => {
  const { change, setFullscreen } = open()
  const section = (name: string) => screen.getByRole('group', { name })
  const fullscreen = within(section('Fullscreen')).getByRole('button')
  expect(fullscreen.textContent).toBe('Off')
  fireEvent.click(fullscreen)
  expect(setFullscreen).toHaveBeenCalledWith(true)
  expect(within(section('Fullscreen')).getByRole('button').textContent).toBe('On')

  const autosave = within(section('Autosave every year')).getByRole('button')
  expect(autosave.textContent).toBe('On')
  fireEvent.click(autosave)
  expect(change).toHaveBeenCalledWith({ autosave: false })
  expect(within(section('Autosave every year')).getByRole('button').textContent).toBe('Off')

  const languages = within(section('Language')).getAllByRole('button')
  expect(languages.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
    ['English', 'true'],
    ['Test', 'false'],
  ])
  fireEvent.click(languages[1]!)
  expect(change).toHaveBeenCalledWith({ language: 'xx' })
})
