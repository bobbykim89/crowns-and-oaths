// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { TopBar } from './TopBar'
import { createInitialUiState } from './ui-state'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'

const initialUiState = createInitialUiState('using-the-wiki')

afterEach(cleanup)

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })

test('shows every resource, stability, the faction meter and the date', () => {
  render(<TopBar state={initialUiState} date="1 January 149" onAction={() => {}} />)
  for (const name of ['Gold', 'Food', 'Minerals', 'Equipment', 'Goods', 'Luxuries', 'Manpower']) {
    expect(screen.getByText(`${name} 0 (+0)`)).toBeTruthy()
  }
  expect(screen.getByText('Stability 50')).toBeTruthy()
  expect(screen.getByText('Faction meter: placeholder 50')).toBeTruthy()
  expect(screen.getByTestId('date').textContent).toBe('1 January 149')
})

test('the date is whatever the clock says', () => {
  render(<TopBar state={initialUiState} date="14 March 149" onAction={() => {}} />)
  expect(screen.getByTestId('date').textContent).toBe('14 March 149')
})

test('the speed display shows pause and speed', () => {
  const { rerender } = render(
    <TopBar state={initialUiState} date="1 January 149" onAction={() => {}} />,
  )
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x1')
  rerender(
    <TopBar
      state={{ ...initialUiState, paused: false, speed: 3 }}
      date="1 January 149"
      onAction={() => {}}
    />,
  )
  expect(screen.getByTestId('speed-display').textContent).toBe('x3')
})

test('the pause button reads Play when paused and Pause when running', () => {
  const { rerender } = render(
    <TopBar state={initialUiState} date="1 January 149" onAction={() => {}} />,
  )
  expect(screen.getByTitle('Pause (Space)').textContent).toBe('Play')
  rerender(
    <TopBar
      state={{ ...initialUiState, paused: false }}
      date="1 January 149"
      onAction={() => {}}
    />,
  )
  expect(screen.getByTitle('Pause (Space)').textContent).toBe('Pause')
})

test('speed buttons dispatch their actions and show their hotkeys', () => {
  const seen: ActionId[] = []
  render(<TopBar state={initialUiState} date="1 January 149" onAction={(a) => seen.push(a)} />)
  fireEvent.click(screen.getByTitle('Pause (Space)'))
  fireEvent.click(screen.getByTitle('Speed up (>)'))
  fireEvent.click(screen.getByTitle('Slow down (<)'))
  expect(seen).toEqual(['speed.pause', 'speed.up', 'speed.down'])
})
