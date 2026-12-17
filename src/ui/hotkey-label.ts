import {
  defaultKeyBindings,
  type ActionId,
  type KeyBindings,
  type KeyChord,
} from '../data/key-bindings'
import type { Text } from '../data/localization'
import type { KeyboardLayout } from '../input/rebinding'
import { UI_TEXT } from './text-keys'

/** The player's keys: their bindings, and the keyboard layout their letter positions are shown in. */
export interface Keys {
  bindings: KeyBindings
  /** What each key position prints, from the browser; null when it can't tell, which shows QWERTY. */
  layout: KeyboardLayout | null
}

/** The default table on a QWERTY keyboard. */
export const defaultKeys: Keys = { bindings: defaultKeyBindings, layout: null }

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

/**
 * How a key chord is written on screen, e.g. "E", "Space", "Ctrl+S". A letter position shows what the
 * player's layout prints there (W's position is "Z" on AZERTY); digits and named keys keep their names.
 */
export function chordLabel(chord: KeyChord, layout: KeyboardLayout | null = null): string {
  const base = 'key' in chord ? chord.key.toUpperCase() : codeLabel(chord.code, layout)
  return chord.ctrl ? `Ctrl+${base}` : base
}

function codeLabel(code: string, layout: KeyboardLayout | null): string {
  const printed = /^Key.$/.test(code) ? layout?.get(code) : undefined
  if (printed && printed.trim().length === 1) return printed.toUpperCase()
  return CODE_LABELS[code] ?? code.replace(/^Key(?=.$)|^Digit(?=.$)/, '')
}

/** The label of an action's first binding, or null when it has none. */
export function hotkeyLabel(action: ActionId, keys: Keys = defaultKeys): string | null {
  const chord = keys.bindings[action][0]
  return chord ? chordLabel(chord, keys.layout) : null
}

/** The label of every binding of an action, in table order, without repeats. */
export function keyLabels(action: ActionId, keys: Keys = defaultKeys): string[] {
  return [...new Set(keys.bindings[action].map((chord) => chordLabel(chord, keys.layout)))]
}

/**
 * A button's tooltip: its name, the player's hotkey in brackets, and an optional note, e.g. why it's
 * disabled. The name and note are already text; the layout comes from the language's tooltip keys.
 */
export function buttonTooltip(
  text: Text,
  keys: Keys,
  name: string,
  action: ActionId | null,
  note?: string,
): string {
  const key = action === null ? null : hotkeyLabel(action, keys)
  const label = key === null ? name : text.t(UI_TEXT.tooltipHotkey, { name, key })
  return note ? text.t(UI_TEXT.tooltipNote, { text: label, note }) : label
}
