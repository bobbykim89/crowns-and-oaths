// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { applyCommand, armiesOf, fixed, newGame, type Command, type GameState } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { MilitaryPanel } from './MilitaryPanel'
import { militaryPanelView } from './military-view'

afterEach(cleanup)

const content = await loadBaseContent()
const { rules, text } = content
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })

const player = 'seirone'

function act(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, player, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

/** Seirone, rich, with a commander hired and a mercenary company on contract. */
function setup(): GameState {
  let g = newGame(rules, 1, player)
  const here = g.countries[player]!
  g = {
    ...g,
    countries: {
      ...g.countries,
      [player]: { ...here, stock: { ...here.stock, gold: fixed(10_000), equipment: fixed(500) } },
    },
  }
  g = act(g, { type: 'hireCommander', candidate: g.military.candidates[0]!.id })
  return act(g, { type: 'hireMercenary', unit: 'dagorian_nomads' })
}

function renderPanel(game: GameState) {
  const commands: Command[] = []
  const armies: string[] = []
  let closed = 0
  render(
    <MilitaryPanel
      view={militaryPanelView(game, rules, player, text)}
      onCommand={(c) => commands.push(c)}
      onSelectArmy={(id) => armies.push(id)}
      onClose={() => closed++}
    />,
  )
  return { commands, armies, closed: () => closed }
}

test('the Military panel has its sections in order and gives every order', () => {
  const g = setup()
  const { commands, armies, closed } = renderPanel(g)
  const headings = [...screen.getByTestId('military-panel').querySelectorAll('h3')].map(
    (h) => h.textContent,
  )
  expect(headings).toEqual(['Armies', 'Training', 'Commanders', 'Mercenaries', 'Costs'])

  const first = armiesOf(g, player)[0]!
  fireEvent.click(screen.getByTestId(`military-army-${first.id}`))
  expect(armies).toEqual([first.id])

  const commander = g.military.commanders[player]![0]!
  fireEvent.change(screen.getByTestId(`military-assign-${commander.id}`), {
    target: { value: first.id },
  })
  expect(commands.at(-1)).toEqual({
    type: 'assignCommander',
    commander: commander.id,
    army: first.id,
  })
  fireEvent.click(screen.getByTestId(`military-dismiss-${commander.id}`))
  expect(commands.at(-1)).toEqual({ type: 'dismissCommander', commander: commander.id })

  const candidate = g.military.candidates[0]!
  fireEvent.click(screen.getByTestId(`military-hire-${candidate.id}`))
  expect(commands.at(-1)).toEqual({ type: 'hireCommander', candidate: candidate.id })

  fireEvent.click(screen.getByTestId('military-mercenary-dagorian_nomads'))
  expect(commands.at(-1)).toEqual({ type: 'hireMercenary', unit: 'dagorian_nomads' })

  const regiment = armiesOf(g, player)
    .flatMap((a) => a.regiments)
    .find((r) => r.mercenary)!
  expect(screen.getByTestId('military-panel').textContent).toContain('360 days left')
  fireEvent.click(screen.getByTestId(`military-extend-${regiment.id}`))
  expect(commands.at(-1)).toEqual({ type: 'extendContract', regiment: regiment.id })

  expect(screen.getByTestId('military-costs').textContent).toMatch(/Upkeep [\d.]+ gold a month/)
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})

test('an assigned commander can be taken off; a greyed mercenary says why', () => {
  let g = setup()
  const first = armiesOf(g, player)[0]!
  const commander = g.military.commanders[player]![0]!
  g = act(g, { type: 'assignCommander', commander: commander.id, army: first.id })
  const here = g.countries[player]!
  g = {
    ...g,
    countries: { ...g.countries, [player]: { ...here, stock: { ...here.stock, gold: 0 } } },
  }
  const { commands } = renderPanel(g)
  const select = screen.getByTestId(`military-assign-${commander.id}`) as HTMLSelectElement
  expect(select.value).toBe(first.id)
  fireEvent.change(select, { target: { value: '' } })
  expect(commands).toEqual([{ type: 'unassignCommander', commander: commander.id }])
  const mercenary = screen.getByTestId('military-mercenary-dagorian_nomads')
  expect(mercenary.getAttribute('aria-disabled')).toBe('true')
  expect(mercenary.getAttribute('title')).toContain('Not enough gold')
})
