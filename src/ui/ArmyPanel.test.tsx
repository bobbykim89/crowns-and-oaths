// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { armiesOf, newGame, type Command } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ArmyPanel } from './ArmyPanel'
import { ContentProvider } from './content-context'
import { armyView } from './military-view'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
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

let opened: string[] = []
const game = newGame(content.rules, 1, 'leon')
const army = armiesOf(game, 'leon')[0]!

function renderPanel(id: string) {
  const commands: Command[] = []
  const provinces: string[] = []
  let closed = 0
  render(
    <ArmyPanel
      view={armyView(game, content.rules, id, content.text, 'leon')!}
      onCommand={(c) => commands.push(c)}
      onSelectProvince={(key) => provinces.push(key)}
      onClose={() => closed++}
    />,
  )
  return { commands, provinces, closed: () => closed }
}

test('the army panel shows the army and gives its orders; a greyed one says why', () => {
  const { commands, provinces, closed } = renderPanel(army.id)
  const panel = screen.getByTestId('army-panel')
  expect(panel.textContent).toContain('Army 1 of Leon')
  expect(panel.textContent).toContain('20,000 / 20,000')
  expect(panel.textContent).toContain('Pikemen ×8')
  fireEvent.click(screen.getByTestId('army-split'))
  expect(commands).toEqual([{ type: 'splitArmy', army: army.id }])
  const merge = screen.getByTestId('army-merge')
  expect(merge.getAttribute('aria-disabled')).toBe('true')
  expect(merge.getAttribute('title')).toBe('No other idle army here to merge')
  fireEvent.click(merge)
  expect(commands).toHaveLength(1)
  fireEvent.click(screen.getByTestId('army-where'))
  expect(provinces).toEqual(['leon'])
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})

test("another country's army shows no orders", () => {
  const theirs = armiesOf(game, 'seirone')[0]!
  renderPanel(theirs.id)
  expect(screen.getByTestId('army-panel').textContent).toContain('of Seirone')
  expect(screen.queryByTestId('army-split')).toBeNull()
  expect(screen.queryByTestId('army-disband')).toBeNull()
})

test('the army panel links its commander, regiments and supply to the wiki', () => {
  opened = []
  renderPanel(army.id)
  for (const article of ['commanders', 'units', 'supply-and-attrition']) {
    fireEvent.click(screen.getByRole('button', { name: `See ${article}` }))
  }
  expect(opened).toEqual(['commanders', 'units', 'supply-and-attrition'])
})
