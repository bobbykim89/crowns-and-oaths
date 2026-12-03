import {
  defaultKeyBindings,
  type ActionId,
  type KeyBindings,
  type KeyChord,
} from '../data/key-bindings'
import type { Text } from '../data/localization'
import { UI_TEXT } from './text-keys'

const CODE_LABELS: Record<string, string> = {
  Escape: 'Esc',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  NumpadAdd: 'Numpad +',
  NumpadSubtract: 'Numpad -',
}

/** How a key chord is written on screen, e.g. "E", "Space", "Ctrl+S". */
export function chordLabel(chord: KeyChord): string {
  const base =
    'key' in chord
      ? chord.key.toUpperCase()
      : (CODE_LABELS[chord.code] ?? chord.code.replace(/^Key(?=.$)|^Digit(?=.$)/, ''))
  return chord.ctrl ? `Ctrl+${base}` : base
}

/** The label of an action's first binding, or null when it has none. */
export function hotkeyLabel(
  action: ActionId,
  bindings: KeyBindings = defaultKeyBindings,
): string | null {
  const chord = bindings[action][0]
  return chord ? chordLabel(chord) : null
}

/** The label of every binding of an action, in table order, without repeats. */
export function keyLabels(action: ActionId, bindings: KeyBindings = defaultKeyBindings): string[] {
  return [...new Set(bindings[action].map(chordLabel))]
}

/**
 * A button's tooltip: its name, its hotkey in brackets, and an optional note, e.g. why it's disabled. The
 * name and note are already text; the layout comes from the language's tooltip keys.
 */
export function buttonTooltip(
  text: Text,
  name: string,
  action: ActionId | null,
  note?: string,
): string {
  const key = action === null ? null : hotkeyLabel(action)
  const label = key === null ? name : text.t(UI_TEXT.tooltipHotkey, { name, key })
  return note ? text.t(UI_TEXT.tooltipNote, { text: label, note }) : label
}
