// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { newGame, type Command } from '../sim'
import { normal, setRevolt, setTaxLevel, testRules, withAdvisor } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { advisorsView } from './advisors-view'
import { ContentProvider } from './content-context'
import { GovernmentPanel } from './GovernmentPanel'
import { governmentView } from './stability-view'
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

const panel = (game = normal(newGame(testRules(), 1))) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onSelectProvince = vi.fn<(key: string) => void>()
  const onClose = vi.fn<() => void>()
  render(
    <GovernmentPanel
      view={governmentView(game, testRules(), 'north', content.text, (k) => `Province ${k}`)}
      advisors={advisorsView(game, testRules(), 'north', content.text)}
      onCommand={onCommand}
      onSelectProvince={onSelectProvince}
      onClose={onClose}
    />,
  )
  return { onCommand, onSelectProvince, onClose }
}

test('the panel shows stability and the tax levels, the current one pressed', () => {
  panel(setTaxLevel(normal(newGame(testRules(), 1)), 'north', 'high'))
  expect(screen.getByTestId('government-panel').querySelector('h2')?.textContent).toBe('Government')
  expect(screen.getByTestId('government-stability').textContent).toContain('Stability 50')
  expect(screen.getByTestId('tax-high').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTestId('tax-moderate').getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByTestId('tax-high').title).toBe('High: tax +20%, stability target -10')
  expect(screen.getByTestId('tax-note').textContent).toBe('High: tax +20%, stability target -10')
})

test('the tax buttons send the command', () => {
  const { onCommand } = panel()
  fireEvent.click(screen.getByTestId('tax-very_high'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'setTaxLevel', level: 'very_high' })
})

test("a revolting province's button selects it", () => {
  const { onSelectProvince } = panel(setRevolt(normal(newGame(testRules(), 1)), 'b'))
  expect(screen.getByText('In revolt · 1')).toBeTruthy()
  fireEvent.click(screen.getByTestId('revolt-b'))
  expect(onSelectProvince).toHaveBeenCalledWith('b')
})

test('with no revolts the list says none', () => {
  panel()
  expect(screen.getByText('In revolt · 0')).toBeTruthy()
  expect(screen.queryByTestId('revolt-b')).toBeNull()
})

test('the close button closes the panel', () => {
  const { onClose } = panel()
  fireEvent.click(screen.getByTitle(/^Close/))
  expect(onClose).toHaveBeenCalled()
})

test('Hire sends the hire command for that candidate', () => {
  const game = normal(newGame(testRules(), 1))
  const chosen = game.countries.north!.candidates.treasury![1]!
  const { onCommand } = panel(game)
  fireEvent.click(screen.getByTestId(`hire-${chosen.id}`))
  expect(onCommand).toHaveBeenCalledWith({ type: 'hireAdvisor', advisor: chosen.id })
})

test('Fire sends the fire command for that post', () => {
  const { onCommand } = panel(withAdvisor(normal(newGame(testRules(), 1)), 'north', 'justice', 2))
  fireEvent.click(screen.getByTestId('fire-justice'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'fireAdvisor', advisorType: 'justice' })
})

test('an empty post says so and lists its candidates', () => {
  panel()
  const post = screen.getByTestId('advisor-post-interior')
  expect(post.textContent).toContain('Chief of interior')
  expect(post.textContent).toContain('— empty —')
  expect(post.querySelectorAll('[data-testid^="hire-"]')).toHaveLength(3)
  expect(screen.queryByTestId('fire-interior')).toBeNull()
})
