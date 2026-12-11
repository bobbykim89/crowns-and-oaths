// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { applyCommand, newGame, type Command, type GameState } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { ResearchPanel } from './ResearchPanel'
import { researchPanelView } from './research-view'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
const { rules, text } = content
const player = 'seirone'
const opened: string[] = []
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>
        <WikiLinksProvider value={{ title: (id) => id, open: (id) => opened.push(id) }}>
          {children}
        </WikiLinksProvider>
      </ContentProvider>
    ),
  })

const panel = (game: GameState) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onClose = vi.fn<() => void>()
  render(
    <ResearchPanel
      view={researchPanelView(game, rules, player, text)}
      onCommand={onCommand}
      onClose={onClose}
    />,
  )
  return { onCommand, onClose }
}

test('the panel shows research a day, the boost, the pool and the Production tab', () => {
  const { onCommand } = panel(newGame(rules, 1, player))
  expect(screen.getByTestId('research-per-day').textContent).toBe('2 a day')
  expect(screen.getByTestId('research-pool').textContent).toBe('Pool: 0')
  expect(screen.getByTestId('research-boost-line').textContent).toBe('+1 a day for 0.1 gold a day')
  expect(screen.getByTestId('research-tab-production').getAttribute('aria-selected')).toBe('true')
  expect(screen.getByTestId('research-idle')).toBeTruthy()
  expect(screen.getByTestId('research-cell-crop_rotation_1').textContent).toBe('I ·')
  fireEvent.click(screen.getByTestId('research-cell-crop_rotation_1'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'pickResearch', project: 'crop_rotation_1' })
  // A locked level does nothing, and its tooltip says what it needs.
  const locked = screen.getByTestId('research-cell-crop_rotation_2')
  expect(locked.getAttribute('aria-disabled')).toBe('true')
  expect(locked.getAttribute('title')).toContain('Needs Crop Rotation I')
  fireEvent.click(locked)
  expect(onCommand).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByTestId('research-boost'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'setResearchBoost', on: true })
})

test('the active project shows its progress and a Stop button', () => {
  const picked = applyCommand(newGame(rules, 1, player), rules, player, {
    type: 'pickResearch',
    project: 'crop_rotation_1',
  })
  if (!picked.ok) throw new Error(picked.refusal.reason)
  const { onCommand } = panel(picked.state)
  expect(screen.getByTestId('research-active').textContent).toContain('Crop Rotation I')
  expect(screen.getByTestId('research-active').textContent).toContain('0 / 6,000')
  expect(screen.getByTestId('research-active').textContent).toContain('3,000 days')
  expect(screen.getByTestId('research-cell-crop_rotation_1').textContent).toBe('I ▶ 0%')
  fireEvent.click(screen.getByTestId('research-stop'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'stopResearch', category: 'production' })
})

test('switching tabs shows Government, Military and Commerce', () => {
  panel(newGame(rules, 1, player))
  fireEvent.click(screen.getByTestId('research-tab-government'))
  expect(screen.getByTestId('research-cell-revision_of_succession_law').textContent).toBe('✓')
  fireEvent.click(screen.getByTestId('research-tab-military'))
  expect(screen.queryByTestId('research-greyed')).toBeNull()
  expect(screen.getByTestId('research-cell-drill_1').textContent).toBe('I ·')
  expect(screen.getByText('needs Drill I')).toBeTruthy()
  fireEvent.click(screen.getByTestId('research-tab-commerce'))
  expect(screen.queryByTestId('research-greyed')).toBeNull()
  expect(screen.getByTestId('research-cell-harbor_expansion_1').textContent).toBe('I ·')
  expect(screen.getByText('needs Merchant Charters III')).toBeTruthy()
})

test('the title links to the Research article and the open tab to its own', () => {
  panel(newGame(rules, 1, player))
  fireEvent.click(screen.getByRole('button', { name: 'See research' }))
  fireEvent.click(screen.getByRole('button', { name: 'See production-research' }))
  expect(opened).toEqual(['research', 'production-research'])
})

test('a set-aside level shows its kept percent', () => {
  const picked = applyCommand(newGame(rules, 1, player), rules, player, {
    type: 'pickResearch',
    project: 'crop_rotation_1',
  })
  if (!picked.ok) throw new Error(picked.refusal.reason)
  const half = {
    ...picked.state,
    research: {
      ...picked.state.research,
      [player]: { ...picked.state.research[player]!, progress: { crop_rotation_1: 3_000_000_000 } },
    },
  }
  const stopped = applyCommand(half, rules, player, {
    type: 'stopResearch',
    category: 'production',
  })
  if (!stopped.ok) throw new Error(stopped.refusal.reason)
  panel(stopped.state)
  expect(screen.getByTestId('research-cell-crop_rotation_1').textContent).toBe('I · 50%')
})
