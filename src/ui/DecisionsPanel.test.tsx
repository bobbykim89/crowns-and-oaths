// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Command } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { DecisionsPanel } from './DecisionsPanel'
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

const panel = (rows: DecisionRowView[]) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onClose = vi.fn<() => void>()
  render(<DecisionsPanel rows={rows} onCommand={onCommand} onClose={onClose} />)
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
