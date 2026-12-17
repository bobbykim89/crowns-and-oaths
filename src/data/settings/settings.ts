import { defaultKeyBindings, type ActionId, type KeyBindings, type KeyChord } from '../key-bindings'
import { z } from '../zod'

// The player's settings, as `settings.json` holds them. The main process keeps the file; this module gives
// it meaning. A field that is missing or wrong takes its default, and no file can take Esc or leave an
// action without a key.

/** The player's keys, only for the actions they changed: each action's full list of chords. */
export type KeyOverrides = Partial<Record<ActionId, readonly KeyChord[]>>

export interface Settings {
  keys: KeyOverrides
  fullscreen: boolean
  autosave: boolean
  /** A language folder's ID under `localization/`. */
  language: string
}

export const defaultSettings: Settings = {
  keys: {},
  fullscreen: false,
  autosave: true,
  language: 'en',
}

const chordSchema = z.union([
  z.object({ code: z.string().min(1), ctrl: z.boolean().optional() }).strict(),
  z.object({ key: z.string().min(1), ctrl: z.boolean().optional() }).strict(),
])

/** Esc opens the game menu, always: no file may bind it elsewhere or change it. */
const isEscape = (chord: KeyChord) =>
  'code' in chord ? chord.code === 'Escape' : chord.key.toLowerCase() === 'escape'

function parseKeys(raw: unknown): KeyOverrides {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const keys: KeyOverrides = {}
  for (const [action, value] of Object.entries(raw)) {
    if (!Object.hasOwn(defaultKeyBindings, action) || action === 'menu.escape') continue
    const chords = z.array(chordSchema).min(1).safeParse(value)
    if (!chords.success || chords.data.some(isEscape)) continue
    keys[action as ActionId] = chords.data
  }
  return keys
}

/** The settings in a file's JSON, field by field; anything missing or wrong is the default. */
export function parseSettings(raw: unknown): Settings {
  const file =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}
  const pick = <T>(schema: z.ZodType<T>, value: unknown, fallback: T): T => {
    const result = schema.safeParse(value)
    return result.success ? result.data : fallback
  }
  return {
    keys: parseKeys(file['keys']),
    fullscreen: pick(z.boolean(), file['fullscreen'], defaultSettings.fullscreen),
    autosave: pick(z.boolean(), file['autosave'], defaultSettings.autosave),
    language: pick(z.string().min(1), file['language'], defaultSettings.language),
  }
}

/** The bindings table with the player's keys on top. */
export function bindingsWith(keys: KeyOverrides): KeyBindings {
  return { ...defaultKeyBindings, ...keys }
}

const sameChords = (a: readonly KeyChord[], b: readonly KeyChord[]) =>
  JSON.stringify(a) === JSON.stringify(b)

/** The actions whose chords differ from the table's, to store. */
export function overridesOf(bindings: KeyBindings): KeyOverrides {
  const keys: KeyOverrides = {}
  for (const action of Object.keys(defaultKeyBindings) as ActionId[]) {
    if (!sameChords(bindings[action], defaultKeyBindings[action])) keys[action] = bindings[action]
  }
  return keys
}
