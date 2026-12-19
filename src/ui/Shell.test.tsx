// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { memorySaves } from '../../tests/support/memory-saves'
import { encodeState, newSaveHeader } from '../data/saves/save-file'
import { newGame, type GameState } from '../sim'
import { currentStamp } from './build-info'
import type { MapViewProps } from './MapView'
import { Shell } from './Shell'
import type { FrameSource } from './use-game-clock'

afterEach(cleanup)

const content = await loadBaseContent()

let mapProps: MapViewProps
function StubMap(props: MapViewProps) {
  mapProps = props
  return <div data-testid="map" />
}

function manualFrames() {
  const listeners = new Set<(seconds: number) => void>()
  const source: FrameSource = (onFrame) => {
    listeners.add(onFrame)
    return () => listeners.delete(onFrame)
  }
  return { source, advance: (seconds: number) => act(() => listeners.forEach((l) => l(seconds))) }
}

const windowApi = () => ({
  toggleFullscreen: vi.fn(),
  setFullscreen: vi.fn(),
  onFullscreenChange: () => () => {},
  quit: vi.fn(),
})
const press = (action: Parameters<MapViewProps['onAction']>[0]) =>
  act(() => mapProps.onAction(action))
const date = () => screen.getByTestId('date').textContent

test('Quit on the title screen quits the window', () => {
  const api = windowApi()
  render(<Shell windowApi={api} content={content} saves={memorySaves()} MapComponent={StubMap} />)
  fireEvent.click(screen.getByRole('button', { name: 'Quit' }))
  expect(api.quit).toHaveBeenCalled()
})

test('a second game is fresh', () => {
  const f = manualFrames()
  render(
    <Shell
      windowApi={windowApi()}
      content={content}
      saves={memorySaves()}
      MapComponent={StubMap}
      frames={f.source}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(date()).toBe('1 January 149')
  press('speed.pause')
  press('speed.set5')
  f.advance(0.2)
  f.advance(0.2)
  expect(date()).not.toBe('1 January 149')
  press('panel.economy')
  expect(screen.getByTestId('economy-panel')).toBeTruthy()
  press('menu.escape') // closes the panel
  press('menu.escape') // opens the menu
  fireEvent.click(screen.getByRole('button', { name: 'Exit to title' }))
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
  expect(screen.getByTestId('title-screen')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  expect(screen.getByTestId('faction-summary')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(date()).toBe('1 January 149')
  expect(screen.queryByTestId('economy-panel')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  // Paused, as every new game starts.
  f.advance(0.2)
  expect(date()).toBe('1 January 149')
})

test('Back on faction select returns to the title', () => {
  render(
    <Shell
      windowApi={windowApi()}
      content={content}
      saves={memorySaves()}
      MapComponent={StubMap}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByTestId('title-screen')).toBeTruthy()
})

// Saves.

const stamp = currentStamp(content)

/** A save folder holding `game` saved at `savedAt`, with header changes `over`. */
async function withSave(
  saves: ReturnType<typeof memorySaves>,
  game: GameState,
  savedAt: number,
  over: Record<string, unknown> = {},
) {
  const name = `${game.player} at ${savedAt}`
  await saves.write(
    { ...newSaveHeader(game, stamp, 'manual', name, savedAt), ...over },
    encodeState(game),
  )
}

const continueButton = () => screen.getByRole('button', { name: 'Continue' })

test('Continue loads the newest save that can load', async () => {
  const saves = memorySaves()
  const good = { ...newGame(content.rules, 1, 'leon'), day: newGame(content.rules, 1).day + 31 }
  await withSave(saves, good, 1_000)
  await withSave(saves, newGame(content.rules, 1, 'seirone'), 2_000, { build: 'another' })
  render(<Shell windowApi={windowApi()} content={content} saves={saves} MapComponent={StubMap} />)
  await vi.waitFor(() => expect(continueButton().getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(continueButton())
  expect(await screen.findByTestId('date')).toBeTruthy()
  expect(date()).toBe('1 February 149')
})

test('Continue skips a newest save whose game is damaged and loads the next', async () => {
  const saves = memorySaves()
  const good = { ...newGame(content.rules, 1, 'leon'), day: newGame(content.rules, 1).day + 31 }
  await withSave(saves, good, 1_000)
  await withSave(saves, newGame(content.rules, 1, 'seirone'), 2_000)
  // The newest file's header reads, but its game was cut short.
  const newest = [...saves.files].find(
    ([, save]) => (save.header as { savedAt: number }).savedAt === 2_000,
  )!
  newest[1].state = '{"day":'
  render(<Shell windowApi={windowApi()} content={content} saves={saves} MapComponent={StubMap} />)
  await vi.waitFor(() => expect(continueButton().getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(continueButton())
  expect(await screen.findByTestId('date')).toBeTruthy()
  expect(date()).toBe('1 February 149')
})

test('a Continue still reading when the player starts a new game loads nothing', async () => {
  const saves = memorySaves()
  await withSave(saves, newGame(content.rules, 1, 'leon'), 1_000)
  let release!: () => void
  const read = saves.read
  saves.read = (file) => new Promise((r) => (release = () => void read(file).then(r)))
  render(<Shell windowApi={windowApi()} content={content} saves={saves} MapComponent={StubMap} />)
  await vi.waitFor(() => expect(continueButton().getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(continueButton())
  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  release()
  await new Promise((r) => setTimeout(r, 0))
  expect(screen.queryByTestId('date')).toBeNull()
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
})

test('Continue is greyed with no loadable save', async () => {
  const saves = memorySaves()
  await withSave(saves, newGame(content.rules, 1, 'seirone'), 2_000, { game: '0.0.9' })
  render(<Shell windowApi={windowApi()} content={content} saves={saves} MapComponent={StubMap} />)
  // The list has been read once Load's screen would show it.
  await new Promise((r) => setTimeout(r, 0))
  expect(continueButton().getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(continueButton())
  expect(screen.getByTestId('title-screen')).toBeTruthy()
})

test('Load opens the list; Back returns to the title', async () => {
  const saves = memorySaves()
  await withSave(saves, newGame(content.rules, 1, 'seirone'), 1_000)
  render(<Shell windowApi={windowApi()} content={content} saves={saves} MapComponent={StubMap} />)
  fireEvent.click(screen.getByRole('button', { name: 'Load' }))
  expect(await screen.findAllByTestId('save-row')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByTestId('title-screen')).toBeTruthy()
})

test('Settings opens from the title, and Back returns', () => {
  render(
    <Shell
      windowApi={windowApi()}
      content={content}
      saves={memorySaves()}
      MapComponent={StubMap}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByTestId('title-screen')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
  expect(screen.getByTestId('title-screen')).toBeTruthy()
})

test('a loaded game opens paused on its own date and country', async () => {
  const f = manualFrames()
  const saves = memorySaves()
  const leon = { ...newGame(content.rules, 1, 'leon'), day: newGame(content.rules, 1).day + 31 }
  await withSave(saves, leon, 1_000)
  render(
    <Shell
      windowApi={windowApi()}
      content={content}
      saves={saves}
      MapComponent={StubMap}
      frames={f.source}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Load' }))
  const [row] = await screen.findAllByTestId('save-row')
  fireEvent.click(row!.querySelector('button')!)
  expect(await screen.findByTestId('date')).toBeTruthy()
  expect(date()).toBe('1 February 149')
  expect(screen.getByTestId('stat-faction').textContent).toContain('Bond')
  f.advance(0.2)
  expect(date()).toBe('1 February 149')
})
