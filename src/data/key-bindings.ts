// The one key bindings table. Input handlers turn keystrokes into these action IDs; nothing else
// reads raw keys. Phase 14's rebinding screen will store the player's changes on top of this table.

export type ActionId =
  | 'pan.up'
  | 'pan.down'
  | 'pan.left'
  | 'pan.right'
  | 'zoom.in'
  | 'zoom.out'
  | 'speed.pause'
  | 'speed.set1'
  | 'speed.set2'
  | 'speed.set3'
  | 'speed.set4'
  | 'speed.set5'
  | 'speed.up'
  | 'speed.down'
  | 'panel.economy'
  | 'panel.government'
  | 'panel.diplomacy'
  | 'panel.trade'
  | 'panel.military'
  | 'panel.navy'
  | 'panel.research'
  | 'panel.decisions'
  | 'panel.faction'
  | 'panel.worldLog'
  | 'panel.wiki'
  | 'mapMode.political'
  | 'mapMode.terrain'
  | 'mapMode.tradeRoutes'
  | 'mapMode.navalDominance'
  | 'mapMode.relationship'
  | 'mapMode.stability'
  | 'mapMode.legitimacy'
  | 'mapMode.luxuries'
  | 'menu.escape'
  | 'game.quickSave'
  | 'camera.home'
  | 'window.fullscreen'

/**
 * One way to trigger an action. `code` matches the physical key position (`KeyboardEvent.code`), so
 * map movement sits under the same fingers on any layout. `key` matches the typed character
 * (`KeyboardEvent.key`, lower case), so letter shortcuts follow the letter on the key. `ctrl` means
 * Ctrl, or Cmd on Mac.
 */
export type KeyChord = { code: string; ctrl?: boolean } | { key: string; ctrl?: boolean }

export type KeyBindings = Readonly<Record<ActionId, readonly KeyChord[]>>

export const defaultKeyBindings: KeyBindings = {
  'pan.up': [{ code: 'ArrowUp' }, { code: 'KeyW' }],
  'pan.down': [{ code: 'ArrowDown' }, { code: 'KeyS' }],
  'pan.left': [{ code: 'ArrowLeft' }, { code: 'KeyA' }],
  'pan.right': [{ code: 'ArrowRight' }, { code: 'KeyD' }],
  'zoom.in': [{ key: '+' }, { key: '=' }, { code: 'NumpadAdd' }, { code: 'PageUp' }],
  'zoom.out': [{ key: '-' }, { code: 'NumpadSubtract' }, { code: 'PageDown' }],
  'speed.pause': [{ code: 'Space' }],
  'speed.set1': [{ code: 'Digit1' }],
  'speed.set2': [{ code: 'Digit2' }],
  'speed.set3': [{ code: 'Digit3' }],
  'speed.set4': [{ code: 'Digit4' }],
  'speed.set5': [{ code: 'Digit5' }],
  'speed.up': [{ key: '>' }, { key: '.' }],
  'speed.down': [{ key: '<' }, { key: ',' }],
  'panel.economy': [{ key: 'e' }],
  'panel.government': [{ key: 'g' }],
  'panel.diplomacy': [{ key: 'f' }],
  'panel.trade': [{ key: 't' }],
  'panel.military': [{ key: 'm' }],
  'panel.navy': [{ key: 'n' }],
  'panel.research': [{ key: 'r' }],
  'panel.decisions': [{ key: 'c' }],
  'panel.faction': [{ key: 'b' }],
  'panel.worldLog': [{ key: 'l' }],
  'panel.wiki': [{ key: 'h' }],
  'mapMode.political': [{ code: 'F1' }],
  'mapMode.terrain': [{ code: 'F2' }],
  'mapMode.tradeRoutes': [{ code: 'F3' }],
  'mapMode.navalDominance': [{ code: 'F4' }],
  'mapMode.relationship': [{ code: 'F5' }],
  'mapMode.stability': [{ code: 'F6' }],
  'mapMode.legitimacy': [{ code: 'F7' }],
  'mapMode.luxuries': [{ code: 'F8' }],
  'menu.escape': [{ code: 'Escape' }],
  'game.quickSave': [{ key: 's', ctrl: true }],
  'camera.home': [{ code: 'Home' }],
  'window.fullscreen': [{ code: 'F11' }],
}

/** Actions that run for as long as the key is held. Every other action fires once per press. */
export const holdActions: ReadonlySet<ActionId> = new Set<ActionId>([
  'pan.up',
  'pan.down',
  'pan.left',
  'pan.right',
  'zoom.in',
  'zoom.out',
])
