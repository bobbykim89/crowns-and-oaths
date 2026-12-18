import {
  defaultKeyBindings,
  type ActionId,
  type KeyBindings,
  type KeyChord,
} from '../data/key-bindings'
import { qwertyName } from './keys'

// The rules for the player's keys: how a keystroke becomes a binding, which bindings clash on the player's
// keyboard, and what moving a key does to the action that had it.

/** What the player's layout prints on each physical key, from `KeyboardEvent.code` to a character. */
export type KeyboardLayout = ReadonlyMap<string, string>

/** Actions whose keys can't change: Esc always opens the game menu. */
export const FIXED_ACTIONS: ReadonlySet<ActionId> = new Set<ActionId>(['menu.escape'])

/** Actions whose keys are kept by position, so they stay under the same fingers on any layout. */
const POSITION_ACTIONS: ReadonlySet<ActionId> = new Set<ActionId>([
  'pan.up',
  'pan.down',
  'pan.left',
  'pan.right',
  'speed.set1',
  'speed.set2',
  'speed.set3',
  'speed.set4',
  'speed.set5',
])

const MODIFIER = /^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^(CapsLock|Fn|FnLock)$/

const ALL = Object.keys(defaultKeyBindings) as ActionId[]
const where = (test: (action: ActionId) => boolean) => ALL.filter(test)

/** A group of actions on the Settings screen. */
export type ActionGroupId = 'time' | 'panels' | 'map' | 'game'

/** The Settings screen's groups, each in the table's order. */
export const ACTION_GROUPS: readonly { id: ActionGroupId; actions: readonly ActionId[] }[] = [
  { id: 'time', actions: where((a) => a.startsWith('speed.')) },
  { id: 'panels', actions: where((a) => a.startsWith('panel.')) },
  {
    id: 'map',
    actions: where((a) => /^(pan|zoom|mapMode)\./.test(a) || a === 'camera.home'),
  },
  {
    id: 'game',
    actions: where(
      (a) => a === 'menu.escape' || a === 'game.quickSave' || a === 'window.fullscreen',
    ),
  },
]

/**
 * What one keystroke a chord answers to, on the player's layout: a position chord is the character the
 * layout prints on that key (or its code when it prints none), a letter chord is its letter. Two chords with
 * the same identity clash. With no layout, QWERTY's.
 */
export function chordIdentity(chord: KeyChord, layout: KeyboardLayout | null): string {
  let name: string
  if ('key' in chord) name = chord.key
  else {
    const printed = layout?.get(chord.code)
    name =
      printed !== undefined && printed.trim() !== '' ? printed.toLowerCase() : qwertyName(chord)
  }
  return chord.ctrl ? `ctrl+${name}` : name
}

/** A single character that types something, not a named key such as F2, Home or Space. */
const isCharacter = (key: string) => [...key].length === 1 && key.trim() !== ''

/** A letter, which Shift only capitalises; a digit or a sign has no case. */
const isCased = (key: string) => key.toLowerCase() !== key.toUpperCase()

/**
 * The binding a keystroke makes for `action`: by position for map movement, the speed digits and named keys,
 * by letter for the rest. A sign typed with Shift (AZERTY's digits, QWERTY's "!" or ">") is bound by position
 * too: the hotkeys ignore Shift, so the key's unshifted binding would answer it first. Null for Esc, Alt
 * combinations and a modifier alone, which can't be bound.
 */
export function chordFor(
  action: ActionId,
  keystroke: { code: string; key: string; ctrl: boolean; alt: boolean; shift?: boolean },
): KeyChord | null {
  const { code, key, ctrl, alt, shift = false } = keystroke
  if (alt || code === 'Escape' || key === 'Escape' || MODIFIER.test(code)) return null
  const byPosition = POSITION_ACTIONS.has(action) || !isCharacter(key) || (shift && !isCased(key))
  const chord: KeyChord = byPosition ? { code } : { key: key.toLowerCase() }
  return ctrl ? { ...chord, ctrl: true } : chord
}

/**
 * The bindings with `chord` in `action`'s `slot` (0 or 1). The action keeps only its first two chords. Any
 * other action's chord that clashes with it on `layout` is taken away, which may leave that action unbound.
 * A fixed action's keys don't change.
 */
export function assignKey(
  bindings: KeyBindings,
  action: ActionId,
  slot: 0 | 1,
  chord: KeyChord,
  layout: KeyboardLayout | null,
): KeyBindings {
  if (FIXED_ACTIONS.has(action)) return bindings
  const id = chordIdentity(chord, layout)
  const slots: (KeyChord | undefined)[] = bindings[action].slice(0, 2)
  slots[slot] = chord
  const seen = new Set<string>()
  const own = slots.filter((c): c is KeyChord => {
    if (c === undefined) return false
    const cid = chordIdentity(c, layout)
    if (seen.has(cid)) return false
    seen.add(cid)
    return true
  })
  const next: Record<string, readonly KeyChord[]> = {}
  for (const other of ALL) {
    next[other] =
      other === action
        ? own
        : bindings[other].filter((c) => FIXED_ACTIONS.has(other) || chordIdentity(c, layout) !== id)
  }
  return next as KeyBindings
}

/** Actions left with no key, in table order. */
export function unboundActions(bindings: KeyBindings): ActionId[] {
  return ALL.filter((action) => bindings[action].length === 0)
}
