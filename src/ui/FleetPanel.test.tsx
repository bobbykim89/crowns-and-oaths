// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { fleetsOf, newGame, type Command, type GameState } from '../sim'
import { addFleet } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { FleetPanel } from './FleetPanel'
import { fleetView } from './fleet-view'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
let opened: string[] = []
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

const game = newGame(content.rules, 1, 'seirone')
const fleet = fleetsOf(game, 'seirone')[0]!

function renderPanel(id: string, state: GameState = game) {
  const commands: Command[] = []
  const places: string[] = []
  let closed = 0
  render(
    <FleetPanel
      view={fleetView(state, content.rules, id, content.text, 'seirone')!}
      onCommand={(c) => commands.push(c)}
      onSelectPlace={(key) => places.push(key)}
      onSelectBattle={() => {}}
      onClose={() => closed++}
    />,
  )
  return { commands, places, closed: () => closed }
}

test('the fleet panel shows the fleet and gives its orders; a greyed one says why', () => {
  opened = []
  const { commands, places, closed } = renderPanel(fleet.id)
  const panel = screen.getByTestId('fleet-panel')
  expect(panel.textContent).toContain('Fleet 1 of Seirone')
  expect(panel.textContent).toContain('Hull 85 / 85')
  expect(panel.textContent).toContain('Supplies 60 of 60 days')
  expect(panel.textContent).toContain('Caravel ×3 60/60')
  expect(panel.textContent).toContain('Upkeep -1.9 gold, -0.9 food a month')
  fireEvent.click(screen.getByTestId('fleet-split'))
  expect(commands).toEqual([{ type: 'splitFleet', fleet: fleet.id }])
  const merge = screen.getByTestId('fleet-merge')
  expect(merge.getAttribute('aria-disabled')).toBe('true')
  expect(merge.getAttribute('title')).toBe('No other idle fleet here to merge')
  fireEvent.click(merge)
  fireEvent.click(screen.getByTestId('fleet-stop'))
  fireEvent.click(screen.getByTestId('fleet-setHome'))
  expect(commands).toHaveLength(1)
  fireEvent.click(screen.getByTestId('fleet-where'))
  expect(places).toEqual([fleet.place])
  fireEvent.click(panel.querySelector('.wiki-link')!)
  expect(opened[0]).toBe('fleets')
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})

test("another country's fleet shows no orders", () => {
  const leon = fleetsOf(game, 'leon')[0]!
  renderPanel(leon.id)
  expect(screen.queryByTestId('fleet-split')).toBeNull()
})

test('a docked fleet can set its home port', () => {
  const state = addFleet(
    game,
    content.rules,
    'fleet-900',
    'seirone',
    'torvik',
    ['caravel', 'galley'],
    'torvik',
  )
  const { commands } = renderPanel('fleet-900', state)
  fireEvent.click(screen.getByTestId('fleet-setHome'))
  expect(commands).toEqual([{ type: 'setHomePort', fleet: 'fleet-900' }])
})
