// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { applyCommand, fleetsOf, newGame, type Command, type GameState } from '../sim'
import { withFinishedResearch } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { NavyPanel } from './NavyPanel'
import { navyPanelView } from './navy-view'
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

const player = 'seirone'
const game = newGame(content.rules, 1, player)
const fleet = fleetsOf(game, player)[0]!

function renderPanel(state: GameState = game) {
  const commands: Command[] = []
  const fleets: string[] = []
  render(
    <NavyPanel
      view={navyPanelView(state, content.rules, content.text, player)}
      onCommand={(c) => commands.push(c)}
      onSelectFleet={(id) => fleets.push(id)}
      onClose={() => {}}
    />,
  )
  return { commands, fleets }
}

test('the Navy panel lists the merchant fleet and the fleets; clicking a fleet selects it', () => {
  const { fleets } = renderPanel()
  expect(screen.getByTestId('navy-merchant').textContent).toContain(
    'Cargo 4: no sea route needs it',
  )
  expect(screen.getByTestId('navy-merchant').textContent).toContain('Caravels 4 · Carracks 0')
  fireEvent.click(screen.getByTestId(`navy-fleet-${fleet.id}`))
  expect(fleets).toEqual([fleet.id])
  expect(screen.getByTestId('navy-panel').querySelectorAll('h3 .wiki-link').length).toBeGreaterThan(
    2,
  )
})

test('the Navy panel hires, assigns and dismisses admirals, and lists what is building', () => {
  const first = renderPanel()
  const candidate = game.navy.admiralCandidates[player]![0]!
  fireEvent.click(screen.getByTestId(`navy-hire-${candidate.id}`))
  expect(first.commands).toEqual([{ type: 'hireAdmiral', candidate: candidate.id }])
  cleanup()
  const hired = applyCommand(game, content.rules, player, {
    type: 'hireAdmiral',
    candidate: candidate.id,
  })
  if (!hired.ok) throw new Error(hired.refusal.reason)
  let state = hired.state
  const built = applyCommand(state, content.rules, player, {
    type: 'buildShip',
    province: 'torvik',
    ship: 'caravel',
  })
  if (built.ok) state = built.state
  const { commands } = renderPanel(state)
  const admiral = state.navy.admirals[player]![0]!
  fireEvent.change(screen.getByTestId(`navy-assign-${admiral.id}`), {
    target: { value: fleet.id },
  })
  fireEvent.click(screen.getByTestId(`navy-dismiss-${admiral.id}`))
  expect(commands).toEqual([
    { type: 'assignAdmiral', admiral: admiral.id, fleet: fleet.id },
    { type: 'dismissAdmiral', admiral: admiral.id },
  ])
  expect(screen.getByTestId('navy-panel').textContent).toMatch(/Torvik: Caravel, \d+ days/)
})

test('the Navy panel lists operations with their fleets and ends one', () => {
  const act = (state: GameState, command: Command) => {
    const r = applyCommand(state, content.rules, player, command)
    if (!r.ok) throw new Error(r.refusal.reason)
    return r.state
  }
  const zone = (key: string) => content.text.t(`province.${key}.name`)
  let g = act(game, { type: 'splitFleet', fleet: fleet.id })
  const second = fleetsOf(g, player).find((f) => f.id !== fleet.id)!
  g = act(g, { type: 'startPatrol', fleet: fleet.id, zones: [fleet.place] })
  const op = g.navy.duties[fleet.id]!.operation
  g = act(g, { type: 'joinOperation', fleet: second.id, operation: op })
  expect(navyPanelView(g, content.rules, content.text, player).operations).toEqual([
    {
      id: op,
      label: `Patrol: ${zone(fleet.place)}`,
      fleets: `Fleet ${fleet.number}, Fleet ${second.number}`,
      note: null,
    },
  ])
  const { commands } = renderPanel(g)
  expect(screen.getByTestId(`navy-operation-${op}`).textContent).toContain(
    `Patrol: ${zone(fleet.place)}`,
  )
  fireEvent.click(screen.getByTestId(`navy-operation-end-${op}`))
  expect(commands).toEqual([{ type: 'endOperation', operation: op }])
  // No operations: the section says so.
  renderPanel()
  expect(screen.getAllByTestId('navy-operations').at(-1)!.textContent).toContain('No operations')
})

test("the costs name the research in the warships' upkeep", () => {
  renderPanel()
  expect(screen.queryByTestId('navy-costs-research')).toBeNull()
  cleanup()
  renderPanel(withFinishedResearch(game, content.rules, player, ['gunpowder_weapons']))
  expect(screen.getByTestId('navy-costs-research').textContent).toBe(
    'Gunpowder Weapons: Warship upkeep +25%',
  )
})
