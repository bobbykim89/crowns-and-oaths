// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { newGame, type Command } from '../sim'
import { normal, setRevolt, setStock, setTaxLevel, testRules, withAdvisor } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { advisorsView } from './advisors-view'
import { familyView, type FamilyView } from './family-view'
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

const panel = (game = normal(newGame(testRules(), 1)), family: FamilyView | null = null) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onSelectProvince = vi.fn<(key: string) => void>()
  const onClose = vi.fn<() => void>()
  render(
    <GovernmentPanel
      view={governmentView(game, testRules(), 'north', content.text, (k) => `Province ${k}`)}
      advisors={advisorsView(game, testRules(), 'north', content.text)}
      family={family}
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

/** Seirone's family, from the base game: Queen Aldona II, Prince Tadas; Vilius, Rasa and Mindas. */
// Gold for 3 months of tax (a monastery's price), just over the starting 100 since Phase 17c's populations.
const seirone = () =>
  setStock(normal(newGame(content.rules, 1, 'seirone')), 'seirone', 'gold', 1_000_000_000)
const family = (game = seirone()) => familyView(game, content.rules, 'seirone', content.text)!

test('the family section shows the ruler, heir and children', () => {
  const f = family()
  panel(undefined, f)
  expect(screen.getByTestId('family-ruler').textContent).toContain('Queen Aldona II · 44')
  expect(screen.getByTestId('family-ruler').textContent).toContain('House Varena')
  expect(screen.getByTestId('family-spouse').textContent).toBe('Spouse: Prince Tadas · 46')
  expect(screen.getByTestId('family-heir').textContent).toContain('Prince Vilius · 19')
  expect(screen.getByTestId('family-heir').textContent).toContain('(eldest son)')
  for (const child of f.children) {
    expect(screen.getByTestId(`family-child-${child.id}`).textContent).toContain(child.name)
  }
  expect(screen.getByTestId(`plot-abdication-${f.ruler.id}`).textContent).toBe('Abdicate')
  // The family comes first.
  const sections = [...screen.getByTestId('government-panel').querySelectorAll('section')]
  expect(sections[0]!.dataset.testid).toBe('family-section')
})

test('no family, no family section', () => {
  panel()
  expect(screen.queryByTestId('family-section')).toBeNull()
})

test('clicking Monastery sends the plot command for that child', () => {
  const f = family()
  const mindas = f.children.find((c) => c.name === 'Prince Mindas')!
  const { onCommand } = panel(undefined, f)
  fireEvent.click(screen.getByTestId(`plot-monastery-${mindas.id}`))
  expect(onCommand).toHaveBeenCalledWith({ type: 'plot', plot: 'monastery', person: mindas.id })
  fireEvent.click(screen.getByTestId(`name-heir-${mindas.id}`))
  expect(onCommand).toHaveBeenCalledWith({ type: 'nameHeir', person: mindas.id })
})

test("a greyed family button can't be clicked and says why", () => {
  const f = family(setStock(seirone(), 'seirone', 'gold', 0))
  const rasa = f.children[0]!
  const { onCommand } = panel(undefined, f)
  const button = screen.getByTestId(`plot-monastery-${rasa.id}`)
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.title.split('\n').at(-1)).toBe('Not enough gold')
  fireEvent.click(button)
  expect(onCommand).not.toHaveBeenCalled()
})
