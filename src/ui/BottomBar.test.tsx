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
    ['Faction', 'B'],
    ['World log', 'L'],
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

test('F5 switches to the relationship mode, its tooltip giving the legend', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  const button = screen.getByTitle(
    'Relationship (F5) — How each country feels about us: red at 0, yellow at 50, green at 100. Our own land keeps our color.',
  )
  expect(button.getAttribute('aria-disabled')).toBeNull()
  fireEvent.click(button)
  expect(seen).toEqual(['mapMode.relationship'])
})

test('F3 switches to the trade routes mode, its tooltip giving the legend', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  const button = screen.getByTitle(
    'Trade routes (F3) — Our trade routes: solid while they run, dashed while stopped or blocked. Gold: provinces with domestic trade.',
  )
  expect(button.getAttribute('aria-disabled')).toBeNull()
  fireEvent.click(button)
  expect(seen).toEqual(['mapMode.tradeRoutes'])
})

test('F4 switches to the Naval dominance mode and the bottom bar button is live', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  const button = screen.getByTitle(
    'Naval dominance (F4) — Our naval dominance in each sea zone: pale where we hold none, our color where we hold it all. Hover a zone for its fleets.',
  )
  expect(button.getAttribute('aria-disabled')).toBeNull()
  fireEvent.click(button)
  expect(seen).toEqual(['mapMode.navalDominance'])
})

test('F8 switches to the Luxuries mode', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  fireEvent.click(
    screen.getByTitle(
      "Luxuries (F8) — Each province's own luxury, by its color. Provinces with none are grey.",
    ),
  )
  expect(seen).toEqual(['mapMode.luxuries'])
})

test('pressing a button with the mouse does not focus it', () => {
  render(<BottomBar state={initialUiState} onAction={() => {}} />)
  expect(fireEvent.mouseDown(screen.getByTitle('Economy (E)'))).toBe(false) // default prevented
})

test('F7 switches to the legitimacy mode, its tooltip giving the legend', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} regionalMeter onAction={(a) => seen.push(a)} />)
  fireEvent.click(
    screen.getByTitle(
      'Legitimacy (F7) — Our legitimacy in each region we conquered: red at 0, yellow at 50, green at 100. Our homeland and other countries are grey.',
    ),
  )
  expect(seen).toEqual(['mapMode.legitimacy'])
})

test('the Legitimacy button shows only with a regional meter', () => {
  const { rerender } = render(<BottomBar state={initialUiState} onAction={() => {}} />)
  expect(screen.queryByRole('button', { name: 'Legitimacy' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Stability' })).toBeTruthy()
  rerender(<BottomBar state={initialUiState} regionalMeter onAction={() => {}} />)
  expect(screen.getByRole('button', { name: 'Legitimacy' })).toBeTruthy()
})
