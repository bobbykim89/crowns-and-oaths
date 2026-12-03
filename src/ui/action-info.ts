import type { ActionId } from '../data/key-bindings'
import { UI_TEXT } from './text-keys'

/** Actions whose buttons are disabled because their system isn't built yet, keyed to why, as text keys. */
const COMING: Partial<Record<ActionId, string>> = {
  'mapMode.tradeRoutes': UI_TEXT.comingLater,
  'mapMode.navalDominance': UI_TEXT.comingLater,
  'mapMode.relationship': UI_TEXT.comingLater,
  'mapMode.stability': UI_TEXT.comingLater,
  'game.quickSave': UI_TEXT.comingPhase14,
}

/** The text key for why an action does nothing yet, or null when it works. Buttons and the wiki share it. */
export function comingNote(action: ActionId): string | null {
  return COMING[action] ?? null
}
