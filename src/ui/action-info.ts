import type { ActionId } from '../data/key-bindings'

/** What each action does, in the words the player sees, e.g. in the wiki's Hotkeys table. */
export const ACTION_NAMES: Readonly<Record<ActionId, string>> = {
  'pan.up': 'Move the map up',
  'pan.down': 'Move the map down',
  'pan.left': 'Move the map left',
  'pan.right': 'Move the map right',
  'zoom.in': 'Zoom in',
  'zoom.out': 'Zoom out',
  'speed.pause': 'Pause or resume',
  'speed.set1': 'Speed 1',
  'speed.set2': 'Speed 2',
  'speed.set3': 'Speed 3',
  'speed.set4': 'Speed 4',
  'speed.set5': 'Speed 5',
  'speed.up': 'Speed up',
  'speed.down': 'Slow down',
  'panel.economy': 'Open Economy',
  'panel.government': 'Open Government',
  'panel.diplomacy': 'Open Diplomacy',
  'panel.trade': 'Open Trade',
  'panel.military': 'Open Military',
  'panel.navy': 'Open Navy',
  'panel.research': 'Open Research',
  'panel.decisions': 'Open Decisions',
  'panel.wiki': 'Open the wiki',
  'mapMode.political': 'Political map mode',
  'mapMode.terrain': 'Terrain map mode',
  'mapMode.tradeRoutes': 'Trade routes map mode',
  'mapMode.navalDominance': 'Naval dominance map mode',
  'mapMode.relationship': 'Relationship map mode',
  'mapMode.stability': 'Stability map mode',
  'menu.escape': 'Close a panel or open the game menu',
  'game.quickSave': 'Quick save',
  'camera.home': 'Jump to the capital',
  'window.fullscreen': 'Toggle fullscreen',
}

const LATER_PHASE = 'Coming in a later phase'

/** Actions whose buttons are disabled because their system isn't built yet, and why. */
const COMING: Partial<Record<ActionId, string>> = {
  'mapMode.tradeRoutes': LATER_PHASE,
  'mapMode.navalDominance': LATER_PHASE,
  'mapMode.relationship': LATER_PHASE,
  'mapMode.stability': LATER_PHASE,
  'game.quickSave': 'Coming in Phase 14',
}

/** Why an action does nothing yet, or null when it works. Buttons and the wiki share this text. */
export function comingNote(action: ActionId): string | null {
  return COMING[action] ?? null
}
