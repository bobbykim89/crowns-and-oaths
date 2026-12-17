// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { readPackFiles } from '../app/main/pack-reader'
import type { GameContentApi } from '../app/content-api'
import type { GameWindowApi } from '../app/window-api'
import type { PackFiles } from '../data/content/pack-files'
import { testPack } from '../data/content/test-pack'
import type { AppProps } from './App'
import { memorySaves } from '../../tests/support/memory-saves'
import { Root } from './Root'

afterEach(cleanup)

const windowApi = (): GameWindowApi => ({
  toggleFullscreen: vi.fn(),
  setFullscreen: vi.fn(),
  onFullscreenChange: () => () => {},
  quit: vi.fn(),
})

type ShellProps = Pick<AppProps, 'windowApi' | 'content' | 'saves'>
let appProps: ShellProps | null = null
function StubApp(props: ShellProps) {
  appProps = props
  return <div data-testid="app" />
}

/** A content API whose pack arrives when the test calls `deliver`. */
function deferredContent() {
  let deliver!: (files: PackFiles) => void
  let fail!: (error: Error) => void
  const api: GameContentApi = {
    loadBasePack: vi.fn(
      () =>
        new Promise<PackFiles>((resolve, reject) => {
          deliver = resolve
          fail = reject
        }),
    ),
  }
  return { api, deliver: (f: PackFiles) => deliver(f), fail: (e: Error) => fail(e) }
}

const contentApi = (files: PackFiles): GameContentApi => ({
  loadBasePack: () => Promise.resolve(files),
})

test('shows the loading screen until the pack arrives', async () => {
  const pending = deferredContent()
  render(
    <Root
      savesApi={memorySaves()}
      windowApi={windowApi()}
      contentApi={pending.api}
      AppComponent={StubApp}
    />,
  )
  expect(screen.getByTestId('loading-screen').textContent).toContain('Crowns and Oaths')
  expect(screen.queryByTestId('app')).toBeNull()
  await act(async () => pending.deliver(testPack()))
  expect(screen.queryByTestId('loading-screen')).toBeNull()
  expect(screen.getByTestId('app')).toBeTruthy()
})

test('shows the app when the pack loads', async () => {
  const files = await readPackFiles('content/base')
  render(
    <Root
      savesApi={memorySaves()}
      windowApi={windowApi()}
      contentApi={contentApi(files)}
      AppComponent={StubApp}
    />,
  )
  await screen.findByTestId('app')
  expect(appProps!.content.rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
})

test('shows every problem when the pack is broken', async () => {
  const files = testPack({
    'common/speeds.json': '{"daysPerSecond":[1,0.5,2,5,10]}',
    'common/countries.json': JSON.stringify({
      countries: [{ id: 'north', color: 'red', playable: true }],
    }),
  })
  render(
    <Root
      savesApi={memorySaves()}
      windowApi={windowApi()}
      contentApi={contentApi(files)}
      AppComponent={StubApp}
    />,
  )
  const screenEl = await screen.findByTestId('error-screen')
  expect(screenEl.textContent).toContain("The game's data could not be loaded")
  expect(screenEl.textContent).toContain(
    'common/speeds.json: daysPerSecond: speeds must be strictly increasing from x1 to x5',
  )
  expect(screenEl.textContent).toContain('common/countries.json: countries.0.color:')
  expect(screen.queryByTestId('app')).toBeNull()
})

test('shows the error when reading the pack fails', async () => {
  const pending = deferredContent()
  render(
    <Root
      savesApi={memorySaves()}
      windowApi={windowApi()}
      contentApi={pending.api}
      AppComponent={StubApp}
    />,
  )
  await act(async () => pending.fail(new Error('x: links are not allowed in a content pack')))
  expect(screen.getByTestId('error-screen').textContent).toContain(
    'x: links are not allowed in a content pack',
  )
})

test('Quit on the error screen quits', async () => {
  const api = windowApi()
  render(
    <Root
      savesApi={memorySaves()}
      windowApi={api}
      contentApi={contentApi({})}
      AppComponent={StubApp}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Quit' }))
  expect(api.quit).toHaveBeenCalled()
})

test('under StrictMode, a double effect run shows the app once and no error', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  const pending = deferredContent()
  render(
    <StrictMode>
      <Root
        savesApi={memorySaves()}
        windowApi={windowApi()}
        contentApi={pending.api}
        AppComponent={StubApp}
      />
    </StrictMode>,
  )
  await act(async () => pending.deliver(testPack()))
  expect(screen.getAllByTestId('app')).toHaveLength(1)
  expect(screen.queryByTestId('error-screen')).toBeNull()
  expect(errors).not.toHaveBeenCalled()
  errors.mockRestore()
})

test('under StrictMode, a stale load that settles last is ignored', async () => {
  // Keep every load's resolvers, so the test can settle the stale first load after the fresh second one.
  const loads: { resolve: (files: PackFiles) => void; reject: (error: Error) => void }[] = []
  const api: GameContentApi = {
    loadBasePack: () =>
      new Promise<PackFiles>((resolve, reject) => {
        loads.push({ resolve, reject })
      }),
  }
  render(
    <StrictMode>
      <Root
        savesApi={memorySaves()}
        windowApi={windowApi()}
        contentApi={api}
        AppComponent={StubApp}
      />
    </StrictMode>,
  )
  expect(loads).toHaveLength(2)
  await act(async () => loads[1]!.resolve(testPack()))
  await act(async () => loads[0]!.reject(new Error('stale load failed')))
  expect(screen.getAllByTestId('app')).toHaveLength(1)
  expect(screen.queryByTestId('error-screen')).toBeNull()
})

test('the app opens on the title screen', async () => {
  const files = await readPackFiles('content/base')
  render(<Root savesApi={memorySaves()} windowApi={windowApi()} contentApi={contentApi(files)} />)
  const title = await screen.findByTestId('title-screen')
  expect(title.querySelector('h1')!.textContent).toBe('Crowns and Oaths')
  const buttons = screen.getAllByRole('button')
  expect(buttons.map((b) => b.textContent)).toEqual([
    'Continue',
    'New game',
    'Load',
    'Settings',
    'Quit',
  ])
  // No saves yet, so Continue is greyed; Settings waits for Phase 14c.
  expect(buttons.map((b) => b.getAttribute('aria-disabled'))).toEqual([
    'true',
    null,
    null,
    'true',
    null,
  ])
  expect(buttons[3]!.title).toBe('Settings — Coming in Phase 14')
})
