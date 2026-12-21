// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { applyCommand, fleetsOf, newGame, type Command, type GameState } from '../sim'
import { addFleet, withFinishedResearch } from '../sim/test-rules'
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
  const picks: string[] = []
  let closed = 0
  render(
    <FleetPanel
      view={fleetView(state, content.rules, id, content.text, 'seirone')!}
      onCommand={(c) => commands.push(c)}
      onPick={(kind) => picks.push(kind)}
      onSelectPlace={(key) => places.push(key)}
      onSelectBattle={() => {}}
      onClose={() => closed++}
    />,
  )
  return { commands, places, picks, closed: () => closed }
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
  // Split opens the list of ships rather than splitting.
  fireEvent.click(screen.getByTestId('fleet-split'))
  expect(commands).toEqual([])
  expect(screen.getByTestId('fleet-split-list')).toBeTruthy()
  const merge = screen.getByTestId('fleet-merge')
  expect(merge.getAttribute('aria-disabled')).toBe('true')
  expect(merge.getAttribute('title')).toBe('No other idle fleet here to merge')
  fireEvent.click(merge)
  fireEvent.click(screen.getByTestId('fleet-stop'))
  fireEvent.click(screen.getByTestId('fleet-setHome'))
  expect(commands).toHaveLength(0)
  fireEvent.click(screen.getByTestId('fleet-where'))
  expect(places).toEqual([fleet.place])
  fireEvent.click(panel.querySelector('.wiki-link')!)
  expect(opened[0]).toBe('fleets')
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})

test('Split opens the ship list; Split selected sends the ticks, Split in half sends none', () => {
  const { commands } = renderPanel(fleet.id)
  expect(screen.queryByTestId('fleet-split-list')).toBeNull()
  fireEvent.click(screen.getByTestId('fleet-split'))
  const list = screen.getByTestId('fleet-split-list')
  expect(list.querySelectorAll('li')).toHaveLength(fleet.ships.length)
  const [first, , third] = fleet.ships
  const row = screen.getByTestId(`fleet-split-${first!.id}`)
  expect(row.textContent).toBe('Caravel · Hull 20 / 20')
  fireEvent.click(screen.getByTestId(`fleet-split-${third!.id}`))
  fireEvent.click(row)
  expect(row.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByTestId('fleet-split-selected'))
  fireEvent.click(screen.getByTestId('fleet-split-half'))
  expect(commands).toEqual([
    { type: 'splitFleet', fleet: fleet.id, ships: [first!.id, third!.id] },
    { type: 'splitFleet', fleet: fleet.id },
  ])
  fireEvent.click(screen.getByTestId('fleet-split'))
  expect(screen.queryByTestId('fleet-split-list')).toBeNull()
})

test('Split selected is greyed with no ships or all ships ticked', () => {
  const { commands } = renderPanel(fleet.id)
  fireEvent.click(screen.getByTestId('fleet-split'))
  const selected = screen.getByTestId('fleet-split-selected')
  expect(selected.title).toBe('Tick at least one ship')
  for (const ship of fleet.ships) fireEvent.click(screen.getByTestId(`fleet-split-${ship.id}`))
  expect(selected.getAttribute('aria-disabled')).toBe('true')
  expect(selected.title).toBe('Leave at least one ship')
  fireEvent.click(selected)
  expect(commands).toEqual([])
})

test('Split off deep-water ships sends deepWater and greys when all ships are one kind', () => {
  // Seirone's caravels and galley.
  const { commands } = renderPanel(fleet.id)
  fireEvent.click(screen.getByTestId('fleet-split'))
  fireEvent.click(screen.getByTestId('fleet-split-deep'))
  expect(commands).toEqual([{ type: 'splitFleet', fleet: fleet.id, deepWater: true }])
  cleanup()
  const deepOnly = addFleet(
    game,
    content.rules,
    'fleet-900',
    'seirone',
    'torvik',
    ['caravel', 'carrack'],
    'torvik',
  )
  const again = renderPanel('fleet-900', deepOnly)
  fireEvent.click(screen.getByTestId('fleet-split'))
  const deep = screen.getByTestId('fleet-split-deep')
  expect(deep.getAttribute('aria-disabled')).toBe('true')
  expect(deep.title).toBe('Its ships all sail the same waters')
  fireEvent.click(deep)
  expect(again.commands).toEqual([])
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

test('each ship type can be decommissioned (or a galley scrapped) in port, its most damaged ship first', () => {
  // At sea: greyed with why.
  renderPanel(fleet.id)
  const atSea = screen.getByTestId('fleet-decommission-caravel')
  expect(atSea.getAttribute('aria-disabled')).toBe('true')
  expect(atSea.getAttribute('title')).toContain('The fleet is not in port')
  cleanup()
  // Docked at Torvik with one caravel damaged.
  const caravels = fleet.ships.filter((s) => s.type === 'caravel')
  const damaged = caravels[1]!
  const docked: GameState = {
    ...game,
    navy: {
      ...game.navy,
      fleets: {
        ...game.navy.fleets,
        [fleet.id]: {
          ...fleet,
          place: 'torvik',
          docked: true,
          ships: fleet.ships.map((s) => (s.id === damaged.id ? { ...s, hull: s.hull / 2 } : s)),
        },
      },
    },
  }
  const { commands } = renderPanel(fleet.id, docked)
  expect(screen.queryByTestId('fleet-scrap-caravel')).toBeNull()
  expect(screen.queryByTestId('fleet-decommission-galley')).toBeNull()
  fireEvent.click(screen.getByTestId('fleet-decommission-caravel'))
  const galley = fleet.ships.find((s) => s.type === 'galley')!
  fireEvent.click(screen.getByTestId('fleet-scrap-galley'))
  expect(commands).toEqual([
    { type: 'decommissionShip', fleet: fleet.id, ship: damaged.id },
    { type: 'scrapShip', fleet: fleet.id, ship: galley.id },
  ])
})

test('the Operation menu opens; patrol starts picking, a convoy orders at once, raid is greyed with why', () => {
  const opened = applyCommand(game, content.rules, 'seirone', {
    type: 'openRoute',
    partner: 'dagoria',
    good: 'food',
    direction: 'sell',
  })
  if (!opened.ok) throw new Error(opened.refusal.reason)
  const { commands, picks } = renderPanel(fleet.id, opened.state)
  expect(screen.queryByTestId('fleet-op-patrol')).toBeNull()
  fireEvent.click(screen.getByTestId('fleet-operation'))
  fireEvent.click(screen.getByTestId('fleet-op-patrol'))
  expect(picks).toEqual(['patrol'])
  // Choosing closes the menu.
  expect(screen.queryByTestId('fleet-op-patrol')).toBeNull()
  fireEvent.click(screen.getByTestId('fleet-operation'))
  const raid = screen.getByTestId('fleet-op-raid')
  expect(raid.getAttribute('aria-disabled')).toBe('true')
  expect(raid.getAttribute('title')).toBe('Not at war')
  fireEvent.click(screen.getByTestId('fleet-op-convoy:route-1'))
  expect(commands).toEqual([{ type: 'startConvoy', fleet: fleet.id, route: 'route-1' }])
})

test("another country's fleet has no Operation menu", () => {
  renderPanel(fleetsOf(game, 'dagoria')[0]!.id)
  expect(screen.queryByTestId('fleet-operation')).toBeNull()
})

test("the fleet's operation links to the Operations article", () => {
  opened = []
  const patrolling = applyCommand(game, content.rules, 'seirone', {
    type: 'startPatrol',
    fleet: fleet.id,
    zones: [fleet.place],
  })
  if (!patrolling.ok) throw new Error(patrolling.refusal.reason)
  renderPanel(fleet.id, patrolling.state)
  const line = screen.getByTestId('fleet-operation-line')
  expect(line.textContent).toContain('Patrol: Grey Reach')
  fireEvent.click(line.querySelector('.wiki-link')!)
  expect(opened).toEqual(['operations'])
})

test('the Landing support item picks a zone and links the Landings article', () => {
  opened = []
  const { picks } = renderPanel(fleet.id)
  fireEvent.click(screen.getByTestId('fleet-operation'))
  fireEvent.click(screen.getByRole('button', { name: 'See landings' }))
  expect(opened).toEqual(['landings'])
  fireEvent.click(screen.getByTestId('fleet-op-support'))
  expect(picks).toEqual(['support'])
})

test("the fleet's costs name the research in its upkeep", () => {
  renderPanel(fleet.id, withFinishedResearch(game, content.rules, 'seirone', ['gunpowder_weapons']))
  expect(screen.getByTestId('fleet-costs-research').textContent).toBe(
    'Gunpowder Weapons: Warship upkeep +25%',
  )
})

test('the leader line opens the list and a row sends its command', () => {
  const adm = { id: 'adm-b', given: 'mira', family: 'venn', offense: 2, defense: 1, born: 0 }
  const state = { ...game, navy: { ...game.navy, admirals: { seirone: [adm] } } }
  const { commands } = renderPanel(fleet.id, state)
  const line = screen.getByTestId('fleet-admiral')
  expect(line.textContent).toBe('No admiral')
  fireEvent.click(line)
  expect(screen.getByTestId('fleet-admirals').textContent).toContain('Idle')
  expect(screen.getByTestId('fleet-admiral-none').getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByTestId('fleet-admiral-none'))
  fireEvent.click(screen.getByTestId('fleet-admiral-adm-b'))
  expect(commands).toEqual([{ type: 'assignAdmiral', admiral: 'adm-b', fleet: fleet.id }])
  fireEvent.click(line)
  expect(screen.queryByTestId('fleet-admirals')).toBeNull()
  cleanup()
  renderPanel(fleetsOf(game, 'leon')[0]!.id, state)
  expect(screen.queryByTestId('fleet-admiral')).toBeNull()
})

test("the fleet panel shows attack and defense with their lines, and each ship type's stats", () => {
  renderPanel(fleet.id)
  const view = fleetView(game, content.rules, fleet.id, content.text, 'seirone')!
  const strength = screen.getByTestId('fleet-strength')
  expect(strength.textContent).toContain(view.strength.attack.text)
  expect(strength.textContent).toContain(view.strength.defense.text)
  expect(strength.textContent).toContain(view.strength.attack.lines[0]!)
  expect(screen.getByTestId('fleet-panel').textContent).toContain(view.ships[0]!.statsText)
})
