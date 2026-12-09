import type { ActionId } from '../data/key-bindings'
import type { MapModeId } from '../render/map-modes'
import type { TradeGood } from '../sim'
import { goBack, initialWikiNav, openArticle, type WikiNav } from '../wiki/nav'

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

/** The Trade panel's new route, as chosen so far: a partner, good and direction, or a home province. */
export type TradeDraft =
  | { kind: 'international'; partner: string | null; good: TradeGood; direction: 'buy' | 'sell' }
  | { kind: 'domestic'; province: string }

export interface UiState {
  /** The side panel on the right, if one is open. */
  openPanel: PanelId | null
  /** The province shown in the left panel and outlined on the map. */
  selectedProvinceId: number | null
  /** The army shown in the left panel instead, its counter marked. Never set with a province. */
  selectedArmy: string | null
  /** The battle shown in the left panel instead, its marker marked. Never set with an army or a province. */
  selectedBattle: string | null
  menuOpen: boolean
  mapMode: MapModeId
  paused: boolean
  speed: Speed
  /** The wiki's open article and Back history. Kept while the wiki is closed, so it reopens where it was. */
  wiki: WikiNav
  /** The country the Diplomacy panel shows; kept while it is closed. */
  diplomacyTarget: string | null
  /** The Trade panel's new route; kept while it is closed. */
  tradeDraft: TradeDraft
  /** The peace dialog is open, over the map. */
  peaceOpen: boolean
}

/** The UI when the game starts. The wiki will open on `wikiStart`. */
export function createInitialUiState(wikiStart: string): UiState {
  return {
    openPanel: null,
    selectedProvinceId: null,
    selectedArmy: null,
    selectedBattle: null,
    menuOpen: false,
    mapMode: 'political',
    paused: true,
    speed: 1,
    wiki: initialWikiNav(wikiStart),
    diplomacyTarget: null,
    tradeDraft: { kind: 'international', partner: null, good: 'food', direction: 'buy' },
    peaceOpen: false,
  }
}

export type UiEvent =
  | { type: 'action'; action: ActionId }
  | { type: 'select'; provinceId: number | null }
  /** Shows an army in the left panel, or closes it. */
  | { type: 'selectArmy'; army: string | null }
  /** Shows a battle in the left panel, or closes it. */
  | { type: 'selectBattle'; battle: string | null }
  /** Shows a wiki article, opening the wiki if it's closed. Later phases' tooltip links use this too. */
  | { type: 'wikiOpen'; articleId: string }
  | { type: 'wikiBack' }
  /** Opens the Diplomacy panel on a country, from a row or a province's link. */
  | { type: 'diplomacyOpen'; country: string }
  /** Replaces the Trade panel's new route. */
  | { type: 'tradeDraft'; draft: TradeDraft }
  /** Opens the peace dialog, pausing the game; and closes it. */
  | { type: 'openPeace' }
  | { type: 'closePeace' }

/** Each side panel, its action, and the roadmap phase that fills it in. Titles are text (`panelTitleKey`). */
export const PANELS: readonly { id: PanelId; action: ActionId; phase: number }[] = [
  { id: 'economy', action: 'panel.economy', phase: 5 },
  { id: 'government', action: 'panel.government', phase: 6 },
  { id: 'diplomacy', action: 'panel.diplomacy', phase: 8 },
  { id: 'trade', action: 'panel.trade', phase: 8 },
  { id: 'military', action: 'panel.military', phase: 9 },
  { id: 'navy', action: 'panel.navy', phase: 10 },
  { id: 'research', action: 'panel.research', phase: 11 },
  { id: 'decisions', action: 'panel.decisions', phase: 7 },
  { id: 'wiki', action: 'panel.wiki', phase: 2 },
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
  'mapMode.tradeRoutes': 'tradeRoutes',
  'mapMode.relationship': 'relationship',
  'mapMode.stability': 'stability',
}

/** The next UI state. Returns the same object when nothing changes. */
export function uiReducer(state: UiState, event: UiEvent): UiState {
  if (event.type === 'select') {
    if (state.menuOpen) return state
    if (
      state.selectedProvinceId === event.provinceId &&
      state.selectedArmy === null &&
      state.selectedBattle === null
    ) {
      return state
    }
    const keep = event.provinceId === null
    return {
      ...state,
      selectedProvinceId: event.provinceId,
      selectedArmy: keep ? state.selectedArmy : null,
      selectedBattle: keep ? state.selectedBattle : null,
    }
  }
  if (event.type === 'selectArmy') {
    if (state.menuOpen) return state
    if (
      state.selectedArmy === event.army &&
      (event.army === null || (state.selectedProvinceId === null && state.selectedBattle === null))
    ) {
      return state
    }
    const keep = event.army === null
    return {
      ...state,
      selectedArmy: event.army,
      selectedProvinceId: keep ? state.selectedProvinceId : null,
      selectedBattle: keep ? state.selectedBattle : null,
    }
  }
  if (event.type === 'selectBattle') {
    if (state.menuOpen) return state
    if (
      state.selectedBattle === event.battle &&
      (event.battle === null || (state.selectedProvinceId === null && state.selectedArmy === null))
    ) {
      return state
    }
    const keep = event.battle === null
    return {
      ...state,
      selectedBattle: event.battle,
      selectedProvinceId: keep ? state.selectedProvinceId : null,
      selectedArmy: keep ? state.selectedArmy : null,
    }
  }
  if (event.type === 'wikiOpen') {
    if (state.menuOpen) return state
    const wiki = openArticle(state.wiki, event.articleId)
    // Opening the wiki pauses; moving between articles while it's open doesn't touch the speed.
    if (state.openPanel === 'wiki') return wiki === state.wiki ? state : { ...state, wiki }
    return { ...withPanel(state, 'wiki'), wiki }
  }
  if (event.type === 'diplomacyOpen') {
    return state.menuOpen ? state : openDiplomacy(state, event.country)
  }
  if (event.type === 'tradeDraft') {
    return state.menuOpen ? state : { ...state, tradeDraft: event.draft }
  }
  if (event.type === 'openPeace') {
    return state.menuOpen ? state : { ...state, peaceOpen: true, paused: true }
  }
  if (event.type === 'closePeace') {
    return state.peaceOpen ? { ...state, peaceOpen: false } : state
  }
  if (event.type === 'wikiBack') {
    if (state.menuOpen) return state
    const wiki = goBack(state.wiki)
    return wiki === state.wiki ? state : { ...state, wiki }
  }
  const { action } = event
  // The game menu is modal: only Esc gets through.
  if (state.menuOpen) return action === 'menu.escape' ? { ...state, menuOpen: false } : state
  if (action === 'menu.escape') return escape(state)

  const panel = PANELS.find((p) => p.action === action)
  if (panel) {
    return state.openPanel === panel.id ? { ...state, openPanel: null } : withPanel(state, panel.id)
  }

  const mode = MAP_MODES[action]
  if (mode) return mode === state.mapMode ? state : { ...state, mapMode: mode }

  const speed = SPEED_SETS[action]
  if (speed) return withSpeed(state, speed)
  if (action === 'speed.up') return withSpeed(state, Math.min(5, state.speed + 1) as Speed)
  if (action === 'speed.down') return withSpeed(state, Math.max(1, state.speed - 1) as Speed)
  if (action === 'speed.pause') return { ...state, paused: !state.paused }

  return state
}

/** The Diplomacy panel open on `country`. */
export function openDiplomacy(state: UiState, country: string): UiState {
  return { ...withPanel(state, 'diplomacy'), diplomacyTarget: country }
}

/**
 * Esc closes one thing, in order: the peace dialog, the side panel, then the left panel (a battle, an army or a province); with nothing
 * open, it opens the menu.
 */
function escape(state: UiState): UiState {
  if (state.peaceOpen) return { ...state, peaceOpen: false }
  if (state.openPanel !== null) return { ...state, openPanel: null }
  if (state.selectedBattle !== null) return { ...state, selectedBattle: null }
  if (state.selectedArmy !== null) return { ...state, selectedArmy: null }
  if (state.selectedProvinceId !== null) return { ...state, selectedProvinceId: null }
  return { ...state, menuOpen: true }
}

/** Opens a side panel. The wiki pauses the game: the player has stopped to read. */
function withPanel(state: UiState, panel: PanelId): UiState {
  return panel === 'wiki'
    ? { ...state, openPanel: panel, paused: true }
    : { ...state, openPanel: panel }
}

function withSpeed(state: UiState, speed: Speed): UiState {
  return speed === state.speed ? state : { ...state, speed }
}
