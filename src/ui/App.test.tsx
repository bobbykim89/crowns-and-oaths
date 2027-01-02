// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { loadBaseContent } from '../../tests/support/base-content'
import type { GameMap } from '../data/content/game-map'
import {
  armiesOf,
  toDayNumber,
  capitalOf,
  applyCommand,
  cedeProvince,
  declareWar,
  fixed,
  fleetsOf,
  landingPath,
  newGame,
  REBELS,
  type GameState,
} from '../sim'
import {
  addArmy,
  addBattle,
  onlyArmies,
  withPower,
  withProvince,
  withRelation,
} from '../sim/test-rules'
import { loadBaseContentWith } from '../../tests/support/base-content'
import { memorySaves } from '../../tests/support/memory-saves'
import { contentInLanguage } from '../data/content/load-content'
import { bindingsWith, defaultSettings, type Settings } from '../data/settings/settings'
import { defaultKeys } from './hotkey-label'
import { PlayerSettingsProvider, type PlayerSettings } from './settings-context'
import type { GameSavesApi } from '../app/save-api'
import { encodeState, newSaveHeader, readHeader } from '../data/saves/save-file'
import { App } from './App'
import { MAX_FRAME_SECONDS } from './game-clock'
import { currentStamp } from './build-info'
import { textProvinceName } from './event-view'
import type { MapViewProps } from './MapView'
import { withWar } from '../sim/test-rules'
import type { FrameSource } from './use-game-clock'
import { e2eRules, type E2EGameHook } from './e2e-hook'

afterEach(() => {
  cleanup()
  setVisibility('visible')
  vi.useRealTimers()
})

const map: GameMap = {
  width: 2,
  height: 2,
  capitalProvinceId: 16,
  countries: [
    { id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true, stars: 1, capital: null },
  ],
  provinces: [
    {
      id: 16,
      key: 'lisco',
      name: 'Lisco',
      kind: 'land',
      terrain: 'plains',
      features: [],
      region: 'aravell',
      luxury: null,
      owner: 'A',
      pieces: [],
      neighbors: [41],
      center: [0.5, 0.5],
    },
    {
      id: 41,
      key: 'orlen_sea',
      name: 'Orlen Sea',
      kind: 'sea',
      terrain: 'sea',
      features: [],
      region: null,
      luxury: null,
      owner: null,
      pieces: [],
      neighbors: [16],
      center: [1.5, 0.5],
    },
  ],
  terrains: [],
  regions: [{ id: 'aravell', name: 'Aravell' }],
  luxuries: [],
  features: [],
  borders: [],
  grid: new Uint16Array([16, 41, 16, 41]),
}

/**
 * The real base content, with a two-province map so tests can name provinces, and no event rolled at random
 * (as in the e2e build), so the clock runs without an event pausing it.
 */
const base = await loadBaseContent()
const content = { ...base, rules: e2eRules(base.rules, 'e2e'), map }

let mapProps: MapViewProps
function StubMap(props: MapViewProps) {
  mapProps = props
  return <div data-testid="map" />
}

/** Frames the test sends by hand: `advance(s)` delivers one frame of `s` seconds to every listener. */
function manualFrames() {
  const listeners = new Set<(seconds: number) => void>()
  const source: FrameSource = (onFrame) => {
    listeners.add(onFrame)
    return () => listeners.delete(onFrame)
  }
  return { source, advance: (seconds: number) => act(() => listeners.forEach((l) => l(seconds))) }
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

function renderApp(
  options: {
    frames?: FrameSource
    seed?: number
    strict?: boolean
    content?: typeof content
    startGame?: GameState
    onCampaignEnd?: (game: GameState, fallen: boolean) => void
    saves?: GameSavesApi
    onLoad?: (game: GameState) => void
    settings?: Partial<Settings>
  } = {},
) {
  const calls: string[] = []
  const windowApi = {
    toggleFullscreen: () => calls.push('fullscreen'),
    setFullscreen: (on: boolean) => calls.push(`fullscreen ${on}`),
    onFullscreenChange: () => () => {},
    quit: () => calls.push('quit'),
  }
  const app = (
    <App
      windowApi={windowApi}
      content={options.content ?? content}
      MapComponent={StubMap}
      frames={options.frames ?? manualFrames().source}
      seed={options.seed ?? 2}
      startGame={options.startGame}
      onCampaignEnd={options.onCampaignEnd}
      saves={options.saves ?? memorySaves()}
      onLoad={options.onLoad ?? (() => {})}
    />
  )
  const player: PlayerSettings = {
    settings: { ...defaultSettings, ...options.settings },
    keys: { ...defaultKeys, bindings: bindingsWith(options.settings?.keys ?? {}) },
    change: () => {},
    setFullscreen: () => {},
  }
  const provided = <PlayerSettingsProvider value={player}>{app}</PlayerSettingsProvider>
  render(options.strict ? <StrictMode>{provided}</StrictMode> : provided)
  return calls
}

const date = () => screen.getByTestId('date').textContent

const press = (action: ActionId) => act(() => mapProps.onAction(action))
const clickProvince = (id: number | null) => act(() => mapProps.onProvinceClick(id))
// Any side panel: the empty frame, the wiki or the Government panel.
const sidePanelTitle = () => document.querySelector('.side-panel h2')?.textContent

test('E opens Economy, E again closes it, G replaces it', () => {
  renderApp()
  press('panel.economy')
  expect(sidePanelTitle()).toBe('Economy')
  press('panel.economy')
  expect(screen.queryByTestId('economy-panel')).toBeNull()
  press('panel.economy')
  press('panel.government')
  expect(sidePanelTitle()).toBe('Government')
})

test('the Economy button opens the Economy panel', () => {
  renderApp()
  fireEvent.click(screen.getByTitle('Economy (E)'))
  expect(sidePanelTitle()).toBe('Economy')
})

test('clicking a province opens the province panel and outlines it', () => {
  renderApp()
  clickProvince(16)
  expect(screen.getByTestId('province-panel').querySelector('h2')?.textContent).toBe('Lisco')
  expect(mapProps.selectedProvinceId).toBe(16)
  clickProvince(41)
  expect(screen.getByText('Sea zone')).toBeTruthy()
})

test('clicking outside the map closes the province panel', () => {
  renderApp()
  clickProvince(16)
  clickProvince(null)
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(mapProps.selectedProvinceId).toBeNull()
})

test('Esc closes the side panel, then the province panel, then opens the menu', () => {
  renderApp()
  clickProvince(16)
  press('panel.trade')
  press('menu.escape')
  expect(screen.queryByTestId('trade-panel')).toBeNull()
  expect(screen.getByTestId('province-panel')).toBeTruthy()
  press('menu.escape')
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  press('menu.escape')
  expect(screen.getByRole('dialog', { name: 'Game menu' })).toBeTruthy()
})

test('the menu blocks the map and every other action', () => {
  renderApp()
  expect(mapProps.inputBlocked).toBe(false)
  press('menu.escape')
  expect(mapProps.inputBlocked).toBe(true)
  press('panel.economy')
  fireEvent.click(screen.getByTitle('Economy (E)'))
  clickProvince(16)
  expect(screen.queryByTestId('economy-panel')).toBeNull()
  expect(screen.queryByTestId('province-panel')).toBeNull()
  press('menu.escape')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(mapProps.inputBlocked).toBe(false)
})

test('Resume closes the menu; Exit Game quits', () => {
  const calls = renderApp()
  press('menu.escape')
  fireEvent.click(screen.getByTitle('Resume (Esc)'))
  expect(screen.queryByRole('dialog')).toBeNull()
  press('menu.escape')
  fireEvent.click(screen.getByTitle('Exit Game'))
  expect(calls).toEqual(['quit'])
})

test('F11 toggles fullscreen, but not while the menu is open', () => {
  const calls = renderApp()
  press('window.fullscreen')
  press('menu.escape')
  press('window.fullscreen')
  expect(calls).toEqual(['fullscreen'])
})

test('F2 switches the map to terrain and presses the Terrain button', () => {
  renderApp()
  expect(mapProps.mapMode).toBe('political')
  press('mapMode.terrain')
  expect(mapProps.mapMode).toBe('terrain')
  expect(screen.getByTitle('Terrain (F2)').getAttribute('aria-pressed')).toBe('true')
})

test('Space and the speed keys change the speed display', () => {
  renderApp()
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x1')
  press('speed.pause')
  press('speed.set5')
  press('speed.up')
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
})

test('the map is passed the map data', () => {
  renderApp()
  expect(mapProps.map).toBe(map)
})

test('with both panels open, each close button closes its own panel', () => {
  renderApp()
  clickProvince(16)
  press('panel.economy')
  fireEvent.click(within(screen.getByTestId('province-panel')).getByTitle('Close (Esc)'))
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(mapProps.selectedProvinceId).toBeNull()
  expect(sidePanelTitle()).toBe('Economy')
  clickProvince(16)
  fireEvent.click(within(screen.getByTestId('economy-panel')).getByTitle('Close (Esc)'))
  expect(screen.queryByTestId('economy-panel')).toBeNull()
  expect(screen.getByTestId('province-panel')).toBeTruthy()
})

test('H opens the wiki with the cursor in the search box, and pauses', () => {
  renderApp()
  press('speed.pause')
  press('panel.wiki')
  expect(screen.getByTestId('wiki-panel')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('searchbox'))
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x1')
})

test('opening Economy replaces the wiki, and the wiki reopens on its last article', () => {
  renderApp()
  press('panel.wiki')
  fireEvent.click(within(screen.getByTestId('wiki-panel')).getByRole('button', { name: 'Hotkeys' }))
  expect(screen.getByRole('heading', { level: 2, name: 'Hotkeys' })).toBeTruthy()
  press('panel.economy')
  expect(screen.queryByTestId('wiki-panel')).toBeNull()
  expect(sidePanelTitle()).toBe('Economy')
  press('panel.wiki')
  expect(screen.getByRole('heading', { level: 2, name: 'Hotkeys' })).toBeTruthy()
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('')
})

test('Esc and the close button close the wiki', () => {
  renderApp()
  press('panel.wiki')
  press('menu.escape')
  expect(screen.queryByTestId('wiki-panel')).toBeNull()
  press('panel.wiki')
  fireEvent.click(within(screen.getByTestId('wiki-panel')).getByTitle('Close (Esc)'))
  expect(screen.queryByTestId('wiki-panel')).toBeNull()
})

test('Back in the wiki returns along followed links', () => {
  renderApp()
  press('panel.wiki')
  const panel = () => within(screen.getByTestId('wiki-panel'))
  fireEvent.click(panel().getByRole('button', { name: 'Map modes' }))
  fireEvent.click(panel().getByTitle('Back'))
  expect(screen.getByRole('heading', { level: 2, name: 'Using the wiki' })).toBeTruthy()
})

test('the top bar shows the start date, and time runs when unpaused', () => {
  const f = manualFrames()
  renderApp({ frames: f.source })
  expect(date()).toBe('1 January 149')
  f.advance(2) // paused: nothing
  expect(date()).toBe('1 January 149')
  press('speed.pause')
  press('speed.set5')
  f.advance(0.2)
  f.advance(0.2) // 2 × 0.2 s × 10 days per second = 4 days
  expect(date()).toBe('5 January 149')
})

test('time holds behind the game menu and resumes at the same speed', () => {
  const f = manualFrames()
  renderApp({ frames: f.source })
  press('speed.pause')
  press('speed.set5')
  press('menu.escape')
  f.advance(0.2)
  expect(date()).toBe('1 January 149')
  press('menu.escape')
  f.advance(0.2)
  expect(date()).toBe('3 January 149')
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
})

test('time holds while the page is hidden, whatever frames arrive', () => {
  const f = manualFrames()
  renderApp({ frames: f.source })
  press('speed.pause')
  press('speed.set5')
  setVisibility('hidden')
  f.advance(0.2)
  expect(date()).toBe('1 January 149')
  setVisibility('visible')
  f.advance(0.2)
  expect(date()).toBe('3 January 149')
})

test('under StrictMode the clock still runs once, not twice', () => {
  const f = manualFrames()
  renderApp({ frames: f.source, strict: true })
  press('speed.pause') // x1: two seconds per day
  for (let i = 0; i < 8; i++) f.advance(0.25)
  expect(date()).toBe('2 January 149')
})

test('the map is told what the open panels cover', () => {
  const real = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const side = this.getAttribute('data-map-cover')
    const [left, right] = side === 'left' ? [0, 281] : side === 'right' ? [840, 1600] : [0, 1600]
    return { left, right } as DOMRect
  }
  try {
    renderApp()
    expect(mapProps.cover).toEqual({ left: 0, right: 0 })
    clickProvince(16)
    expect(mapProps.cover).toEqual({ left: 281, right: 0 })
    press('panel.economy')
    expect(mapProps.cover).toEqual({ left: 281, right: 760 })
    press('menu.escape') // closes the side panel first
    clickProvince(null)
    expect(mapProps.cover).toEqual({ left: 0, right: 0 })
  } finally {
    Element.prototype.getBoundingClientRect = real
  }
})

test("the top bar shows the default country's real gold, and it changes after a month", () => {
  const f = manualFrames()
  renderApp({ frames: f.source })
  const gold = () => screen.getByTestId('stat-gold').textContent
  const start = gold()
  expect(start).toMatch(/^Gold 100 /)
  press('speed.pause')
  press('speed.set5')
  // One day a frame at x5; an event that fires on the way is answered, or the clock would hold for it.
  while (date() !== '1 February 149') {
    answerAll()
    f.advance(0.1)
  }
  expect(gold()).not.toBe(start)
  expect(gold()).toMatch(/^Gold [\d,]+ \+\d/)
})

test('a top-bar tooltip link opens the wiki at its article', () => {
  vi.useFakeTimers()
  renderApp()
  fireEvent.pointerEnter(screen.getByTestId('stat-gold'))
  act(() => vi.advanceTimersByTime(300))
  fireEvent.click(
    within(screen.getByTestId('tooltip')).getByRole('button', { name: 'See Gold and tax' }),
  )
  expect(screen.queryByTestId('tooltip')).toBeNull()
  expect(
    within(screen.getByTestId('wiki-panel')).getByRole('heading', { name: 'Gold and tax' }),
  ).toBeTruthy()
})

test('an open tooltip goes behind the game menu and out of reach', () => {
  vi.useFakeTimers()
  renderApp()
  fireEvent.pointerEnter(screen.getByTestId('stat-gold'))
  act(() => vi.advanceTimersByTime(300))
  press('menu.escape')
  expect(screen.getByRole('dialog', { name: 'Game menu' })).toBeTruthy()
  // Inside the inert screen, its link can't be focused or clicked.
  expect(screen.getByTestId('tooltip').closest('[inert]')).not.toBeNull()
})

test('building in the capital while paused takes the gold at once', () => {
  // Province 16 stands in for the default country's real capital, so it has an economy.
  const capital = content.rules.provinces.find(
    (p) => p.key === content.rules.start.capitals[content.defaultCountry],
  )!
  const [land, sea] = map.provinces
  renderApp({
    content: { ...content, map: { ...map, provinces: [{ ...land!, key: capital.key }, sea!] } },
  })
  clickProvince(content.map.capitalProvinceId)
  act(() => {
    fireEvent.click(screen.getByTestId('province-tab-buildings'))
  })
  expect(screen.getByTestId('stat-gold').textContent).toMatch(/^Gold 100 /)
  act(() => {
    fireEvent.click(screen.getByTestId('build-button-farm'))
  })
  expect(screen.getByTestId('stat-gold').textContent).toMatch(/^Gold 50 /)
  expect(screen.getByTestId('construction').textContent).toContain('Farm')
  expect(date()).toBe('1 January 149')
})

test('G opens the Government panel, and Very high tax applies while paused', () => {
  renderApp()
  press('panel.government')
  expect(screen.getByTestId('government-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  expect(screen.getByTestId('tax-moderate').getAttribute('aria-pressed')).toBe('true')
  act(() => {
    fireEvent.click(screen.getByTestId('tax-very_high'))
  })
  expect(screen.getByTestId('tax-very_high').getAttribute('aria-pressed')).toBe('true')
  // Seirone's queen is Wise and Benevolent: +5.
  expect(screen.getByTestId('stat-stability').textContent).toBe('Stability 55')
  expect(date()).toBe('1 January 149')
  press('panel.government')
  expect(screen.queryByTestId('government-panel')).toBeNull()
})

/** The base content with an event for every country every day, so one is waiting after the first. */
const eventful = {
  ...content,
  rules: { ...content.rules, events: { ...content.rules.events, oneInDays: 1 } },
}

/** Answers every waiting pop-up with its first option the player can take. */
function answerAll() {
  for (let popup = screen.queryByTestId('event-popup'); popup;) {
    const option = [...popup.querySelectorAll<HTMLElement>('[data-testid^="event-option-"]')].find(
      (b) => b.getAttribute('aria-disabled') !== 'true',
    )!
    act(() => {
      fireEvent.click(option)
    })
    popup = screen.queryByTestId('event-popup')
  }
}

test('a waiting event holds the clock until it is answered', () => {
  const f = manualFrames()
  renderApp({ frames: f.source, content: eventful })
  press('speed.pause')
  press('speed.set5')
  f.advance(0.25) // two and a half days, but the first day's event stops the rest
  expect(date()).toBe('2 January 149')
  expect(screen.getByTestId('event-popup')).toBeTruthy()
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x5')
  f.advance(0.25)
  expect(date()).toBe('2 January 149')
  answerAll()
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
  f.advance(0.25)
  expect(date()).toBe('3 January 149')
})

test('Space does nothing while an event waits', () => {
  const f = manualFrames()
  renderApp({ frames: f.source, content: eventful })
  press('speed.pause')
  press('speed.set5')
  f.advance(0.25)
  expect(screen.getByTestId('event-popup')).toBeTruthy()
  press('speed.pause') // ignored: the game was running, and runs again once answered
  answerAll()
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
  f.advance(0.25)
  expect(date()).toBe('3 January 149')
})

test('B opens the Faction panel', () => {
  renderApp()
  press('panel.faction')
  expect(screen.getByTestId('faction-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  press('panel.faction')
  expect(screen.queryByTestId('faction-panel')).toBeNull()
})

/**
 * The base content with 1,000 gold at the start: since Phase 17c's populations, Seirone's 3 months of tax (the
 * festival's and a monastery's price) are just over the starting 100.
 */
const withGold = {
  ...content,
  rules: {
    ...content.rules,
    economy: {
      ...content.rules.economy,
      start: { ...content.rules.economy.start, gold: 1_000_000_000 },
    },
  },
}

test('C opens the Decisions panel, and taking the festival puts it on cooldown', () => {
  renderApp({ content: withGold })
  press('panel.decisions')
  expect(screen.getByTestId('decisions-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  const take = screen.getByTestId('take-royal_festival')
  expect(take.getAttribute('aria-disabled')).toBeNull()
  act(() => {
    fireEvent.click(take)
  })
  expect(screen.getByTestId('take-royal_festival').getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByTestId('decision-royal_festival').textContent).toContain(
    'Cooldown: 60 months left',
  )
})

test('with gold below zero, a waiting event can still be answered with its free option', () => {
  const f = manualFrames()
  const broke = {
    ...eventful,
    rules: {
      ...eventful.rules,
      economy: {
        ...eventful.rules.economy,
        start: { ...eventful.rules.economy.start, gold: -5_000_000 },
      },
    },
  }
  renderApp({ frames: f.source, content: broke })
  press('speed.pause')
  press('speed.set5')
  f.advance(0.25)
  const popup = screen.getByTestId('event-popup')
  const enabled = [...popup.querySelectorAll('[data-testid^="event-option-"]')].filter(
    (b) => b.getAttribute('aria-disabled') !== 'true',
  )
  expect(enabled.length).toBeGreaterThan(0)
})

// Seirone's family: Queen Aldona II (seirone-0), Prince Tadas (seirone-1), and Vilius (seirone-2), Rasa
// (seirone-3) and Mindas (seirone-4).

test('a child sent to a monastery leaves the family section', () => {
  renderApp({ content: withGold })
  press('panel.government')
  expect(screen.getByTestId('family-child-seirone-4').textContent).toContain('Prince Mindas')
  act(() => {
    fireEvent.click(screen.getByTestId('plot-monastery-seirone-4'))
  })
  expect(screen.queryByTestId('family-child-seirone-4')).toBeNull()
  expect(screen.getByTestId('family-section').textContent).not.toContain('Mindas')
})

test('a waiting notice holds the clock until it is dismissed', () => {
  const f = manualFrames()
  // Gold enough for an abdication's 6 months of tax.
  const rich = {
    ...content,
    rules: {
      ...content.rules,
      economy: {
        ...content.rules.economy,
        start: { ...content.rules.economy.start, gold: 100_000_000_000 },
      },
    },
  }
  renderApp({ frames: f.source, content: rich })
  press('speed.pause')
  press('speed.set5')
  press('panel.government')
  // The abdication, between days: the coronation pops up and holds the running clock.
  act(() => {
    fireEvent.click(screen.getByTestId('plot-abdication-seirone-0'))
  })
  expect(screen.getByTestId('family-ruler').textContent).toContain('King Vilius')
  expect(screen.getByTestId('event-popup').textContent).toContain('Long live King Vilius!')
  f.advance(0.25)
  expect(date()).toBe('1 January 149')
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x5')
  act(() => {
    fireEvent.click(screen.getByTestId('event-option-ok'))
  })
  expect(screen.queryByTestId('event-popup')).toBeNull()
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
  f.advance(0.25)
  expect(date()).not.toBe('1 January 149')
})

test('F opens the Diplomacy panel; improving Leon moves its arrow', () => {
  renderApp()
  press('panel.diplomacy')
  expect(screen.getByTestId('diplomacy-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  expect(screen.getByTestId('stat-diplomacy').textContent).toBe('Diplomacy 50/100')
  act(() => {
    fireEvent.click(screen.getByTestId('diplomacy-row-leon'))
  })
  expect(screen.getByTestId('diplomacy-relation').textContent).toBe('Relationship 70 (baseline 70)')
  expect(screen.getByTestId('diplomacy-row-leon').textContent).not.toContain('▲')
  act(() => {
    fireEvent.click(screen.getByTestId('diplomacy-improve'))
  })
  expect(screen.getByTestId('diplomacy-row-leon').textContent).toContain('▲')
  expect(screen.getByTestId('diplomacy-stop')).toBeTruthy()
})

test('the province panel names its owner by its style: the Kush Empire, not the map name', () => {
  const leonMap: GameMap = {
    ...map,
    countries: [
      { id: 'leon', name: 'Leon', color: '#e0b830', playable: true, stars: 1, capital: null },
    ],
    provinces: map.provinces.map((p) => (p.id === 16 ? { ...p, key: 'leon', owner: 'leon' } : p)),
  }
  const g = newGame(content.rules, 2, 'seirone')
  const styled = {
    ...g,
    countries: {
      ...g.countries,
      leon: { ...g.countries.leon!, style: { name: 'kush_empire', titles: 'kushEmpire' } },
    },
  }
  renderApp({ content: { ...content, map: leonMap }, startGame: styled })
  clickProvince(16)
  expect(screen.getByTestId('province-panel').textContent).toContain('Owner: Kush Empire')
})

test('after Seirone leaves the federation, the top bar shows no meter, not the placeholder', () => {
  const g = newGame(content.rules, 2, 'seirone')
  // Leave the federation removes Federation Dominance: Seirone's faction has meters, but it holds none.
  const left = {
    ...g,
    factions: { ...g.factions, seirone: { ...g.factions.seirone!, meters: {} } },
  }
  renderApp({ startGame: left })
  expect(screen.queryByTestId('stat-faction')).toBeNull()
  expect(screen.queryByText(/Faction meter: placeholder/)).toBeNull()
})

test('the game plays the country it was given', () => {
  renderApp({ startGame: newGame(content.rules, 2, 'leon') })
  // Leon's meter is the bond with its colonies; Seirone's would be Federation Dominance.
  expect(screen.getByTestId('stat-faction').textContent).toMatch(/^Bond/)
})

test("the province panel's Diplomacy link opens the panel on the owner", () => {
  const leonMap: GameMap = {
    ...map,
    countries: [
      { id: 'leon', name: 'Leon', color: '#e0b830', playable: true, stars: 1, capital: null },
    ],
    // Province 16 stands in for Leon's capital: the game state says who owns it.
    provinces: map.provinces.map((p) => (p.id === 16 ? { ...p, key: 'leon', owner: 'leon' } : p)),
  }
  renderApp({ content: { ...content, map: leonMap } })
  clickProvince(16)
  expect(screen.getByTestId('province-panel').textContent).toContain('Relationship 70')
  act(() => {
    fireEvent.click(screen.getByTestId('province-diplomacy'))
  })
  expect(within(screen.getByTestId('diplomacy-detail')).getByText('Leon')).toBeTruthy()
})

test('T opens the Trade panel; opening a route lists it and takes its cost', () => {
  // Province 16 stands in for Seirone's capital here, Leon's a province beside it: the map draws capital
  // to capital, from the game's capitals.
  const tradeMap: GameMap = {
    ...map,
    countries: [
      { id: 'seirone', name: 'Seirone', color: '#c0504d', playable: true, stars: 1, capital: 16 },
      { id: 'leon', name: 'Leon', color: '#e0b830', playable: true, stars: 1, capital: 17 },
    ],
    provinces: [
      { ...map.provinces[0]!, key: 'seirone' },
      ...map.provinces.slice(1),
      {
        ...map.provinces[0]!,
        id: 17,
        key: 'leon',
        name: 'Leon',
        owner: 'leon',
        center: [1.5, 1.5],
      },
    ],
  }
  renderApp({ content: { ...content, map: tradeMap } })
  press('panel.trade')
  expect(screen.getByTestId('trade-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  const gold = () => screen.getByTestId('stat-gold').textContent
  const before = gold()
  act(() => {
    fireEvent.change(screen.getByTestId('trade-partner'), { target: { value: 'leon' } })
  })
  act(() => {
    fireEvent.change(screen.getByTestId('trade-good'), { target: { value: 'luxuries' } })
  })
  expect((screen.getByTestId('trade-good') as HTMLSelectElement).value).toBe('luxuries')
  act(() => {
    fireEvent.click(screen.getByTestId('trade-open'))
  })
  expect(screen.getByTestId('trade-route-route-1').textContent).toContain('Buy luxuries')
  expect(screen.getByTestId('trade-merchants').textContent).toBe('Merchants 1 of 1 working')
  expect(gold()).not.toBe(before)
  // The map hears of the route, from Seirone's capital to Leon's.
  expect(mapProps.trade.lines).toEqual([
    {
      points: [
        { x: 0.5, y: 0.5 },
        { x: 1.5, y: 1.5 },
      ],
      active: true,
    },
  ])
  expect(mapProps.trade.domestic).toEqual(new Set())
})

/** Seirone's capital (its Army 1 stands there) as 16, Koskenmaa beside it as 17, the island Yarunai as 18. */
const armyMap: GameMap = {
  ...map,
  countries: [
    { id: 'seirone', name: 'Seirone', color: '#c0504d', playable: true, stars: 1, capital: 16 },
  ],
  provinces: [
    { ...map.provinces[0]!, key: 'seirone', name: 'Seirone', owner: 'seirone', neighbors: [17] },
    map.provinces[1]!,
    {
      ...map.provinces[0]!,
      id: 17,
      key: 'koskenmaa',
      name: 'Koskenmaa',
      owner: 'seirone',
      neighbors: [16],
      center: [0.5, 1.5],
    },
    {
      ...map.provinces[0]!,
      id: 18,
      key: 'yarunai',
      name: 'Yarunai',
      owner: null,
      neighbors: [],
      center: [1.5, 1.5],
    },
  ],
}
const armyContent = { ...content, map: armyMap }
const click = (testId: string) =>
  act(() => {
    fireEvent.click(screen.getByTestId(testId))
  })

test('the chosen province tab survives selecting another province', () => {
  renderApp({ content: armyContent })
  clickProvince(16)
  expect(screen.getByTestId('province-tab-overview').getAttribute('aria-pressed')).toBe('true')
  act(() => {
    fireEvent.click(screen.getByTestId('province-tab-army'))
  })
  // Army 1 stands in Seirone.
  expect(screen.getByTestId('province-army-army-1').textContent).toContain('Army 1 of Seirone')
  clickProvince(17)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Koskenmaa')
  expect(screen.getByTestId('province-tab-army').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('No armies here')).toBeTruthy()
  clickProvince(16)
  act(() => {
    fireEvent.click(screen.getByTestId('province-army-army-1'))
  })
  expect(screen.getByTestId('army-panel')).toBeTruthy()
})

test('clicking a counter opens the army on the left; a right click orders the move', () => {
  renderApp({ content: armyContent })
  const counter = () => mapProps.counters.find((c) => c.id === 'army-1')!
  expect(counter()).toMatchObject({ at: { x: 0.5, y: 0.5 }, country: 'seirone', selected: false })
  // Armies in provinces this map doesn't have get no counter.
  expect(mapProps.counters.every((c) => c.at !== undefined)).toBe(true)
  // A right click with no army selected does nothing.
  act(() => mapProps.onRightClick(17, false))
  expect(screen.queryByTestId('army-panel')).toBeNull()

  clickProvince(16)
  act(() => mapProps.onArmyClick('army-1'))
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(screen.getByTestId('army-panel').textContent).toContain('Army 1 of Seirone')
  expect(counter().selected).toBe(true)
  expect(mapProps.path).toBeNull()

  act(() => mapProps.onRightClick(17, false))
  expect(screen.getByTestId('army-panel').textContent).toMatch(/marching to Koskenmaa, \d+ days/)
  expect(mapProps.path).toEqual({
    points: [
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 1.5 },
    ],
    daysText: expect.stringMatching(/^\d+ days$/),
  })
  // Stop clears the path.
  click('army-stop')
  expect(mapProps.path).toBeNull()
})

test('hovering a counter shows its tooltip under it; leaving it hides the tooltip', () => {
  renderApp({ content: armyContent })
  expect(screen.queryByTestId('counter-tooltip')).toBeNull()
  act(() => mapProps.onCounterHover('army-1', { x: 120, y: 240 }))
  const tooltip = screen.getByTestId('counter-tooltip')
  expect(tooltip.textContent).toContain('Army 1 of Seirone')
  expect(tooltip.textContent).toContain('Soldiers ')
  expect(tooltip.textContent).toContain('No commander')
  expect([tooltip.style.left, tooltip.style.top]).toEqual(['120px', '240px'])
  act(() => mapProps.onCounterHover(null, null))
  expect(screen.queryByTestId('counter-tooltip')).toBeNull()
  // A hovered army that is gone shows nothing.
  act(() => mapProps.onCounterHover('army-gone', { x: 1, y: 1 }))
  expect(screen.queryByTestId('counter-tooltip')).toBeNull()
})

test('the left panel closes when its army is gone', () => {
  renderApp({ content: armyContent })
  act(() => mapProps.onArmyClick('army-1'))
  click('army-disband')
  expect(screen.queryByTestId('army-panel')).toBeNull()
  expect(mapProps.counters.some((c) => c.id === 'army-1')).toBe(false)
  // Nothing is left selected: Esc opens the menu.
  press('menu.escape')
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('clicking a battle marker shows the battle; it closes when the battle ends', () => {
  // Seirone's Army 1 attacks a regiment of rebels in its capital; the battle hasn't fought a day yet.
  let start = newGame(armyContent.rules, 1, armyContent.defaultCountry)
  start = addArmy(start, armyContent.rules, 'army-90', REBELS, 'seirone', ['rebels'])
  start = addBattle(start, ['army-1'], ['army-90'])
  const f = manualFrames()
  renderApp({ content: armyContent, frames: f.source, startGame: start })
  const marker = () => mapProps.counters.find((c) => c.id === 'battle-1')
  expect(marker()).toMatchObject({
    kind: 'battle',
    id: 'battle-1',
    at: { x: 0.5, y: 0.5 },
    selected: false,
  })
  // The marker sits between the attackers and the defenders.
  const here = mapProps.counters.filter((c) => c.at.x === 0.5 && c.at.y === 0.5).map((c) => c.id)
  expect(here.indexOf('army-1')).toBe(here.indexOf('battle-1') - 1)
  expect(here.indexOf('army-90')).toBe(here.indexOf('battle-1') + 1)

  act(() => mapProps.onCounterHover('battle-1', { x: 10, y: 20 }))
  expect(screen.getByTestId('counter-tooltip').textContent).toContain('Battle of Seirone')
  act(() => mapProps.onCounterHover(null, null))

  act(() => mapProps.onArmyClick('army-1'))
  click('army-where')
  expect(screen.queryByTestId('army-panel')).toBeNull()
  expect(screen.getByTestId('battle-panel').textContent).toContain('Battle of Seirone')
  expect(marker()!.selected).toBe(true)
  // An army link in the battle panel opens the army; the marker opens the battle again.
  act(() => {
    fireEvent.click(within(screen.getByTestId('battle-defender')).getByText('Rebels in Seirone'))
  })
  expect(screen.getByTestId('army-panel').textContent).toContain('Rebels in Seirone')
  act(() => mapProps.onBattleClick('battle-1'))
  expect(screen.getByTestId('battle-panel')).toBeTruthy()

  // A lone regiment of rebels soon breaks: the battle ends and its panel closes.
  press('speed.pause')
  press('speed.set5')
  f.advance(0.5) // 5 days
  expect(marker()).toBeUndefined()
  expect(screen.queryByTestId('battle-panel')).toBeNull()
  press('menu.escape')
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('a refused right-click shows why above the bottom bar', () => {
  vi.useFakeTimers()
  renderApp({ content: armyContent })
  act(() => mapProps.onArmyClick('army-1'))
  // No land path reaches the island, so the right-click orders a landing, which says why it can't sail.
  act(() => mapProps.onRightClick(18, false))
  expect(screen.getByTestId('map-notice').textContent).toBe(
    "Start from your own or an ally's shore",
  )
  expect(mapProps.path).toBeNull()
  act(() => {
    vi.advanceTimersByTime(3000)
  })
  expect(screen.queryByTestId('map-notice')).toBeNull()
})

test('M opens the Military panel; hiring a commander lists them', () => {
  renderApp({ content: armyContent })
  press('panel.military')
  expect(screen.getByTestId('military-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  expect(screen.getByTestId('military-army-army-1').textContent).toContain('Army 1')
  const hire = document.querySelector<HTMLElement>('[data-testid^="military-hire-"]')!
  const id = hire.dataset.testid!.slice('military-hire-'.length)
  act(() => {
    fireEvent.click(hire)
  })
  expect(screen.queryByTestId(`military-hire-${id}`)).toBeNull()
  act(() => {
    fireEvent.change(screen.getByTestId(`military-assign-${id}`), { target: { value: 'army-1' } })
  })
  expect(screen.getByTestId('military-panel').textContent).toContain('Army 1')
  // Clicking an army selects it on the left.
  click('military-army-army-1')
  expect(screen.getByTestId('army-panel').textContent).toMatch(/Offense \d+ · Defense \d+/)
})

test('Recruit in the province panel starts training and shows in the Military panel', () => {
  renderApp({ content: armyContent })
  clickProvince(16)
  act(() => {
    fireEvent.click(screen.getByTestId('province-tab-army'))
  })
  // Pikemen, a standing unit: Militia, a base unit, waits for a war.
  const pikemen = screen.getByTestId('recruit-pikemen')
  expect(pikemen.textContent).toContain('Pikemen')
  const gold = () => screen.getByTestId('stat-gold').textContent
  const before = gold()
  act(() => {
    fireEvent.click(pikemen)
  })
  expect(gold()).not.toBe(before)
  press('panel.military')
  expect(screen.getByTestId('military-panel').textContent).toMatch(/Pikemen ×1, \d+ days/)
})

/** The player ready for war with Aidmir: relationship 20, 100 diplomatic power, no armies. */
function readyForWar(): GameState {
  const player = content.defaultCountry
  const g = newGame(content.rules, 1, player)
  return onlyArmies(withPower(withRelation(g, player, 'aidmir', 20), player, 100), [])
}

test('declaring war from the Diplomacy panel shows the war in the Military panel', () => {
  renderApp({ startGame: readyForWar() })
  press('panel.diplomacy')
  act(() => {
    fireEvent.click(screen.getByTestId('diplomacy-row-aidmir'))
  })
  act(() => {
    fireEvent.click(screen.getByTestId('diplomacy-declare-war'))
  })
  press('panel.military')
  expect(screen.getByTestId('military-war').textContent).toContain(
    content.text.t('country.aidmir.name'),
  )
})

/** The map's land province stands for Aidmir's Hengara, held by the player. */
const warMap: GameMap = {
  ...map,
  countries: [
    ...map.countries,
    { id: 'seirone', name: 'Seirone', color: '#3b6fc4', playable: true, stars: 1, capital: null },
  ],
  provinces: [{ ...map.provinces[0]!, key: 'hengara', owner: 'aidmir' }, map.provinces[1]!],
}

/** At war with Aidmir, holding Hengara, with 60 war points from battles. */
function holdingHengara(): GameState {
  const player = content.defaultCountry
  let g = declareWar(readyForWar(), content.rules, player, 'aidmir')
  g = withProvince(g, 'hengara', { occupier: player })
  return { ...g, war: { ...g.war, wars: [{ ...g.war.wars[0]!, battles: fixed(60) }] } }
}

test('a peace taking a province recolors it on the map', () => {
  const player = content.defaultCountry
  const g = holdingHengara()
  renderApp({ content: { ...content, map: warMap }, startGame: g })
  expect(mapProps.owners.get(16)).toBe('aidmir')
  expect(mapProps.occupied.get(16)).toBe(player)
  press('panel.military')
  act(() => {
    fireEvent.click(screen.getByTestId('military-make-peace'))
  })
  // The map stays live: a click on it ticks a province.
  expect(mapProps.inputBlocked).toBe(false)
  act(() => {
    fireEvent.click(screen.getByTestId('peace-province-hengara'))
  })
  act(() => {
    fireEvent.click(screen.getByTestId('peace-offer'))
  })
  expect(screen.queryByTestId('peace-dialog')).toBeNull()
  expect(mapProps.owners.get(16)).toBe(player)
  expect(mapProps.occupied.size).toBe(0)
})

test('while the peace dialog is open, the map shows the takeable provinces and a click ticks one', () => {
  renderApp({ content: { ...content, map: warMap }, startGame: holdingHengara() })
  expect(mapProps.peace).toBeNull()
  press('panel.military')
  act(() => {
    fireEvent.click(screen.getByTestId('military-make-peace'))
  })
  expect([...mapProps.peace!.outlined]).toEqual([16])
  expect(mapProps.peace!.filled.size).toBe(0)
  // In the player's color.
  expect(mapProps.peace!.color).toBe(0x3b6fc4)
  clickProvince(16)
  expect(screen.getByTestId('peace-province-hengara').getAttribute('aria-pressed')).toBe('true')
  expect([...mapProps.peace!.filled]).toEqual([16])
  expect(screen.queryByTestId('province-panel')).toBeNull()
  // A second click unticks it.
  clickProvince(16)
  expect(mapProps.peace!.filled.size).toBe(0)
  // Hovering the row lights the province on the map.
  expect(mapProps.highlightProvinceId).toBeNull()
  act(() => {
    fireEvent.pointerEnter(screen.getByTestId('peace-province-hengara'))
  })
  expect(mapProps.highlightProvinceId).toBe(16)
  act(() => {
    fireEvent.pointerLeave(screen.getByTestId('peace-province-hengara'))
  })
  expect(mapProps.highlightProvinceId).toBeNull()
  press('menu.escape')
  expect(mapProps.peace).toBeNull()
})

test('while the peace dialog is open, other map clicks and counters do nothing', () => {
  const player = content.defaultCountry
  // The army stands at home, which can't be taken.
  const home = Object.entries(holdingHengara().provinces).find(([, p]) => p.owner === player)![0]
  const g = addArmy(holdingHengara(), content.rules, 'army-1', player, home, ['militia'])
  renderApp({ content: { ...content, map: warMap }, startGame: g })
  press('panel.military')
  act(() => {
    fireEvent.click(screen.getByTestId('military-make-peace'))
  })
  clickProvince(41)
  clickProvince(null)
  act(() => mapProps.onArmyClick('army-1'))
  act(() => mapProps.onRightClick(16, false))
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(screen.queryByTestId('army-panel')).toBeNull()
  expect(screen.getByTestId('peace-dialog')).toBeTruthy()
  press('menu.escape')
  expect(screen.queryByTestId('peace-dialog')).toBeNull()
})

test('while the peace dialog is open, a counter on a takeable province ticks it, and Space keeps time stopped', () => {
  const player = content.defaultCountry
  const armed = addArmy(holdingHengara(), content.rules, 'army-1', player, 'hengara', ['militia'])
  // No notice waiting, so only the dialog could hold the clock.
  const here = armed.countries[player]!
  const g = { ...armed, countries: { ...armed.countries, [player]: { ...here, pending: [] } } }
  const f = manualFrames()
  renderApp({ content: { ...content, map: warMap }, startGame: g, frames: f.source })
  press('panel.military')
  act(() => {
    fireEvent.click(screen.getByTestId('military-make-peace'))
  })
  act(() => mapProps.onArmyClick('army-1'))
  expect(screen.getByTestId('peace-province-hengara').getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByTestId('army-panel')).toBeNull()
  const before = date()
  press('speed.pause')
  for (let i = 0; i < 12; i++) f.advance(0.25) // three days at x1, were the clock running
  expect(date()).toBe(before)
})

test("while the peace dialog is open, the province panel's close button still closes it", () => {
  renderApp({ content: { ...content, map: warMap }, startGame: holdingHengara() })
  clickProvince(16)
  press('panel.military')
  act(() => {
    fireEvent.click(screen.getByTestId('military-make-peace'))
  })
  act(() => {
    fireEvent.click(within(screen.getByTestId('province-panel')).getByText('×'))
  })
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(screen.getByTestId('peace-dialog')).toBeTruthy()
})

test("a capitulated enemy's peace dialog ticks provinces from its rows and the map", () => {
  const g = holdingHengara()
  const owed = {
    ...g,
    war: { ...g.war, wars: [{ ...g.war.wars[0]!, capitulated: 'defenders' as const }] },
  }
  renderApp({ content: { ...content, map: warMap }, startGame: owed })
  const row = () => screen.getByTestId('peace-province-hengara')
  act(() => {
    fireEvent.click(row())
  })
  expect(row().getAttribute('aria-pressed')).toBe('true')
  clickProvince(16)
  expect(row().getAttribute('aria-pressed')).toBe('false')
  expect([...mapProps.peace!.outlined]).toEqual([16])
})

test('an enemy that capitulated holds the peace dialog open, and the clock, until terms are sent', () => {
  const f = manualFrames()
  const player = content.defaultCountry
  let g = declareWar(readyForWar(), content.rules, player, 'aidmir')
  g = { ...g, war: { ...g.war, wars: [{ ...g.war.wars[0]!, capitulated: 'defenders' }] } }
  renderApp({ frames: f.source, startGame: g })
  // Open at once, with no way to close it.
  expect(screen.getByTestId('peace-dialog')).toBeTruthy()
  expect(screen.queryByTestId('peace-close')).toBeNull()
  press('menu.escape')
  expect(screen.getByTestId('peace-dialog')).toBeTruthy()
  expect(screen.queryByRole('dialog', { name: 'Game menu' })).toBeNull()
  // Space does nothing; time holds.
  press('speed.pause')
  f.advance(0.5)
  expect(date()).toBe('1 January 149')
  // Peace with no terms is accepted, and the dialog goes.
  act(() => {
    fireEvent.click(screen.getByTestId('peace-no-terms'))
  })
  expect(screen.queryByTestId('peace-dialog')).toBeNull()
})

/** Seirone's fleet's station as 41, a sea zone next to it as 42, and Seirone's inland capital as 16. */
const seirone0 = newGame(content.rules, 1, 'seirone')
const station = fleetsOf(seirone0, 'seirone')[0]!.place
const nextZone = content.rules.seas.find((z) => z.key === station)!.neighbors[0]!
const fleetMap: GameMap = {
  ...armyMap,
  provinces: [
    armyMap.provinces[0]!,
    { ...map.provinces[1]!, id: 41, key: station, name: 'Station', center: [1.5, 0.5] },
    { ...map.provinces[1]!, id: 42, key: nextZone, name: 'Next', center: [1.5, 1.5] },
  ],
}
const fleetContent = { ...content, map: fleetMap }

test('clicking a fleet counter opens the fleet; a right click on a sea zone sails it there', () => {
  vi.useFakeTimers()
  renderApp({ content: fleetContent })
  const fleet = fleetsOf(seirone0, 'seirone')[0]!
  const counter = () => mapProps.counters.find((c) => c.id === fleet.id)!
  expect(counter()).toMatchObject({ kind: 'fleet', shipsText: '⚓ 4', at: { x: 1.5, y: 0.5 } })
  act(() => mapProps.onArmyClick('army-1'))
  act(() => mapProps.onFleetClick(fleet.id))
  expect(screen.queryByTestId('army-panel')).toBeNull()
  expect(screen.getByTestId('fleet-panel').textContent).toContain('Fleet 1 of Seirone')
  expect(counter().selected).toBe(true)
  act(() => mapProps.onRightClick(42, false))
  expect(mapProps.path).not.toBeNull()
  // The panel names the zone in the player's language, not by the map's name for it.
  expect(screen.getByTestId('fleet-panel').textContent).toContain(
    `sailing to ${textProvinceName(content.text)(nextZone)}`,
  )
  // A fleet can't dock in an inland province: the reason shows by the map.
  act(() => mapProps.onRightClick(16, false))
  expect(screen.getByTestId('map-notice').textContent).toBe(
    "Only your own and your allies' military ports take your fleets",
  )
})

test('N opens the Navy panel', () => {
  renderApp({ content: fleetContent })
  press('panel.navy')
  expect(screen.getByTestId('navy-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
})

test('in the naval dominance mode, hovering a sea zone shows its tooltip', () => {
  renderApp()
  // Not in other modes.
  act(() => mapProps.onZoneHover(41, { x: 30, y: 60 }))
  expect(screen.queryByTestId('zone-tooltip')).toBeNull()
  act(() => mapProps.onAction('mapMode.navalDominance'))
  expect(mapProps.mapMode).toBe('navalDominance')
  expect(mapProps.dominance.values).toEqual(new Map([[41, 0]]))
  act(() => mapProps.onZoneHover(41, { x: 30, y: 60 }))
  const tooltip = screen.getByTestId('zone-tooltip')
  expect(tooltip.textContent).toBe('Dominance 0')
  expect([tooltip.style.left, tooltip.style.top]).toEqual(['30px', '60px'])
  // Land has no zone tooltip; leaving hides it.
  act(() => mapProps.onZoneHover(16, { x: 1, y: 1 }))
  expect(screen.queryByTestId('zone-tooltip')).toBeNull()
  act(() => mapProps.onZoneHover(41, { x: 30, y: 60 }))
  act(() => mapProps.onZoneHover(null, null))
  expect(screen.queryByTestId('zone-tooltip')).toBeNull()
})

const operationContent = fleetContent
const openFleet = () => act(() => mapProps.onFleetClick(fleetsOf(seirone0, 'seirone')[0]!.id))
const zoneText = (key: string) => textProvinceName(content.text)(key)

test('picking toggles zones and Done sends one patrol command', () => {
  renderApp({ content: operationContent })
  openFleet()
  click('fleet-operation')
  click('fleet-op-patrol')
  const picker = () => screen.getByTestId('zone-picker')
  expect(picker().textContent).toContain('Patrol: pick sea zones')
  expect(screen.getByTestId('zone-picker-done').getAttribute('aria-disabled')).toBe('true')
  clickProvince(41)
  clickProvince(42)
  clickProvince(41)
  // Land does nothing, and picking selects nothing.
  clickProvince(16)
  expect(screen.queryByTestId('province-panel')).toBeNull()
  expect(picker().textContent).toContain(zoneText(nextZone))
  expect(picker().textContent).not.toContain(zoneText(station))
  expect(mapProps.picked).toEqual(new Set([42]))
  click('zone-picker-done')
  expect(screen.queryByTestId('zone-picker')).toBeNull()
  expect(mapProps.picked).toEqual(new Set())
  expect(screen.getByTestId('fleet-panel').textContent).toContain(`Patrol: ${zoneText(nextZone)}`)
})

test('Esc while picking cancels it and does not open the menu', () => {
  renderApp({ content: operationContent })
  openFleet()
  click('fleet-operation')
  click('fleet-op-patrol')
  press('menu.escape')
  expect(screen.queryByTestId('zone-picker')).toBeNull()
  expect(screen.getByTestId('fleet-panel')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('a raid takes one click on a zone', () => {
  renderApp({ content: operationContent, startGame: withWar(seirone0, ['seirone'], ['dagoria']) })
  openFleet()
  click('fleet-operation')
  click('fleet-op-raid')
  expect(screen.getByTestId('zone-picker').textContent).toContain('Raid: pick a sea zone')
  expect(screen.queryByTestId('zone-picker-done')).toBeNull()
  clickProvince(41)
  expect(screen.queryByTestId('zone-picker')).toBeNull()
  expect(screen.getByTestId('fleet-panel').textContent).toContain(`Raid: ${zoneText(station)}`)
})

test('landing support takes one click on a zone', () => {
  renderApp({ content: operationContent })
  openFleet()
  click('fleet-operation')
  click('fleet-op-support')
  expect(screen.getByTestId('zone-picker').textContent).toContain(
    'Landing support: pick a sea zone',
  )
  expect(screen.queryByTestId('zone-picker-done')).toBeNull()
  clickProvince(41)
  expect(screen.queryByTestId('zone-picker')).toBeNull()
  expect(screen.getByTestId('fleet-panel').textContent).toContain(
    `Landing support: ${zoneText(station)}`,
  )
})

/**
 * Seirone's Army 1, three regiments of it, in Torvik (16) on the coast; Kaskimaa (17), another Seirone shore;
 * and the first sea zone (41) of the voyage between them.
 */
const firstZone = landingPath(seirone0, content.rules, 'seirone', 'torvik', 'kaskimaa')![0]!
const landingMap: GameMap = {
  ...armyMap,
  provinces: [
    { ...armyMap.provinces[0]!, key: 'torvik', name: 'Torvik', neighbors: [] },
    { ...armyMap.provinces[2]!, key: 'kaskimaa', name: 'Kaskimaa', neighbors: [] },
    { ...map.provinces[1]!, id: 41, key: firstZone, name: 'Zone', center: [1.5, 0.5] },
  ],
}
function torvikStart(): GameState {
  const army = armiesOf(seirone0, 'seirone')[0]!
  const moved = { ...army, province: 'torvik', regiments: army.regiments.slice(0, 3) }
  return {
    ...seirone0,
    military: { ...seirone0.military, armies: { ...seirone0.military.armies, [army.id]: moved } },
  }
}

test('a right-click with Shift on a shore across the sea lands the selected army', () => {
  renderApp({ content: { ...content, map: landingMap }, startGame: torvikStart() })
  const army = armiesOf(seirone0, 'seirone')[0]!.id
  act(() => mapProps.onArmyClick(army))
  act(() => mapProps.onRightClick(17, true))
  expect(screen.getByTestId('army-panel').textContent).toContain(
    `landing at ${textProvinceName(content.text)('kaskimaa')}`,
  )
  expect(mapProps.counters.find((c) => c.id === army)).toMatchObject({
    atSea: true,
    at: { x: 1.5, y: 0.5 },
  })
  // At sea, a right-click can't order it: the reason shows by the map.
  act(() => mapProps.onRightClick(16, false))
  expect(screen.getByTestId('map-notice').textContent).toBe('At sea')
})

test("while picking, a click on a fleet's counter picks the zone it is in", () => {
  renderApp({ content: operationContent })
  openFleet()
  click('fleet-operation')
  click('fleet-op-patrol')
  // The fleet's own counter stands on its station.
  act(() => mapProps.onFleetClick(fleetsOf(seirone0, 'seirone')[0]!.id))
  expect(mapProps.picked).toEqual(new Set([41]))
  // An army's counter, on land, picks nothing.
  act(() => mapProps.onArmyClick('army-1'))
  expect(screen.queryByTestId('army-panel')).toBeNull()
  expect(mapProps.picked).toEqual(new Set([41]))
})

test('R opens the Research panel, and clicking an open level makes it the active project', () => {
  renderApp()
  press('panel.research')
  expect(screen.getByTestId('research-panel')).toBeTruthy()
  expect(screen.queryByTestId('side-panel')).toBeNull()
  act(() => {
    fireEvent.click(screen.getByTestId('research-cell-crop_rotation_1'))
  })
  expect(screen.getByTestId('research-active').textContent).toContain('Crop Rotation I')
  expect(screen.getByTestId('stat-research').className).not.toContain('warning')
})

test('the year-500 dialog: Keep playing closes it and End campaign moves to the menu', () => {
  const g = newGame(content.rules, 2, 'seirone')
  const ended: boolean[] = []
  renderApp({
    startGame: { ...g, campaign: { fallen: false, yearEnd: 'asking' } },
    onCampaignEnd: (_, fallen) => ended.push(fallen),
  })
  expect(screen.getByRole('dialog', { name: 'The year 500' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }))
  expect(screen.queryByRole('dialog', { name: 'The year 500' })).toBeNull()
  press('menu.escape')
  fireEvent.click(screen.getByRole('button', { name: 'End campaign' }))
  const ask = screen.getByRole('dialog', { name: /^End the campaign\?/ })
  fireEvent.click(within(ask).getByRole('button', { name: 'End campaign' }))
  expect(ended).toEqual([false])
})

test('End campaign in the year-500 dialog ends it at once', () => {
  const g = newGame(content.rules, 2, 'seirone')
  const ended: [GameState, boolean][] = []
  renderApp({
    startGame: { ...g, campaign: { fallen: false, yearEnd: 'asking' } },
    onCampaignEnd: (game, fallen) => ended.push([game, fallen]),
  })
  fireEvent.click(screen.getByRole('button', { name: 'End campaign' }))
  expect(ended).toHaveLength(1)
  expect(ended[0]![1]).toBe(false)
  expect(ended[0]![0].player).toBe('seirone')
})

test('game over ends the campaign the day the last province is lost', () => {
  const f = manualFrames()
  const g = newGame(content.rules, 2, 'seirone')
  const provinces = Object.fromEntries(
    Object.entries(g.provinces).map(([k, p]) => [
      k,
      p.owner === 'seirone' ? { ...p, owner: 'aidmir' } : p,
    ]),
  )
  const ended: [GameState, boolean][] = []
  renderApp({
    frames: f.source,
    startGame: { ...g, provinces },
    onCampaignEnd: (game, fallen) => ended.push([game, fallen]),
  })
  expect(ended).toHaveLength(0)
  press('speed.pause')
  press('speed.set5')
  f.advance(0.2)
  expect(ended).toHaveLength(1)
  expect(ended[0]![1]).toBe(true)
  expect(ended[0]![0].campaign.fallen).toBe(true)
  expect(date()).toBe('2 January 149')
})

test("Home goes to the player's own capital", async () => {
  const base = await loadBaseContent()
  renderApp({ content: base, startGame: newGame(base.rules, 2, 'leon') })
  const leon = base.map.provinces.find(
    (p) => p.key === capitalOf(newGame(base.rules, 2, 'leon'), 'leon'),
  )!
  expect(mapProps.home).toBe(leon.id)
  expect(leon.id).not.toBe(base.map.capitalProvinceId)
})

test('the year 500 pauses the game, and it stays paused after Keep playing', () => {
  const f = manualFrames()
  const g = newGame(content.rules, 2, 'seirone')
  const eve = toDayNumber(content.rules.calendar, { year: 499, month: 12, day: 31 })
  renderApp({ frames: f.source, startGame: { ...g, day: eve } })
  press('speed.pause')
  press('speed.set5')
  f.advance(0.2)
  expect(date()).toBe('1 January 500')
  fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }))
  f.advance(0.2)
  f.advance(0.2)
  expect(date()).toBe('1 January 500')
})

/** Opens the game menu, then its Save or Load button. */
function openMenuScreen(button: 'Save' | 'Load' | 'Settings') {
  press('menu.escape')
  fireEvent.click(
    within(screen.getByRole('dialog', { name: 'Game menu' })).getByRole('button', { name: button }),
  )
}

test('Settings opens from the game menu, keeps time held, and Esc goes back to the menu', () => {
  const f = manualFrames()
  renderApp({ frames: f.source })
  press('speed.pause')
  openMenuScreen('Settings')
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
  f.advance(0.25)
  expect(date()).toBe('1 January 149')
  // An Esc that reaches the hotkeys while Settings is open is left to Settings.
  press('menu.escape')
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
  // Settings' own Esc goes back to the game menu, not to the map.
  fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Game menu' })).toBeTruthy()
})

test('saving from the menu writes the game as it stands, and says so', async () => {
  const { source, advance } = manualFrames()
  const saves = memorySaves()
  renderApp({ frames: source, saves })
  press('speed.pause')
  advance(1)
  press('speed.pause')
  const day = date()
  openMenuScreen('Save')
  const dialog = screen.getByRole('dialog', { name: 'Save' })
  const save = within(dialog).getByRole('button', { name: 'Save' })
  // Save waits for the list of saves.
  await vi.waitFor(() => expect(save.getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(save)
  await screen.findByText('Game saved')
  expect(screen.queryByRole('dialog', { name: 'Game menu' })).toBeNull()
  expect(saves.files.size).toBe(1)
  const [saved] = [...saves.files.values()]
  const header = readHeader(saved!.header)!
  expect(header.kind).toBe('manual')
  expect(header.country).toBe(content.defaultCountry)
  const state = JSON.parse(saved!.state) as GameState
  expect(state.day).toBe(header.day)
  expect(date()).toBe(day)
  expect(header.name).toContain(day)
})

test('loading from the menu asks, then hands the game to the Shell', async () => {
  const saves = memorySaves()
  const other = newGame(content.rules, 5, content.defaultCountry)
  await saves.write(
    newSaveHeader(other, currentStamp(content), 'manual', 'Earlier', 1_000),
    encodeState(other),
  )
  const onLoad = vi.fn<(game: GameState) => void>()
  renderApp({ saves, onLoad })
  openMenuScreen('Load')
  const [row] = await screen.findAllByTestId('save-row')
  fireEvent.click(within(row!).getByRole('button', { name: 'Load' }))
  const ask = screen.getByRole('dialog', {
    name: 'Load Earlier? Progress since your last save is lost.',
  })
  expect(onLoad).not.toHaveBeenCalled()
  fireEvent.click(within(ask).getByRole('button', { name: 'Load' }))
  await vi.waitFor(() => expect(onLoad).toHaveBeenCalled())
  expect(encodeState(onLoad.mock.calls[0]![0])).toBe(encodeState(other))
})

test("a failed write says the game couldn't be saved", async () => {
  const saves = { ...memorySaves(), write: () => Promise.reject(new Error('disk full')) }
  renderApp({ saves })
  openMenuScreen('Save')
  const dialog = screen.getByRole('dialog', { name: 'Save' })
  const save = within(dialog).getByRole('button', { name: 'Save' })
  // Save waits for the list of saves.
  await vi.waitFor(() => expect(save.getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(save)
  expect(await screen.findByText("The game couldn't be saved")).toBeTruthy()
  expect(screen.queryByText('Game saved')).toBeNull()
})

test('Esc on the Save screen goes back to the game menu', () => {
  renderApp()
  openMenuScreen('Save')
  expect(screen.getByRole('dialog', { name: 'Save' })).toBeTruthy()
  press('menu.escape')
  expect(screen.queryByRole('dialog', { name: 'Save' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Game menu' })).toBeTruthy()
})

test('Ctrl+S quick saves with no question, and says "Game saved"', async () => {
  const saves = memorySaves()
  renderApp({ saves })
  press('game.quickSave')
  await screen.findByText('Game saved')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect([...saves.files.keys()]).toEqual(['quick.crowns'])
  expect(readHeader(saves.files.get('quick.crowns')!.header)!.kind).toBe('quick')
})

/** The autosaves in `saves`, by file. */
const autosaves = (saves: ReturnType<typeof memorySaves>) =>
  [...saves.files.keys()].filter((file) => file.startsWith('autosave-'))

/** A game of Seirone on `date`, played at speed x5 with frames the test sends. */
function playFrom(
  date: { year: number; month: number; day: number },
  settings?: Partial<Settings>,
) {
  const f = manualFrames()
  const saves = memorySaves()
  const g = newGame(content.rules, 2, 'seirone')
  renderApp({
    frames: f.source,
    saves,
    startGame: { ...g, day: toDayNumber(content.rules.calendar, date) },
    settings,
  })
  press('speed.pause')
  press('speed.set5')
  return { ...f, saves }
}

test("the year's turn writes an autosave, once", async () => {
  const { advance, saves } = playFrom({ year: 150, month: 12, day: 31 })
  advance(0.1)
  expect(date()).toBe('1 January 151')
  await vi.waitFor(() => expect(autosaves(saves)).toHaveLength(1))
  const header = readHeader(saves.files.get(autosaves(saves)[0]!)!.header)!
  expect(header.kind).toBe('auto')
  advance(0.1)
  expect(date()).toBe('2 January 151')
  await act(async () => {})
  expect(autosaves(saves)).toHaveLength(1)
})

test('a fast clock that jumps over 1 January still autosaves', async () => {
  // One frame of the longest a frame counts: two days, so 1 January is never shown.
  const { advance, saves } = playFrom({ year: 150, month: 12, day: 31 })
  advance(MAX_FRAME_SECONDS)
  expect(date()).toBe('2 January 151')
  await vi.waitFor(() => expect(autosaves(saves)).toHaveLength(1))
})

test("with the autosave off, the year's turn writes none", async () => {
  const { advance, saves } = playFrom({ year: 150, month: 12, day: 31 }, { autosave: false })
  advance(0.1)
  expect(date()).toBe('1 January 151')
  await act(async () => {})
  expect(autosaves(saves)).toHaveLength(0)
})

test('no autosave on the day a game starts or loads', async () => {
  const { saves } = playFrom({ year: 151, month: 1, day: 1 })
  await act(async () => {})
  expect(saves.files.size).toBe(0)
})

test('Esc in the Save name box goes back to the game menu, not to the map', () => {
  renderApp()
  openMenuScreen('Save')
  // A key in a text box reaches the box first, then the hotkeys, which let Esc through.
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: 'Escape' })
  press('menu.escape')
  expect(screen.queryByRole('dialog', { name: 'Save' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Game menu' })).toBeTruthy()
})

test('a save that finishes after the player left the menu leaves the game as it is', async () => {
  const saves = memorySaves()
  let release!: () => void
  const write = saves.write
  saves.write = (header, state) =>
    new Promise((r) => (release = () => void write(header, state).then(r)))
  renderApp({ saves })
  openMenuScreen('Save')
  const save = within(screen.getByRole('dialog', { name: 'Save' })).getByRole('button', {
    name: 'Save',
  })
  await vi.waitFor(() => expect(save.getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(save)
  // Back to the menu, then back to the game, while the write is still going.
  press('menu.escape')
  press('menu.escape')
  expect(screen.queryByRole('dialog', { name: 'Game menu' })).toBeNull()
  await act(async () => release())
  await screen.findByText('Game saved')
  expect(screen.queryByRole('dialog', { name: 'Game menu' })).toBeNull()
})

test('changing the language mid-game keeps the game, and the date follows at once', async () => {
  const loaded = await loadBaseContentWith({
    'localization/xx/ui.yaml': 'language:\n  name: Test\ndate:\n  format: "{year}/{month}/{day}"\n',
  })
  const withTest = { ...loaded, rules: e2eRules(loaded.rules, 'e2e'), map }
  const f = manualFrames()
  const props = {
    windowApi: {
      toggleFullscreen: () => {},
      setFullscreen: () => {},
      onFullscreenChange: () => () => {},
      quit: () => {},
    },
    MapComponent: StubMap,
    frames: f.source,
    seed: 2,
    saves: memorySaves(),
    onLoad: () => {},
  }
  const { rerender } = render(<App {...props} content={withTest} />)
  press('speed.pause')
  press('speed.set5')
  f.advance(0.25)
  press('speed.pause')
  clickProvince(16)
  expect(date()).toBe('3 January 149')
  rerender(<App {...props} content={contentInLanguage(withTest, 'xx')} />)
  expect(date()).toBe('149/January/3')
  expect(mapProps.selectedProvinceId).toBe(16)
  expect(screen.getByTestId('province-panel')).toBeTruthy()
  // The clock still runs.
  press('speed.pause')
  f.advance(0.25)
  expect(date()).toBe('149/January/6')
})

test('the cancel-integration confirm holds the clock and the screen until answered', () => {
  // Province 16 as Villeas, Seirone's conquest from Aidmir, integrating.
  const villeasMap = {
    ...map,
    provinces: map.provinces.map((p) =>
      p.id === 16 ? { ...p, key: 'villeas', owner: 'seirone' } : p,
    ),
  }
  let g = cedeProvince(newGame(content.rules, 2, 'seirone'), content.rules, 'villeas', 'seirone')
  g = { ...g, day: g.provinces.villeas!.conquest!.integrateOn }
  g = {
    ...g,
    countries: {
      ...g.countries,
      seirone: {
        ...g.countries.seirone!,
        stock: { ...g.countries.seirone!.stock, gold: fixed(500) },
      },
    },
  }
  const result = applyCommand(g, content.rules, 'seirone', {
    type: 'integrateProvince',
    province: 'villeas',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  const f = manualFrames()
  renderApp({ content: { ...content, map: villeasMap }, startGame: result.state, frames: f.source })
  clickProvince(16)
  press('speed.set5')
  press('speed.pause') // running
  const ask = () => screen.queryByRole('dialog', { name: /^Cancel integrating Villeas\?/ })
  fireEvent.click(screen.getByTestId('province-cancel-integration'))
  expect(ask()).not.toBeNull()
  // The clock holds, the screen behind is inert, and keys other than Esc do nothing.
  const day = date()
  f.advance(0.2)
  f.advance(0.2)
  expect(date()).toBe(day)
  expect(screen.getByTestId('province-panel').closest('[inert]')).not.toBeNull()
  press('panel.economy')
  expect(screen.queryByTestId('economy-panel')).toBeNull()
  // Esc answers "keep": the integration runs on and the province panel stays.
  press('menu.escape')
  expect(ask()).toBeNull()
  expect(screen.getByTestId('province-panel')).toBeTruthy()
  expect(screen.getByTestId('province-cancel-integration')).toBeTruthy()
  // Cancel, answered yes, ends it.
  fireEvent.click(screen.getByTestId('province-cancel-integration'))
  fireEvent.click(within(ask()!).getByRole('button', { name: 'Cancel' }))
  expect(ask()).toBeNull()
  expect(screen.getByTestId('province-integrate')).toBeTruthy()
})

// News cards: world news that touches the player without naming them. The tests make news through the e2e
// game hook, which only an e2e build installs.
function newsHook(): E2EGameHook {
  const hook = (globalThis as { __e2eGame?: E2EGameHook }).__e2eGame
  if (!hook) throw new Error('no e2e game hook')
  return hook
}
const cards = () => screen.queryAllByTestId('news-card')

test('world news shows a card that closes by itself and never holds the clock', () => {
  vi.stubEnv('MODE', 'e2e')
  try {
    const f = manualFrames()
    renderApp({ frames: f.source })
    act(() => newsHook().setAi(false))
    press('speed.pause')
    press('speed.set5')
    act(() => newsHook().declare('aidmir', 'mercia'))
    expect(cards()).toHaveLength(1)
    expect(cards()[0]!.textContent).toContain('Aidmir declared war on Mercia')
    expect(screen.queryByTestId('event-popup')).toBeNull()
    f.advance(0.2)
    expect(date()).toBe('3 January 149')
    for (let i = 0; i < 9; i++) f.advance(1)
    expect(cards()).toHaveLength(1)
    f.advance(1)
    expect(cards()).toHaveLength(0)
  } finally {
    vi.unstubAllEnvs()
  }
})

test('the card waits while the player has paused or the pointer is over it; clicking opens the World log', () => {
  vi.stubEnv('MODE', 'e2e')
  try {
    const f = manualFrames()
    renderApp({ frames: f.source })
    act(() => newsHook().setAi(false))
    act(() => newsHook().declare('aidmir', 'mercia'))
    // Paused (the game starts paused): the card waits.
    for (let i = 0; i < 20; i++) f.advance(1)
    expect(cards()).toHaveLength(1)
    press('speed.pause')
    fireEvent.pointerEnter(screen.getByTestId('news-cards'))
    for (let i = 0; i < 20; i++) f.advance(1)
    expect(cards()).toHaveLength(1)
    fireEvent.pointerLeave(screen.getByTestId('news-cards'))
    f.advance(5)
    expect(cards()).toHaveLength(1)
    fireEvent.click(cards()[0]!)
    expect(cards()).toHaveLength(0)
    expect(screen.getByTestId('world-log-panel')).toBeTruthy()
    // A second card's click leaves the open World log open.
    act(() => newsHook().declare('aidmir', 'leon'))
    fireEvent.click(cards()[0]!)
    expect(screen.getByTestId('world-log-panel')).toBeTruthy()
  } finally {
    vi.unstubAllEnvs()
  }
})

test('a game loaded with news in its log shows no cards', () => {
  const g = newGame(content.rules, 1, 'seirone')
  const startGame: GameState = {
    ...g,
    log: [
      { day: g.day, kind: 'warDeclared', attackers: ['aidmir'], defenders: ['mercia'] },
      { day: g.day, kind: 'treatySigned', treaty: 'alliance', a: 'aidmir', b: 'leon' },
    ],
  }
  const f = manualFrames()
  renderApp({ frames: f.source, startGame })
  press('speed.pause')
  f.advance(0.2)
  expect(cards()).toHaveLength(0)
})

test('a card closed from under the pointer leaves the next card ticking', () => {
  vi.stubEnv('MODE', 'e2e')
  try {
    const f = manualFrames()
    renderApp({ frames: f.source })
    act(() => newsHook().setAi(false))
    press('speed.pause')
    act(() => newsHook().declare('aidmir', 'mercia'))
    fireEvent.pointerEnter(screen.getByTestId('news-cards'))
    fireEvent.click(screen.getByTestId('news-card-close'))
    expect(cards()).toHaveLength(0)
    act(() => newsHook().declare('aidmir', 'leon'))
    expect(cards()).toHaveLength(1)
    for (let i = 0; i < 10; i++) f.advance(1)
    expect(cards()).toHaveLength(0)
  } finally {
    vi.unstubAllEnvs()
  }
})

test('F7 does nothing for a country without a regional meter; for Aidmir it shows Legitimacy', () => {
  renderApp()
  press('mapMode.legitimacy')
  expect(mapProps.mapMode).toBe('political')
  expect(screen.queryByRole('button', { name: 'Legitimacy' })).toBeNull()
  cleanup()
  renderApp({ startGame: newGame(content.rules, 1, 'aidmir') })
  press('mapMode.legitimacy')
  expect(mapProps.mapMode).toBe('legitimacy')
  expect(screen.getByRole('button', { name: 'Legitimacy' }).getAttribute('aria-pressed')).toBe(
    'true',
  )
})

/** The App on the default country's capital with its Buildings tab open, and the index of a building not its palace. */
function capitalBuildings(frames?: FrameSource): { index: number; name: string } {
  const capital = content.rules.provinces.find(
    (p) => p.key === content.rules.start.capitals[content.defaultCountry],
  )!
  const [land, sea] = map.provinces
  renderApp({
    content: { ...content, map: { ...map, provinces: [{ ...land!, key: capital.key }, sea!] } },
    ...(frames ? { frames } : {}),
  })
  clickProvince(content.map.capitalProvinceId)
  act(() => {
    fireEvent.click(screen.getByTestId('province-tab-buildings'))
  })
  const labels = [...document.querySelectorAll('.building-list .building-label')].map(
    (l) => l.textContent ?? '',
  )
  const index = labels.findIndex((l) => !l.startsWith('Royal palace'))
  return { index, name: labels[index]!.split(' ')[0]! }
}

const buildingNames = () =>
  [...document.querySelectorAll('.building-list .building-label')].map((l) => l.textContent)

test('demolishing asks first, holds the clock while it asks, and Keep it changes nothing', () => {
  const f = manualFrames()
  const { index, name } = capitalBuildings(f.source)
  const before = buildingNames()
  press('speed.set5')
  press('speed.pause') // running
  const ask = () => screen.queryByRole('dialog', { name: new RegExp(`^Demolish the ${name}`) })
  fireEvent.click(screen.getByTestId(`demolish-${index}`))
  expect(ask()).not.toBeNull()
  const day = date()
  f.advance(0.2)
  f.advance(0.2)
  expect(date()).toBe(day)
  fireEvent.click(within(ask()!).getByRole('button', { name: 'Keep it' }))
  expect(ask()).toBeNull()
  expect(buildingNames()).toEqual(before)
  // Esc keeps it too.
  fireEvent.click(screen.getByTestId(`demolish-${index}`))
  press('menu.escape')
  expect(ask()).toBeNull()
  expect(buildingNames()).toEqual(before)
})

test('confirming Demolish removes the building at once', () => {
  const { index, name } = capitalBuildings()
  const before = buildingNames()
  const slots = (text: string) => Number(/(\d+) of/.exec(text)![1])
  const used = slots(screen.getByRole('heading', { name: /^Buildings · / }).textContent!)
  fireEvent.click(screen.getByTestId(`demolish-${index}`))
  const ask = screen.getByRole('dialog', { name: new RegExp(`^Demolish the ${name}`) })
  fireEvent.click(within(ask).getByRole('button', { name: 'Demolish' }))
  expect(buildingNames()).toEqual(before.filter((_, i) => i !== index))
  expect(slots(screen.getByRole('heading', { name: /^Buildings · / }).textContent!)).toBe(used - 1)
  expect(date()).toBe('1 January 149')
})
