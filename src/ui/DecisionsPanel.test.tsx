// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Command } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { DecisionsPanel } from './DecisionsPanel'
import type { OngoingRow } from './ongoing-view'
import type { DecisionRowView } from './decisions-view'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>
        <WikiLinksProvider value={{ title: (id) => id, open: () => {} }}>
          {children}
        </WikiLinksProvider>
      </ContentProvider>
    ),
  })

const festival: DecisionRowView = {
  id: 'royal_festival',
  name: 'Hold a royal festival',
  text: 'Tournaments, feasts and music.',
  lines: ['Cost 78 gold', 'Stability target +10 for 12 months'],
  disabled: null,
  reasons: [],
}

const panel = (
  rows: DecisionRowView[],
  chronicle: readonly string[] = [],
  ongoing: readonly OngoingRow[] = [],
) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onClose = vi.fn<() => void>()
  render(
    <DecisionsPanel
      rows={rows}
      ongoing={ongoing}
      chronicle={chronicle}
      onCommand={onCommand}
      onClose={onClose}
    />,
  )
  return { onCommand, onClose }
}

test('the panel lists each decision with its cost and effect', () => {
  panel([festival])
  const panelEl = screen.getByTestId('decisions-panel')
  expect(panelEl.querySelector('h2')?.textContent).toBe('Decisions')
  const row = screen.getByTestId('decision-royal_festival')
  expect(row.textContent).toContain('Hold a royal festival')
  expect(row.textContent).toContain('Cost 78 gold')
  expect(row.textContent).toContain('Stability target +10 for 12 months')
})

test('Take sends takeDecision', () => {
  const { onCommand } = panel([festival])
  fireEvent.click(screen.getByTestId('take-royal_festival'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'takeDecision', decision: 'royal_festival' })
})

test('a greyed decision lists its reasons in its tooltip', () => {
  const { onCommand } = panel([
    {
      ...festival,
      disabled: 'Cooldown: 41 months left',
      reasons: ['Cooldown: 41 months left', 'Not enough gold'],
    },
  ])
  const take = screen.getByTestId('take-royal_festival')
  expect(take.getAttribute('aria-disabled')).toBe('true')
  expect(take.title).toContain('Cooldown: 41 months left')
  expect(take.title).toContain('Not enough gold')
  expect(screen.getByTestId('decision-royal_festival').textContent).toContain(
    'Cooldown: 41 months left',
  )
  fireEvent.click(take)
  expect(onCommand).not.toHaveBeenCalled()
})

test('the close button closes it', () => {
  const { onClose } = panel([festival])
  fireEvent.click(screen.getByTitle(/^Close/))
  expect(onClose).toHaveBeenCalled()
})

test('the chronicle lists its entries, or says nothing has happened yet', () => {
  panel(
    [festival],
    [
      '1 February 149 · King Aditya of Tavrakand is crowned',
      '1 January 149 · Chieftain Jarmo of Dagoria is crowned',
    ],
  )
  const chronicle = screen.getByTestId('chronicle')
  expect(chronicle.querySelector('h3')?.textContent).toBe('Chronicle')
  expect(screen.getAllByTestId('chronicle-entry').map((e) => e.textContent)).toEqual([
    '1 February 149 · King Aditya of Tavrakand is crowned',
    '1 January 149 · Chieftain Jarmo of Dagoria is crowned',
  ])
  cleanup()
  panel([festival])
  expect(screen.getByTestId('chronicle').textContent).toContain('No coronations abroad yet.')
  expect(screen.queryAllByTestId('chronicle-entry')).toEqual([])
})

test('Ongoing heads the panel while anything is under way, and is absent otherwise', () => {
  panel(
    [festival],
    [],
    [
      {
        id: 'task-0',
        title: "Patrol Sarga's shores",
        need: 'To do: naval dominance 75% in a sea zone off Sarga',
        leftText: '7 months left',
      },
      { id: 'site-yarunai', title: 'Exploring Yarunai', need: null, leftText: '1 month left' },
    ],
  )
  const ongoing = screen.getByTestId('ongoing')
  expect(ongoing.textContent).toContain('Ongoing')
  const rows = screen.getAllByTestId('ongoing-row')
  expect(rows.map((r) => r.textContent)).toEqual([
    "Patrol Sarga's shores7 months leftTo do: naval dominance 75% in a sea zone off Sarga",
    'Exploring Yarunai1 month left',
  ])
  // Before the decisions.
  const panelEl = screen.getByTestId('decisions-panel')
  const order = [...panelEl.querySelectorAll('[data-testid]')].map((e) =>
    e.getAttribute('data-testid'),
  )
  expect(order.indexOf('ongoing')).toBeLessThan(order.indexOf('decision-royal_festival'))
  cleanup()
  panel([festival])
  expect(screen.queryByTestId('ongoing')).toBeNull()
})
