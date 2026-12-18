import type { ActionId, KeyBindings, KeyChord } from '../data/key-bindings'

/** A keystroke, reduced to what the bindings need. Built from a KeyboardEvent by the DOM adapter. */
export interface KeyInput {
  code: string
  key: string
  /** Ctrl or Meta (Cmd on Mac). Shift is ignored. */
  ctrl: boolean
  alt: boolean
  /** An auto-repeat keydown from holding the key. */
  repeat: boolean
  /** A text field has focus, so no hotkeys may fire. */
  inTextField: boolean
}

/**
 * The action a keystroke triggers, or null. A keystroke triggers at most one action: physical-key
 * (`code`) bindings are checked first, and letter (`key`) bindings only if none matched.
 */
export function resolveAction(bindings: KeyBindings, e: KeyInput): ActionId | null {
  if (e.alt) return null
  const entries = Object.entries(bindings) as [ActionId, readonly KeyChord[]][]
  const find = (matches: (chord: KeyChord) => boolean): ActionId | null => {
    for (const [action, chords] of entries) {
      if (chords.some((chord) => (chord.ctrl ?? false) === e.ctrl && matches(chord))) return action
    }
    return null
  }
  const key = e.key.toLowerCase()
  return (
    find((chord) => 'code' in chord && chord.code === e.code) ??
    find((chord) => 'key' in chord && chord.key === key)
  )
}

/** Keys bound to more than one action, judged on a QWERTY keyboard. Sorted. */
export function findDuplicateKeys(bindings: KeyBindings): string[] {
  const actionsByKey = new Map<string, Set<ActionId>>()
  for (const [action, chords] of Object.entries(bindings) as [ActionId, readonly KeyChord[]][]) {
    for (const chord of chords) {
      const name = (chord.ctrl ? 'ctrl+' : '') + qwertyName(chord)
      actionsByKey.set(name, (actionsByKey.get(name) ?? new Set()).add(action))
    }
  }
  return [...actionsByKey]
    .filter(([, actions]) => actions.size > 1)
    .map(([name]) => name)
    .sort()
}

/** What a US QWERTY keyboard prints, unshifted, on each punctuation key. */
export const QWERTY_PUNCTUATION: Readonly<Record<string, string>> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
}

/**
 * A chord's name on a QWERTY keyboard: its letter, or the character a letter, digit or punctuation key
 * prints, or the key's code.
 */
export function qwertyName(chord: KeyChord): string {
  if ('key' in chord) return chord.key
  const letterOrDigit = /^(?:Key|Digit)(.)$/.exec(chord.code)
  if (letterOrDigit) return letterOrDigit[1]!.toLowerCase()
  return QWERTY_PUNCTUATION[chord.code] ?? chord.code
}

const nonTextInputTypes = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

/** Whether typing into this element would enter text, in which case hotkeys must not fire. */
export function isTextEntryTarget(
  target: { tagName?: string; type?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!target) return false
  if (target.isContentEditable) return true
  if (target.tagName === 'TEXTAREA') return true
  if (target.tagName === 'INPUT') return !nonTextInputTypes.has(target.type ?? 'text')
  return false
}
