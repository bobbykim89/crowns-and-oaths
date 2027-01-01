import { expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { createInitialUiState, openDiplomacy, PANELS, uiReducer, type UiState } from './ui-state'

const initialUiState = createInitialUiState('using-the-wiki')

const act = (s: UiState, action: ActionId) => uiReducer(s, { type: 'action', action })
const run = (...actions: ActionId[]) => actions.reduce(act, initialUiState)

test('a panel key opens its panel, again closes it, another replaces it', () => {
  expect(run('panel.economy').openPanel).toBe('economy')
  expect(run('panel.economy', 'panel.economy').openPanel).toBeNull()
  expect(run('panel.economy', 'panel.trade').openPanel).toBe('trade')
})

test('every panel action opens its own panel', () => {
  for (const panel of PANELS) expect(run(panel.action).openPanel).toBe(panel.id)
})

test('selecting sets and clears the province', () => {
  const s = uiReducer(initialUiState, { type: 'select', provinceId: 16 })
  expect(s.selectedProvinceId).toBe(16)
  expect(uiReducer(s, { type: 'select', provinceId: null }).selectedProvinceId).toBeNull()
})

test('Esc closes the menu, then the side panel, then the province panel, then opens the menu', () => {
  let s = uiReducer(run('panel.economy'), { type: 'select', provinceId: 16 })
  s = act(s, 'menu.escape')
  expect([s.openPanel, s.selectedProvinceId, s.menuOpen]).toEqual([null, 16, false])
  s = act(s, 'menu.escape')
  expect([s.openPanel, s.selectedProvinceId, s.menuOpen]).toEqual([null, null, false])
  s = act(s, 'menu.escape')
  expect(s.menuOpen).toBe(true)
  s = act(s, 'menu.escape')
  expect(s.menuOpen).toBe(false)
})

test('selecting an army clears the province and back; Esc closes the left panel', () => {
  const province = uiReducer(initialUiState, { type: 'select', provinceId: 16 })
  const army = uiReducer(province, { type: 'selectArmy', army: 'army-3' })
  expect([army.selectedArmy, army.selectedProvinceId]).toEqual(['army-3', null])
  const back = uiReducer(army, { type: 'select', provinceId: 12 })
  expect([back.selectedArmy, back.selectedProvinceId]).toEqual([null, 12])
  expect(uiReducer(army, { type: 'selectArmy', army: 'army-3' })).toBe(army)
  // Esc: the side panel first, then the army.
  let s = act(army, 'panel.military')
  s = act(s, 'menu.escape')
  expect([s.openPanel, s.selectedArmy]).toEqual([null, 'army-3'])
  s = act(s, 'menu.escape')
  expect([s.selectedArmy, s.menuOpen]).toEqual([null, false])
  // The menu is modal.
  const menu: UiState = { ...initialUiState, menuOpen: true }
  expect(uiReducer(menu, { type: 'selectArmy', army: 'army-3' })).toBe(menu)
})

test('selecting a battle clears the army and province, and Esc closes it', () => {
  const army = uiReducer(initialUiState, { type: 'selectArmy', army: 'army-3' })
  const battle = uiReducer(army, { type: 'selectBattle', battle: 'battle-1' })
  expect([battle.selectedBattle, battle.selectedArmy, battle.selectedProvinceId]).toEqual([
    'battle-1',
    null,
    null,
  ])
  expect(uiReducer(battle, { type: 'selectBattle', battle: 'battle-1' })).toBe(battle)
  const province = uiReducer(battle, { type: 'select', provinceId: 12 })
  expect([province.selectedBattle, province.selectedProvinceId]).toEqual([null, 12])
  const fromProvince = uiReducer(province, { type: 'selectBattle', battle: 'battle-1' })
  expect([fromProvince.selectedBattle, fromProvince.selectedProvinceId]).toEqual(['battle-1', null])
  const back = uiReducer(battle, { type: 'selectArmy', army: 'army-3' })
  expect([back.selectedArmy, back.selectedBattle]).toEqual(['army-3', null])
  // Esc: the side panel first, then the battle.
  let s = act(battle, 'panel.military')
  s = act(s, 'menu.escape')
  expect([s.openPanel, s.selectedBattle]).toEqual([null, 'battle-1'])
  s = act(s, 'menu.escape')
  expect([s.selectedBattle, s.menuOpen]).toEqual([null, false])
  const menu: UiState = { ...initialUiState, menuOpen: true }
  expect(uiReducer(menu, { type: 'selectBattle', battle: 'battle-1' })).toBe(menu)
})

test('Esc with the menu open closes only the menu', () => {
  const s: UiState = { ...run('panel.economy'), selectedProvinceId: 16, menuOpen: true }
  expect(act(s, 'menu.escape')).toEqual({ ...s, menuOpen: false })
})

test('while the menu is open, every other action and every selection is ignored', () => {
  const open = run('menu.escape')
  for (const a of ['panel.economy', 'speed.pause', 'speed.set3', 'mapMode.terrain'] as ActionId[]) {
    expect(act(open, a)).toBe(open)
  }
  expect(uiReducer(open, { type: 'select', provinceId: 16 })).toBe(open)
})

test('F5 switches to the relationship map mode', () => {
  expect(run('mapMode.relationship').mapMode).toBe('relationship')
})

test('openDiplomacy opens the panel on a country', () => {
  const s = uiReducer(initialUiState, { type: 'diplomacyOpen', country: 'leon' })
  expect([s.openPanel, s.diplomacyTarget]).toEqual(['diplomacy', 'leon'])
  expect(openDiplomacy(initialUiState, 'leon')).toEqual(s)
  // Selecting another row keeps the panel open; closing it keeps the choice for next time.
  const other = uiReducer(s, { type: 'diplomacyOpen', country: 'aidmir' })
  expect([other.openPanel, other.diplomacyTarget]).toEqual(['diplomacy', 'aidmir'])
  expect(initialUiState.diplomacyTarget).toBeNull()
  // Not behind the game menu.
  const menu = { ...initialUiState, menuOpen: true }
  expect(uiReducer(menu, { type: 'diplomacyOpen', country: 'leon' })).toBe(menu)
})

test('F1 to F7 set the map mode', () => {
  expect(run('mapMode.legitimacy').mapMode).toBe('legitimacy')
  expect(run('mapMode.luxuries').mapMode).toBe('luxuries')
  expect(run('mapMode.terrain').mapMode).toBe('terrain')
  expect(run('mapMode.terrain', 'mapMode.political').mapMode).toBe('political')
  expect(run('mapMode.stability').mapMode).toBe('stability')
  expect(run('mapMode.tradeRoutes').mapMode).toBe('tradeRoutes')
  expect(run('mapMode.navalDominance').mapMode).toBe('navalDominance')
  const s = run('mapMode.navalDominance')
  expect(act(s, 'mapMode.navalDominance')).toBe(s)
})

test('Space toggles pause; 1-5 set the speed without unpausing', () => {
  expect(initialUiState).toMatchObject({ paused: true, speed: 1 })
  expect(run('speed.pause').paused).toBe(false)
  expect(run('speed.pause', 'speed.pause').paused).toBe(true)
  expect(run('speed.set4')).toMatchObject({ paused: true, speed: 4 })
})

test('speed up and down stay within 1-5', () => {
  expect(run('speed.down').speed).toBe(1)
  expect(run('speed.set5', 'speed.up').speed).toBe(5)
  expect(run('speed.set2', 'speed.up', 'speed.up').speed).toBe(4)
  expect(run('speed.set3', 'speed.down').speed).toBe(2)
})

test('camera, save and fullscreen actions leave UI state alone', () => {
  for (const a of [
    'pan.up',
    'zoom.in',
    'camera.home',
    'game.quickSave',
    'window.fullscreen',
  ] as ActionId[]) {
    expect(act(initialUiState, a)).toBe(initialUiState)
  }
})

test('unchanged values return the same state', () => {
  const s = run('mapMode.terrain')
  expect(act(s, 'mapMode.terrain')).toBe(s)
  expect(act(run('speed.set5'), 'speed.up')).toEqual(run('speed.set5'))
  expect(uiReducer(initialUiState, { type: 'select', provinceId: null })).toBe(initialUiState)
})

test('PANELS lists the eleven panels with their phases', () => {
  expect(PANELS.map((p) => [p.id, p.phase])).toEqual([
    ['economy', 5],
    ['government', 6],
    ['diplomacy', 8],
    ['trade', 8],
    ['military', 9],
    ['navy', 10],
    ['research', 11],
    ['decisions', 7],
    ['faction', 12],
    ['worldLog', 13],
    ['wiki', 2],
  ])
})

test('opening the wiki pauses; closing it leaves the game paused', () => {
  const running = run('speed.pause')
  const open = act(running, 'panel.wiki')
  expect(open).toMatchObject({ openPanel: 'wiki', paused: true })
  expect(act(open, 'panel.wiki')).toMatchObject({ openPanel: null, paused: true })
})

test('opening another panel does not pause', () => {
  expect(act(run('speed.pause'), 'panel.economy').paused).toBe(false)
})

test('wikiOpen opens the wiki at an article and pauses', () => {
  const s = uiReducer(run('speed.pause', 'panel.economy'), {
    type: 'wikiOpen',
    articleId: 'hotkeys',
  })
  expect(s).toMatchObject({
    openPanel: 'wiki',
    paused: true,
    wiki: { current: 'hotkeys', back: ['using-the-wiki'] },
  })
})

test('wikiBack steps back', () => {
  const s = uiReducer(initialUiState, { type: 'wikiOpen', articleId: 'hotkeys' })
  expect(uiReducer(s, { type: 'wikiBack' }).wiki.current).toBe('using-the-wiki')
})

test('the wiki keeps its article when closed and reopened', () => {
  let s = uiReducer(initialUiState, { type: 'wikiOpen', articleId: 'hotkeys' })
  s = act(act(s, 'panel.wiki'), 'panel.wiki')
  expect(s).toMatchObject({ openPanel: 'wiki', wiki: { current: 'hotkeys' } })
})

test('wiki events are ignored while the game menu is open', () => {
  const open = run('menu.escape')
  expect(uiReducer(open, { type: 'wikiOpen', articleId: 'hotkeys' })).toBe(open)
  expect(uiReducer(open, { type: 'wikiBack' })).toBe(open)
})

test('wikiOpen on the article already shown, with the wiki open, changes nothing', () => {
  const s = uiReducer(initialUiState, { type: 'wikiOpen', articleId: 'hotkeys' })
  expect(uiReducer(s, { type: 'wikiOpen', articleId: 'hotkeys' })).toBe(s)
})

test('moving between articles in an open wiki leaves the speed controls alone', () => {
  let s = act(initialUiState, 'panel.wiki')
  s = act(s, 'speed.pause') // the player resumes while reading
  s = uiReducer(s, { type: 'wikiOpen', articleId: 'hotkeys' })
  expect(s).toMatchObject({ paused: false, wiki: { current: 'hotkeys' } })
})

test('a trade draft replaces the last one', () => {
  expect(initialUiState.tradeDraft).toEqual({
    kind: 'international',
    partner: null,
    good: 'food',
    direction: 'buy',
  })
  const draft = { kind: 'domestic', province: 'kivela' } as const
  const s = uiReducer(initialUiState, { type: 'tradeDraft', draft })
  expect(s.tradeDraft).toEqual(draft)
  expect(s.openPanel).toBeNull()
})

test("the deals' filter replaces the last one, and starts with every deal", () => {
  expect(initialUiState.dealFilter).toEqual({ good: null, direction: null })
  const filter = { good: 'equipment', direction: 'sell' } as const
  expect(uiReducer(initialUiState, { type: 'dealFilter', filter }).dealFilter).toEqual(filter)
  const menu = run('menu.escape')
  expect(uiReducer(menu, { type: 'dealFilter', filter })).toBe(menu)
})

test('the peace dialog opens for one war and closes, and Esc closes it first', () => {
  const start = { ...createInitialUiState('known-world'), paused: false }
  const withPanelOpen = uiReducer(start, { type: 'action', action: 'panel.military' })
  const open = uiReducer(withPanelOpen, { type: 'openPeace', war: 'war-2' })
  expect(open.peaceWar).toBe('war-2')
  // Opening it pauses, so the verdict holds while the player chooses.
  expect(open.paused).toBe(true)
  const escaped = uiReducer(open, { type: 'action', action: 'menu.escape' })
  expect(escaped.peaceWar).toBeNull()
  expect(escaped.openPanel).toBe('military')
  expect(uiReducer(open, { type: 'closePeace' }).peaceWar).toBeNull()
  expect(createInitialUiState('known-world').peaceWar).toBeNull()
  // Not over the game menu.
  const menu = { ...start, menuOpen: true }
  expect(uiReducer(menu, { type: 'openPeace', war: 'war-1' })).toBe(menu)
})

test('peace ticks toggle and clear when the dialog opens or closes', () => {
  const start = createInitialUiState('known-world')
  expect(start.peaceTicked).toEqual([])
  // No dialog open: nothing to tick.
  expect(uiReducer(start, { type: 'peaceToggle', province: 'hengara' })).toBe(start)
  const open = uiReducer(start, { type: 'openPeace', war: 'war-1' })
  const one = uiReducer(open, { type: 'peaceToggle', province: 'hengara' })
  expect(one.peaceTicked).toEqual(['hengara'])
  const two = uiReducer(one, { type: 'peaceToggle', province: 'villeas' })
  expect(two.peaceTicked).toEqual(['hengara', 'villeas'])
  expect(uiReducer(two, { type: 'peaceToggle', province: 'hengara' }).peaceTicked).toEqual([
    'villeas',
  ])
  // Not over the game menu.
  const menu = { ...two, menuOpen: true }
  expect(uiReducer(menu, { type: 'peaceToggle', province: 'lisco' })).toBe(menu)
  expect(uiReducer(two, { type: 'closePeace' }).peaceTicked).toEqual([])
  expect(uiReducer(two, { type: 'action', action: 'menu.escape' }).peaceTicked).toEqual([])
  expect(uiReducer(two, { type: 'openPeace', war: 'war-2' }).peaceTicked).toEqual([])
})

test('selectFleet clears the selected army, battle and province; selecting an army clears the fleet', () => {
  const army = uiReducer(initialUiState, { type: 'selectArmy', army: 'army-3' })
  const fleet = uiReducer(army, { type: 'selectFleet', fleet: 'fleet-2' })
  expect(fleet).toMatchObject({ selectedFleet: 'fleet-2', selectedArmy: null })
  expect(uiReducer(fleet, { type: 'selectFleet', fleet: 'fleet-2' })).toBe(fleet)
  const naval = uiReducer(fleet, { type: 'selectNavalBattle', battle: 'naval-battle-1' })
  expect(naval).toMatchObject({ selectedNavalBattle: 'naval-battle-1', selectedFleet: null })
  expect(uiReducer(naval, { type: 'selectArmy', army: 'army-3' })).toMatchObject({
    selectedArmy: 'army-3',
    selectedNavalBattle: null,
  })
  expect(uiReducer(fleet, { type: 'select', provinceId: 7 })).toMatchObject({
    selectedProvinceId: 7,
    selectedFleet: null,
  })
  // Esc closes the fleet first.
  expect(uiReducer(fleet, { type: 'action', action: 'menu.escape' }).selectedFleet).toBeNull()
})

test('picking toggles zones; a raid ends on its zone; Done and Esc end picking', () => {
  const fleet = uiReducer(initialUiState, { type: 'selectFleet', fleet: 'fleet-1' })
  let s = uiReducer(fleet, { type: 'pickStart', kind: 'patrol', fleet: 'fleet-1' })
  expect(s.picking).toEqual({ kind: 'patrol', fleet: 'fleet-1', zones: [] })
  s = uiReducer(s, { type: 'pickZone', zone: 'a' })
  s = uiReducer(s, { type: 'pickZone', zone: 'b' })
  expect(s.picking!.zones).toEqual(['a', 'b'])
  s = uiReducer(s, { type: 'pickZone', zone: 'a' })
  expect(s.picking!.zones).toEqual(['b'])
  expect(uiReducer(s, { type: 'pickEnd' }).picking).toBeNull()
  // Esc ends picking first: the fleet stays selected and the menu stays shut.
  const escaped = act(s, 'menu.escape')
  expect(escaped).toMatchObject({ picking: null, selectedFleet: 'fleet-1', menuOpen: false })
  // A raid's one zone ends it.
  const raid = uiReducer(fleet, { type: 'pickStart', kind: 'raid', fleet: 'fleet-1' })
  expect(uiReducer(raid, { type: 'pickZone', zone: 'a' }).picking).toBeNull()
  // So does landing support's.
  const support = uiReducer(fleet, { type: 'pickStart', kind: 'support', fleet: 'fleet-1' })
  expect(support.picking).toEqual({ kind: 'support', fleet: 'fleet-1', zones: [] })
  expect(uiReducer(support, { type: 'pickZone', zone: 'a' }).picking).toBeNull()
  // Not picking, a zone does nothing; nor does anything behind the menu.
  expect(uiReducer(fleet, { type: 'pickZone', zone: 'a' })).toBe(fleet)
  const menu = { ...fleet, menuOpen: true }
  expect(uiReducer(menu, { type: 'pickStart', kind: 'patrol', fleet: 'fleet-1' })).toBe(menu)
  expect(initialUiState.picking).toBeNull()
})

test('Esc on the Save or Load screen goes back to the game menu', () => {
  for (const screen of ['save', 'load'] as const) {
    const open = uiReducer(run('menu.escape'), { type: 'menuScreen', screen })
    expect([open.menuOpen, open.menuScreen]).toEqual([true, screen])
    const back = act(open, 'menu.escape')
    expect([back.menuOpen, back.menuScreen]).toEqual([true, 'main'])
  }
})

test('Esc on the Settings screen is left to it', () => {
  const open = uiReducer(run('menu.escape'), { type: 'menuScreen', screen: 'settings' })
  expect([open.menuOpen, open.menuScreen]).toEqual([true, 'settings'])
  expect(act(open, 'menu.escape')).toBe(open)
})

test('opening the menu shows its main screen', () => {
  const stale: UiState = { ...initialUiState, menuScreen: 'load' }
  const s = act(stale, 'menu.escape')
  expect([s.menuOpen, s.menuScreen]).toEqual([true, 'main'])
  expect(initialUiState.menuScreen).toBe('main')
  // The menu's screens change only while it's open.
  expect(uiReducer(initialUiState, { type: 'menuScreen', screen: 'save' })).toBe(initialUiState)
})

test('the route editor opens on a route, follows its changes and closes', () => {
  const start = createInitialUiState('known-world')
  expect(start.routeEdit).toBeNull()
  const edit = { route: 'route-1', good: 'food', direction: 'sell' } as const
  const open = uiReducer(start, { type: 'routeEdit', edit })
  expect(open.routeEdit).toEqual(edit)
  expect(uiReducer(open, { type: 'routeEdit', edit: null }).routeEdit).toBeNull()
  // Not over the game menu.
  const menu = { ...start, menuOpen: true }
  expect(uiReducer(menu, { type: 'routeEdit', edit })).toBe(menu)
})

test('the province tab is kept when another province is selected', () => {
  const start = createInitialUiState('known-world')
  expect(start.provinceTab).toBe('overview')
  const navy = uiReducer(uiReducer(start, { type: 'select', provinceId: 16 }), {
    type: 'provinceTab',
    tab: 'navy',
  })
  expect(navy.provinceTab).toBe('navy')
  expect(uiReducer(navy, { type: 'select', provinceId: 17 }).provinceTab).toBe('navy')
  expect(uiReducer(navy, { type: 'select', provinceId: null }).provinceTab).toBe('navy')
  const menu = { ...navy, menuOpen: true }
  expect(uiReducer(menu, { type: 'provinceTab', tab: 'army' })).toBe(menu)
})
