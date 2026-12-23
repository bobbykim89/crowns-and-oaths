// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { newGame, type Command } from '../sim'
import { withClaim, withWar } from '../sim/test-rules'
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

test('Justify claim and Declare war show with their tooltips and send their commands', () => {
  const { commands } = renderPanel('aidmir')
  const justify = screen.getByTestId('diplomacy-justify-claim')
  expect(justify.textContent).toBe('Justify a claim')
  expect(justify.title.split('\n')[0]).toBe('Costs 60 gold')
  fireEvent.click(justify)
  const declare = screen.getByTestId('diplomacy-declare-war')
  expect(declare.textContent).toBe('Declare war')
  expect(declare.title).toContain('No claim: -20 stability target until peace')
  fireEvent.click(declare)
  expect(commands).toEqual([
    { type: 'justifyClaim', target: 'aidmir' },
    { type: 'declareWar', target: 'aidmir' },
  ])
  // No claim yet: no claim line.
  expect(screen.queryByTestId('diplomacy-claim')).toBeNull()
})

test("the selected country's claim shows under its relationship", () => {
  const claimed = withClaim(game, 'seirone', 'aidmir', game.day + 1000)
  render(
    <DiplomacyPanel
      view={diplomacyView(claimed, content.rules, 'seirone', content.text, 'aidmir')}
      onSelect={() => {}}
      onCommand={() => {}}
      onClose={() => {}}
    />,
  )
  expect(screen.getByTestId('diplomacy-claim').textContent).toMatch(/^Claim until /)
  expect(screen.getByTestId('diplomacy-claim').querySelector('.wiki-link')!.textContent).toBe(
    'See claims',
  )
})

test("the selected country's wars and truces show under its relationship", () => {
  let g = withWar(game, ['mercia'], ['aidmir'])
  g = { ...g, war: { ...g.war, truces: [{ a: 'leon', b: 'mercia', until: g.day + 100 }] } }
  const shown = diplomacyView(g, content.rules, 'seirone', content.text, 'mercia').selected!
  render(
    <DiplomacyPanel
      view={diplomacyView(g, content.rules, 'seirone', content.text, 'mercia')}
      onSelect={() => {}}
      onCommand={() => {}}
      onClose={() => {}}
    />,
  )
  expect(screen.getAllByTestId('diplomacy-war').map((p) => p.textContent)).toEqual(shown.wars)
  expect(screen.getAllByTestId('diplomacy-truce').map((p) => p.textContent)).toEqual(shown.truces)
})

test("the selected country's heritage shows after its relationship; none without one", () => {
  renderPanel('mercia')
  const section = screen.getByTestId('diplomacy-heritage')
  expect(section.textContent).toContain('Island Nation')
  expect(section.textContent).toContain("Ships' gold and goods -10%")
  cleanup()
  renderPanel('ipiron')
  expect(screen.queryByTestId('diplomacy-heritage')).toBeNull()
})

test('Insult sits beside Improve and Damage, and beside Stop while one runs; the insulted line shows', () => {
  const { commands } = renderPanel('leon')
  const ids = screen.getAllByRole('button').map((b) => b.getAttribute('data-testid'))
  expect(ids.indexOf('diplomacy-insult')).toBe(ids.indexOf('diplomacy-damage') + 1)
  fireEvent.click(screen.getByTestId('diplomacy-insult'))
  expect(commands).toEqual([{ type: 'insult', target: 'leon' }])
  cleanup()
  const running = {
    ...game,
    diplomacy: {
      ...game.diplomacy,
      actions: [{ from: 'seirone', to: 'leon', kind: 'improve' as const }],
      insults: [{ from: 'seirone', to: 'leon', day: game.day }],
    },
  }
  render(
    <DiplomacyPanel
      view={diplomacyView(running, content.rules, 'seirone', content.text, 'leon')}
      onSelect={() => {}}
      onCommand={() => {}}
      onClose={() => {}}
    />,
  )
  const after = screen.getAllByRole('button').map((b) => b.getAttribute('data-testid'))
  expect(after.indexOf('diplomacy-insult')).toBe(after.indexOf('diplomacy-stop') + 1)
  expect(screen.getByTestId('diplomacy-insulted').textContent).toMatch(
    /^Insulted: they can't make up until /,
  )
})
