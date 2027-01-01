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
  | 'faction'
  | 'worldLog'
  | 'wiki'

export type Speed = 1 | 2 | 3 | 4 | 5

/**
 * The Trade panel's new route, as chosen so far: a partner, good and direction; a seller, a buyer and a good to carry
 * between them; or a home province.
 */
export type TradeDraft =
  | { kind: 'international'; partner: string | null; good: TradeGood; direction: 'buy' | 'sell' }
  | { kind: 'middleman'; seller: string | null; buyer: string | null; good: TradeGood }
  | { kind: 'domestic'; province: string }

/** The province panel's tabs; Overview is the only one for a province not the player's. */
export type ProvinceTab = 'overview' | 'buildings' | 'army' | 'navy'

/** An international route's good and direction as its editor has them, before Change. */
export interface RouteEdit {
  route: string
  good: TradeGood
  direction: 'buy' | 'sell'
}

export interface UiState {
  /** The side panel on the right, if one is open. */
  openPanel: PanelId | null
  /** The province shown in the left panel and outlined on the map. */
  selectedProvinceId: number | null
  /** The army shown in the left panel instead, its counter marked. Never set with a province. */
  selectedArmy: string | null
  /** The battle shown in the left panel instead, its marker marked. Never set with an army or a province. */
  selectedBattle: string | null
  /** The fleet shown in the left panel instead, its counter marked. At most one left-panel item is set. */
  selectedFleet: string | null
  /** The naval battle shown in the left panel instead, its marker marked. */
  selectedNavalBattle: string | null
  menuOpen: boolean
  /** What the open game menu shows: its buttons, the Save dialog or the Load screen. */
  menuScreen: MenuScreen
  mapMode: MapModeId
  paused: boolean
  speed: Speed
  /** The wiki's open article and Back history. Kept while the wiki is closed, so it reopens where it was. */
  wiki: WikiNav
  /** The country the Diplomacy panel shows; kept while it is closed. */
  diplomacyTarget: string | null
  /** The Trade panel's new route; kept while it is closed. */
  tradeDraft: TradeDraft
  /** Which of the Trade panel's best deals show; kept while it is closed. */
  dealFilter: DealFilter
  /** The province panel's chosen tab, kept from one province to the next. */
  provinceTab: ProvinceTab
  /** The Trade panel's open route editor, or null. */
  routeEdit: RouteEdit | null
  /** The war whose peace dialog is open over the map, or null. */
  peaceWar: string | null
  /** The provinces ticked in the open peace dialog, from its rows or the map; empty while it's closed. */
  peaceTicked: readonly string[]
  /** Picking sea zones on the map for a fleet's patrol (any number), raid or landing support (one), or null. */
  picking: Picking | null
}

/** The Trade panel's best deals narrowed to a good; to buying, selling or middleman routes; or neither (null). */
export interface DealFilter {
  good: TradeGood | null
  direction: 'buy' | 'sell' | 'middleman' | null
}

export type MenuScreen = 'main' | 'save' | 'load' | 'settings'

export interface Picking {
  kind: 'patrol' | 'raid' | 'support'
  fleet: string
  /** The zones picked so far, in the order picked. */
  zones: readonly string[]
}

/** The UI when the game starts. The wiki will open on `wikiStart`. */
export function createInitialUiState(wikiStart: string): UiState {
  return {
    openPanel: null,
    selectedProvinceId: null,
    selectedArmy: null,
    selectedBattle: null,
    selectedFleet: null,
    selectedNavalBattle: null,
    menuOpen: false,
    menuScreen: 'main',
    mapMode: 'political',
    paused: true,
    speed: 1,
    wiki: initialWikiNav(wikiStart),
    diplomacyTarget: null,
    tradeDraft: { kind: 'international', partner: null, good: 'food', direction: 'buy' },
    dealFilter: { good: null, direction: null },
    routeEdit: null,
    provinceTab: 'overview',
    peaceWar: null,
    peaceTicked: [],
    picking: null,
  }
}

export type UiEvent =
  | { type: 'action'; action: ActionId }
  | { type: 'select'; provinceId: number | null }
  /** Shows an army in the left panel, or closes it. */
  | { type: 'selectArmy'; army: string | null }
  /** Shows a battle in the left panel, or closes it. */
  | { type: 'selectBattle'; battle: string | null }
  /** Shows a fleet in the left panel, or closes it. */
  | { type: 'selectFleet'; fleet: string | null }
  /** Shows a naval battle in the left panel, or closes it. */
  | { type: 'selectNavalBattle'; battle: string | null }
  /** Shows a wiki article, opening the wiki if it's closed. Later phases' tooltip links use this too. */
  | { type: 'wikiOpen'; articleId: string }
  | { type: 'wikiBack' }
  /** Shows a screen of the open game menu. */
  | { type: 'menuScreen'; screen: MenuScreen }
  /** Opens the Diplomacy panel on a country, from a row or a province's link. */
  | { type: 'diplomacyOpen'; country: string }
  /** Replaces the Trade panel's new route. */
  | { type: 'tradeDraft'; draft: TradeDraft }
  /** Replaces the filter of the Trade panel's best deals. */
  | { type: 'dealFilter'; filter: DealFilter }
  /** Shows a tab of the province panel. */
  | { type: 'provinceTab'; tab: ProvinceTab }
  /** Opens the route editor, changes what it has, or (null) closes it. */
  | { type: 'routeEdit'; edit: RouteEdit | null }
  /** Opens the peace dialog for one war, pausing the game; and closes it. */
  | { type: 'openPeace'; war: string }
  /** Pauses the game, as the year 500 does. */
  | { type: 'pause' }
  | { type: 'closePeace' }
  /** Ticks a province in the open peace dialog, or unticks it. */
  | { type: 'peaceToggle'; province: string }
  /** Starts picking sea zones for `fleet`'s patrol or raid. */
  | { type: 'pickStart'; kind: 'patrol' | 'raid' | 'support'; fleet: string }
  /** A sea zone clicked while picking: a patrol toggles it; a raid's or landing support's one zone ends picking. */
  | { type: 'pickZone'; zone: string }
  /** Done, or picking cancelled. */
  | { type: 'pickEnd' }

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
  { id: 'faction', action: 'panel.faction', phase: 12 },
  { id: 'worldLog', action: 'panel.worldLog', phase: 13 },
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
  'mapMode.navalDominance': 'navalDominance',
  'mapMode.relationship': 'relationship',
  'mapMode.stability': 'stability',
  'mapMode.legitimacy': 'legitimacy',
  'mapMode.luxuries': 'luxuries',
}

/** The next UI state. Returns the same object when nothing changes. */
export function uiReducer(state: UiState, event: UiEvent): UiState {
  if (event.type === 'select') return selectLeft(state, 'selectedProvinceId', event.provinceId)
  if (event.type === 'selectArmy') return selectLeft(state, 'selectedArmy', event.army)
  if (event.type === 'selectBattle') return selectLeft(state, 'selectedBattle', event.battle)
  if (event.type === 'selectFleet') return selectLeft(state, 'selectedFleet', event.fleet)
  if (event.type === 'selectNavalBattle') {
    return selectLeft(state, 'selectedNavalBattle', event.battle)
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
  if (event.type === 'dealFilter') {
    return state.menuOpen ? state : { ...state, dealFilter: event.filter }
  }
  if (event.type === 'provinceTab') {
    return state.menuOpen || state.provinceTab === event.tab
      ? state
      : { ...state, provinceTab: event.tab }
  }
  if (event.type === 'routeEdit') {
    return state.menuOpen ? state : { ...state, routeEdit: event.edit }
  }
  if (event.type === 'openPeace') {
    return state.menuOpen ? state : { ...state, peaceWar: event.war, peaceTicked: [], paused: true }
  }
  if (event.type === 'pause') return state.paused ? state : { ...state, paused: true }
  if (event.type === 'closePeace') {
    return state.peaceWar !== null ? { ...state, peaceWar: null, peaceTicked: [] } : state
  }
  if (event.type === 'peaceToggle') {
    if (state.menuOpen || state.peaceWar === null) return state
    const ticked = state.peaceTicked
    const peaceTicked = ticked.includes(event.province)
      ? ticked.filter((p) => p !== event.province)
      : [...ticked, event.province]
    return { ...state, peaceTicked }
  }
  if (event.type === 'pickStart') {
    return state.menuOpen
      ? state
      : { ...state, picking: { kind: event.kind, fleet: event.fleet, zones: [] } }
  }
  if (event.type === 'pickZone') {
    const picking = state.picking
    if (!picking || state.menuOpen) return state
    if (picking.kind !== 'patrol') return { ...state, picking: null }
    const zones = picking.zones.includes(event.zone)
      ? picking.zones.filter((z) => z !== event.zone)
      : [...picking.zones, event.zone]
    return { ...state, picking: { ...picking, zones } }
  }
  if (event.type === 'pickEnd') {
    return state.picking === null ? state : { ...state, picking: null }
  }
  if (event.type === 'wikiBack') {
    if (state.menuOpen) return state
    const wiki = goBack(state.wiki)
    return wiki === state.wiki ? state : { ...state, wiki }
  }
  if (event.type === 'menuScreen') {
    return !state.menuOpen || state.menuScreen === event.screen
      ? state
      : { ...state, menuScreen: event.screen }
  }
  const { action } = event
  // The game menu is modal: only Esc gets through. On Save or Load it goes back to the menu's buttons;
  // Settings handles its own Esc, which may cancel a key change instead, so it's left to the screen.
  if (state.menuOpen) {
    if (action !== 'menu.escape' || state.menuScreen === 'settings') return state
    return state.menuScreen === 'main'
      ? { ...state, menuOpen: false }
      : { ...state, menuScreen: 'main' }
  }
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
  // The peace dialog keeps the clock stopped: Space and Play wait until it closes.
  if (action === 'speed.pause') {
    return state.peaceWar !== null ? state : { ...state, paused: !state.paused }
  }

  return state
}

/** What the left panel can show: one at a time. */
const LEFT_KEYS = [
  'selectedProvinceId',
  'selectedArmy',
  'selectedBattle',
  'selectedFleet',
  'selectedNavalBattle',
] as const
type LeftKey = (typeof LEFT_KEYS)[number]

/**
 * Shows `value` in the left panel under `key`, clearing the others; null clears only `key`. The same
 * object back when nothing changes, and while the menu is open.
 */
function selectLeft<K extends LeftKey>(state: UiState, key: K, value: UiState[K]): UiState {
  if (state.menuOpen) return state
  const others = LEFT_KEYS.filter((k) => k !== key)
  if (state[key] === value && (value === null || others.every((k) => state[k] === null))) {
    return state
  }
  if (value === null) return { ...state, [key]: null }
  const cleared = Object.fromEntries(others.map((k) => [k, null]))
  return { ...state, ...cleared, [key]: value }
}

/** The Diplomacy panel open on `country`. */
export function openDiplomacy(state: UiState, country: string): UiState {
  return { ...withPanel(state, 'diplomacy'), diplomacyTarget: country }
}

/**
 * Esc closes one thing, in order: zone picking, the peace dialog, the side panel, then the left panel (a naval battle, a fleet, a battle, an army or a province); with nothing
 * open, it opens the menu.
 */
function escape(state: UiState): UiState {
  if (state.picking !== null) return { ...state, picking: null }
  if (state.peaceWar !== null) return { ...state, peaceWar: null, peaceTicked: [] }
  if (state.openPanel !== null) return { ...state, openPanel: null }
  if (state.selectedNavalBattle !== null) return { ...state, selectedNavalBattle: null }
  if (state.selectedFleet !== null) return { ...state, selectedFleet: null }
  if (state.selectedBattle !== null) return { ...state, selectedBattle: null }
  if (state.selectedArmy !== null) return { ...state, selectedArmy: null }
  if (state.selectedProvinceId !== null) return { ...state, selectedProvinceId: null }
  return { ...state, menuOpen: true, menuScreen: 'main' }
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
