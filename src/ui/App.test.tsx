// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import type { GameMap } from '../data/map-schema'
import { App } from './App'
import type { MapViewProps } from './MapView'

afterEach(cleanup)

const map: GameMap = {
  width: 2,
  height: 2,
  capitalProvinceId: 16,
  realms: [{ id: 'A', name: 'Test Realm A', color: '#c0504d' }],
  provinces: [
    {
      id: 16,
      name: 'Lisco',
      kind: 'land',
      terrain: 'plains',
      owner: 'A',
      polygon: [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      neighbors: [41],
    },
    {
      id: 41,
      name: 'Orlen Sea',
      kind: 'sea',
      terrain: 'sea',
      owner: null,
      polygon: [
        [1, 0],
        [2, 0],
        [2, 1],
      ],
      neighbors: [16],
    },
  ],
}

let mapProps: MapViewProps
function StubMap(props: MapViewProps) {
  mapProps = props
  return <div data-testid="map" />
}

function renderApp() {
  const calls: string[] = []
  const windowApi = {
    toggleFullscreen: () => calls.push('fullscreen'),
    quit: () => calls.push('quit'),
  }
  render(<App windowApi={windowApi} map={map} MapComponent={StubMap} />)
  return calls
}

const press = (action: ActionId) => act(() => mapProps.onAction(action))
const clickProvince = (id: number | null) => act(() => mapProps.onProvinceClick(id))
const sidePanelTitle = () => screen.queryByTestId('side-panel')?.querySelector('h2')?.textContent

test('E opens Economy, E again closes it, G replaces it', () => {
  renderApp()
  press('panel.economy')
  expect(sidePanelTitle()).toBe('Economy')
  press('panel.economy')
  expect(screen.queryByTestId('side-panel')).toBeNull()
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
  expect(screen.queryByTestId('side-panel')).toBeNull()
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
  expect(screen.queryByTestId('side-panel')).toBeNull()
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
  fireEvent.click(within(screen.getByTestId('side-panel')).getByTitle('Close (Esc)'))
  expect(screen.queryByTestId('side-panel')).toBeNull()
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
