// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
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

const windowApi = () => ({ toggleFullscreen: vi.fn(), quit: vi.fn() })
const press = (action: Parameters<MapViewProps['onAction']>[0]) =>
  act(() => mapProps.onAction(action))
const date = () => screen.getByTestId('date').textContent

test('Quit on the title screen quits the window', () => {
  const api = windowApi()
  render(<Shell windowApi={api} content={content} MapComponent={StubMap} />)
  fireEvent.click(screen.getByRole('button', { name: 'Quit' }))
  expect(api.quit).toHaveBeenCalled()
})

test('a second game is fresh', () => {
  const f = manualFrames()
  render(
    <Shell windowApi={windowApi()} content={content} MapComponent={StubMap} frames={f.source} />,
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
  expect(screen.getByTestId('side-panel')).toBeTruthy()
  press('menu.escape') // closes the panel
  press('menu.escape') // opens the menu
  fireEvent.click(screen.getByRole('button', { name: 'Exit to title' }))
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
  expect(screen.getByTestId('title-screen')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  expect(screen.getByTestId('faction-summary')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  expect(date()).toBe('1 January 149')
  expect(screen.queryByTestId('side-panel')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  // Paused, as every new game starts.
  f.advance(0.2)
  expect(date()).toBe('1 January 149')
})

test('Back on faction select returns to the title', () => {
  render(<Shell windowApi={windowApi()} content={content} MapComponent={StubMap} />)
  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByTestId('title-screen')).toBeTruthy()
})
