import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  defaultKeyBindings,
  type ActionId,
  type KeyBindings,
  type KeyChord,
} from '../data/key-bindings'
import { bindingsWith } from '../data/settings/settings'
import { buttonTooltip, chordLabel, defaultKeys, hotkeyLabel, keyLabels } from './hotkey-label'

const { text } = await loadBaseContent()

test.each([
  [{ key: 'e' }, 'E'],
  [{ key: '>' }, '>'],
  [{ code: 'Space' }, 'Space'],
  [{ code: 'Escape' }, 'Esc'],
  [{ code: 'KeyW' }, 'W'],
  [{ code: 'Digit3' }, '3'],
  [{ code: 'PageUp' }, 'Page Up'],
  [{ code: 'PageDown' }, 'Page Down'],
  [{ code: 'F11' }, 'F11'],
  [{ key: 's', ctrl: true }, 'Ctrl+S'],
])('chordLabel(%o) is %s', (chord, label) => {
  expect(chordLabel(chord as KeyChord)).toBe(label)
})

test('hotkeyLabel uses the first chord in the table, or null when unbound', () => {
  expect(hotkeyLabel('speed.up')).toBe('>')
  expect(hotkeyLabel('mapMode.terrain')).toBe('F2')
  expect(
    hotkeyLabel('panel.economy', { bindings: defaultsWithout('panel.economy'), layout: null }),
  ).toBeNull()
})

test('tooltips are the name and the hotkey from the table', () => {
  expect(buttonTooltip(text, defaultKeys, 'Economy', 'panel.economy')).toBe('Economy (E)')
  expect(buttonTooltip(text, defaultKeys, 'Pause', 'speed.pause')).toBe('Pause (Space)')
  expect(buttonTooltip(text, defaultKeys, 'Exit Game', null)).toBe('Exit Game')
  expect(buttonTooltip(text, defaultKeys, 'Save', 'game.quickSave', 'Coming in Phase 14')).toBe(
    'Save (Ctrl+S) — Coming in Phase 14',
  )
  expect(buttonTooltip(text, defaultKeys, 'Load', null, 'Coming in Phase 14')).toBe(
    'Load — Coming in Phase 14',
  )
})

function defaultsWithout(action: ActionId): KeyBindings {
  return { ...defaultKeyBindings, [action]: [] }
}

test('keyLabels lists every binding, with readable arrow and numpad names', () => {
  expect(keyLabels('pan.up')).toEqual(['Up', 'W'])
  expect(keyLabels('zoom.in')).toEqual(['+', '=', 'Numpad +', 'Page Up'])
  expect(keyLabels('zoom.out')).toEqual(['-', 'Numpad -', 'Page Down'])
  expect(keyLabels('panel.economy')).toEqual(['E'])
})

const azerty = new Map([
  ['KeyW', 'z'],
  ['KeyQ', 'a'],
  ['Digit1', '&'],
])

test('position keys show what the layout prints', () => {
  expect(chordLabel({ code: 'KeyW' }, azerty)).toBe('Z')
  expect(chordLabel({ code: 'KeyW', ctrl: true }, azerty)).toBe('Ctrl+Z')
  expect(chordLabel({ code: 'Digit1' }, azerty)).toBe('1')
  expect(chordLabel({ code: 'PageUp' }, azerty)).toBe('Page Up')
  expect(chordLabel({ code: 'KeyE' }, azerty)).toBe('E')
  expect(keyLabels('pan.up', { bindings: defaultKeyBindings, layout: azerty })).toEqual(['Up', 'Z'])
})

test('punctuation keys bound by position show their character', () => {
  expect(chordLabel({ code: 'Period' })).toBe('.')
  expect(chordLabel({ code: 'Slash' })).toBe('/')
  // AZERTY's M sits where QWERTY's semicolon is.
  expect(chordLabel({ code: 'Semicolon' }, new Map([['Semicolon', 'm']]))).toBe('M')
})

test("tooltips show the player's keys", () => {
  const keys = { bindings: bindingsWith({ 'panel.economy': [{ key: 'k' }] }), layout: null }
  expect(buttonTooltip(text, keys, 'Economy', 'panel.economy')).toBe('Economy (K)')
})
