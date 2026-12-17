import type { ActionId } from '../data/key-bindings'

/** Actions whose buttons are disabled because their system isn't built yet, keyed to why, as text keys. */
const COMING: Partial<Record<ActionId, string>> = {}

/** The text key for why an action does nothing yet, or null when it works. Buttons and the wiki share it. */
export function comingNote(action: ActionId): string | null {
  return COMING[action] ?? null
}
