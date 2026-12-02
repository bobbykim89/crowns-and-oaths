import type { ActionId } from '../data/key-bindings'
import type { MapModeId } from '../render/map-modes'

// All UI state, and the one place it changes. Key presses and button clicks both arrive here as the same
// action IDs, so a button can never behave differently from its hotkey.

export type PanelId =
  | 'economy'
  | 'government'
  | 'diplomacy'
  | 'trade'
  | 'military'
  | 'navy'
  | 'research'
  | 'decisions'
  | 'wiki'

export type Speed = 1 | 2 | 3 | 4 | 5

export interface UiState {
  /** The side panel on the right, if one is open. */
  openPanel: PanelId | null
  /** The province shown in the left panel and outlined on the map. */
  selectedProvinceId: number | null
  menuOpen: boolean
  mapMode: MapModeId
  paused: boolean
  speed: Speed
}

export const initialUiState: UiState = {
  openPanel: null,
  selectedProvinceId: null,
  menuOpen: false,
  mapMode: 'political',
  paused: true,
  speed: 1,
}

export type UiEvent =
  { type: 'action'; action: ActionId } | { type: 'select'; provinceId: number | null }

/** Each side panel, its action, its title, and the roadmap phase that fills it in. */
export const PANELS: readonly { id: PanelId; action: ActionId; title: string; phase: number }[] = [
  { id: 'economy', action: 'panel.economy', title: 'Economy', phase: 5 },
  { id: 'government', action: 'panel.government', title: 'Government', phase: 6 },
  { id: 'diplomacy', action: 'panel.diplomacy', title: 'Diplomacy', phase: 8 },
  { id: 'trade', action: 'panel.trade', title: 'Trade', phase: 8 },
  { id: 'military', action: 'panel.military', title: 'Military', phase: 9 },
  { id: 'navy', action: 'panel.navy', title: 'Navy', phase: 10 },
  { id: 'research', action: 'panel.research', title: 'Research', phase: 11 },
  { id: 'decisions', action: 'panel.decisions', title: 'Decisions', phase: 7 },
  { id: 'wiki', action: 'panel.wiki', title: 'Wiki', phase: 2 },
]

const SPEED_SETS: Partial<Record<ActionId, Speed>> = {
  'speed.set1': 1,
  'speed.set2': 2,
  'speed.set3': 3,
  'speed.set4': 4,
  'speed.set5': 5,
}

const MAP_MODES: Partial<Record<ActionId, MapModeId>> = {
  'mapMode.political': 'political',
  'mapMode.terrain': 'terrain',
}

/** The next UI state. Returns the same object when nothing changes. */
export function uiReducer(state: UiState, event: UiEvent): UiState {
  if (event.type === 'select') {
    if (state.menuOpen || state.selectedProvinceId === event.provinceId) return state
    return { ...state, selectedProvinceId: event.provinceId }
  }
  const { action } = event
  // The game menu is modal: only Esc gets through.
  if (state.menuOpen) return action === 'menu.escape' ? { ...state, menuOpen: false } : state
  if (action === 'menu.escape') return escape(state)

  const panel = PANELS.find((p) => p.action === action)
  if (panel) return { ...state, openPanel: state.openPanel === panel.id ? null : panel.id }

  const mode = MAP_MODES[action]
  if (mode) return mode === state.mapMode ? state : { ...state, mapMode: mode }

  const speed = SPEED_SETS[action]
  if (speed) return withSpeed(state, speed)
  if (action === 'speed.up') return withSpeed(state, Math.min(5, state.speed + 1) as Speed)
  if (action === 'speed.down') return withSpeed(state, Math.max(1, state.speed - 1) as Speed)
  if (action === 'speed.pause') return { ...state, paused: !state.paused }

  return state
}

/** Esc closes one thing, in order: side panel, then province panel; with nothing open, it opens the menu. */
function escape(state: UiState): UiState {
  if (state.openPanel !== null) return { ...state, openPanel: null }
  if (state.selectedProvinceId !== null) return { ...state, selectedProvinceId: null }
  return { ...state, menuOpen: true }
}

function withSpeed(state: UiState, speed: Speed): UiState {
  return speed === state.speed ? state : { ...state, speed }
}
