import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  defaultKeyBindings,
  type ActionId,
  type KeyBindings,
  type KeyChord,
} from '../data/key-bindings'
import { buttonTooltip, chordLabel, hotkeyLabel, keyLabels } from './hotkey-label'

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
  expect(hotkeyLabel('panel.economy', defaultsWithout('panel.economy'))).toBeNull()
})

test('tooltips are the name and the hotkey from the table', () => {
  expect(buttonTooltip(text, 'Economy', 'panel.economy')).toBe('Economy (E)')
  expect(buttonTooltip(text, 'Pause', 'speed.pause')).toBe('Pause (Space)')
  expect(buttonTooltip(text, 'Exit Game', null)).toBe('Exit Game')
  expect(buttonTooltip(text, 'Save', 'game.quickSave', 'Coming in Phase 14')).toBe(
    'Save (Ctrl+S) — Coming in Phase 14',
  )
  expect(buttonTooltip(text, 'Load', null, 'Coming in Phase 14')).toBe('Load — Coming in Phase 14')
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
