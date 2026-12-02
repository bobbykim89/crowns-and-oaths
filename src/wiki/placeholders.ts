import type { Token } from 'marked'
import type { ActionId, KeyBindings } from '../data/key-bindings'
import { ACTION_NAMES, comingNote } from '../ui/action-info'
import { keyLabels } from '../ui/hotkey-label'

/** A piece of article text: plain text, or a `{kind:arg}` placeholder to fill in when shown. */
export type PlaceholderPart = string | { kind: string; arg: string; raw: string }

const PLACEHOLDER = /\{([a-z]+):([A-Za-z0-9.-]+)\}/g

/** Splits text into plain runs and placeholders, in order. Empty runs are left out. */
export function splitPlaceholders(text: string): PlaceholderPart[] {
  const parts: PlaceholderPart[] = []
  let last = 0
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push({ kind: m[1]!, arg: m[2]!, raw: m[0] })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

/** Why a placeholder can't be filled in, or null when it can. */
export function placeholderProblem(
  kind: string,
  arg: string,
  bindings: KeyBindings,
): string | null {
  if (kind === 'key') return arg in bindings ? null : `{key:${arg}} names no action`
  if (kind === 'table') return arg === 'hotkeys' ? null : `{table:${arg}} is not a known table`
  return `{${kind}:${arg}}: unknown placeholder kind "${kind}"`
}

/** One row of the Hotkeys table: an action, its name, every key bound to it, and why it waits, if it does. */
export interface HotkeyRow {
  action: ActionId
  name: string
  keys: string[]
  note: string | null
}

/** Every action in the bindings table, in table order. */
export function hotkeyRows(bindings: KeyBindings): HotkeyRow[] {
  return (Object.keys(bindings) as ActionId[]).map((action) => ({
    action,
    name: ACTION_NAMES[action],
    keys: keyLabels(action, bindings),
    note: comingNote(action),
  }))
}

/** The table a paragraph stands for when it holds nothing but a `{table:…}` placeholder, else null. */
export function soleTablePlaceholder(token: Token): string | null {
  if (token.type !== 'paragraph') return null
  const m = /^\{table:([A-Za-z0-9.-]+)\}$/.exec(token.text.trim())
  return m ? m[1]! : null
}
