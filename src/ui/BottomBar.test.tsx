// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { BottomBar } from './BottomBar'
import { createInitialUiState, PANELS } from './ui-state'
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

test('every panel button shows its hotkey and dispatches its panel action', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  for (const [name, key] of [
    ['Economy', 'E'],
    ['Government', 'G'],
    ['Diplomacy', 'F'],
    ['Trade', 'T'],
    ['Military', 'M'],
    ['Navy', 'N'],
    ['Research', 'R'],
    ['Decisions', 'C'],
    ['Wiki', 'H'],
  ]) {
    fireEvent.click(screen.getByTitle(`${name} (${key})`))
  }
  expect(seen).toEqual(PANELS.map((p) => p.action))
})

test('the Political, Terrain and Stability buttons dispatch their map modes', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  fireEvent.click(screen.getByTitle('Terrain (F2)'))
  fireEvent.click(screen.getByTitle('Political (F1)'))
  fireEvent.click(screen.getByTitle('Stability (F6)'))
  expect(seen).toEqual(['mapMode.terrain', 'mapMode.political', 'mapMode.stability'])
})

test('the open panel and current map mode are pressed', () => {
  render(
    <BottomBar
      state={{ ...initialUiState, openPanel: 'trade', mapMode: 'terrain' }}
      onAction={() => {}}
    />,
  )
  expect(screen.getByTitle('Trade (T)').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTitle('Economy (E)').getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByTitle('Terrain (F2)').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTitle('Political (F1)').getAttribute('aria-pressed')).toBe('false')
})

test('F3-F5 buttons are disabled with a note and do nothing', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  for (const [name, key] of [
    ['Trade routes', 'F3'],
    ['Naval dominance', 'F4'],
    ['Relationship', 'F5'],
  ]) {
    const button = screen.getByTitle(`${name} (${key}) — Coming in a later phase`)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button)
  }
  expect(seen).toEqual([])
})

test('pressing a button with the mouse does not focus it', () => {
  render(<BottomBar state={initialUiState} onAction={() => {}} />)
  expect(fireEvent.mouseDown(screen.getByTitle('Economy (E)'))).toBe(false) // default prevented
})
