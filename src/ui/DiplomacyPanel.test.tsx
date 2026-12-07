// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { newGame, type Command } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { DiplomacyPanel } from './DiplomacyPanel'
import { diplomacyView } from './diplomacy-view'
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

const game = newGame(content.rules, 1, 'seirone')
const view = (selected: string | null) =>
  diplomacyView(game, content.rules, 'seirone', content.text, selected)

function renderPanel(selected: string | null) {
  const picked: string[] = []
  const commands: Command[] = []
  let closed = 0
  render(
    <DiplomacyPanel
      view={view(selected)}
      onSelect={(country) => picked.push(country)}
      onCommand={(command) => commands.push(command)}
      onClose={() => closed++}
    />,
  )
  return { picked, commands, closed: () => closed }
}

test('clicking a row selects the country', () => {
  const { picked } = renderPanel(null)
  expect(screen.getByTestId('diplomacy-power').textContent).toBe('50/100 (+0.6 a day)')
  const leon = screen.getByTestId('diplomacy-row-leon')
  expect(leon.textContent).toContain('Leon')
  expect(leon.textContent).toContain('70')
  expect(screen.getByTestId('diplomacy-row-dagoria').textContent).toContain('Embassy · Federation')
  expect(screen.queryByTestId('diplomacy-detail')).toBeNull()
  fireEvent.click(leon)
  expect(picked).toEqual(['leon'])
})

test('an action button sends its command; a greyed one is disabled with its reason', () => {
  const { commands, closed } = renderPanel('leon')
  expect(screen.getByTestId('diplomacy-relation').textContent).toBe('Relationship 70 (baseline 70)')
  fireEvent.click(screen.getByTestId('diplomacy-improve'))
  expect(commands).toEqual([{ type: 'relationAction', target: 'leon', action: 'improve' }])
  const embargo = screen.getByTestId('diplomacy-embargo')
  expect(embargo.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(embargo)
  expect(commands).toHaveLength(1)
  expect(screen.getByTestId('diplomacy-detail').textContent).toContain(
    'Relationship must be below 30',
  )
  // A proposal shows its verdict beside it.
  expect(screen.getByTestId('diplomacy-detail').textContent).toContain('Will accept (+30)')
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})
