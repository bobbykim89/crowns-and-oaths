// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import {
  applyCommand,
  armiesOf,
  declareWar,
  fixed,
  newGame,
  type Command,
  type GameState,
} from '../sim'
import { withPower, withRelation, withWar } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { MilitaryPanel } from './MilitaryPanel'
import { militaryPanelView } from './military-view'
import { WikiLinksProvider } from './wiki-link'

afterEach(cleanup)

const content = await loadBaseContent()
const { rules, text } = content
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
  g = act(g, { type: 'hireCommander', candidate: g.military.candidates[player]![0]!.id })
  return act(g, { type: 'hireMercenary', unit: 'dagorian_nomads' })
}

function renderPanel(game: GameState) {
  const commands: Command[] = []
  const armies: string[] = []
  let closed = 0
  const peaceWars: string[] = []
  render(
    <MilitaryPanel
      view={militaryPanelView(game, rules, player, text)}
      onCommand={(c) => commands.push(c)}
      onSelectArmy={(id) => armies.push(id)}
      onMakePeace={(war) => peaceWars.push(war)}
      onClose={() => closed++}
    />,
  )
  return { commands, armies, closed: () => closed, peace: () => peaceWars.length, peaceWars }
}

test('the Military panel has its sections in order and gives every order', () => {
  const g = setup()
  const { commands, armies, closed } = renderPanel(g)
  const headings = [...screen.getByTestId('military-panel').querySelectorAll('h3')].map((h) =>
    h.firstChild!.textContent!.trim(),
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

  const candidate = g.military.candidates[player]![0]!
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

  expect(screen.getByTestId('military-costs').textContent).toMatch(
    /Upkeep and salaries [\d.]+ gold a month/,
  )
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

test('a training row names its province; Cancel takes back one regiment', () => {
  const roster = rules.military.rosters[rules.military.countryRoster[player]!]!
  // The first standing unit that isn't a mercenary: base units wait for a war.
  const unit = roster.find((id) => {
    const u = rules.military.units.find((x) => x.id === id)
    return u?.mercenary === null && u.class !== 'base'
  })!
  let g = setup()
  g = act(g, { type: 'recruit', province: 'seirone', unit })
  g = act(g, { type: 'recruit', province: 'seirone', unit })
  const { commands } = renderPanel(g)
  const first = g.military.training[0]!
  const row = screen.getByTestId(`military-cancel-${first.id}`).closest('li')!
  expect(row.textContent).toMatch(/^Seirone: .+ ×2, \d+ days/)
  const cancel = screen.getByTestId(`military-cancel-${first.id}`)
  expect(cancel.getAttribute('title')).toBe("Cancel one regiment's training and get its cost back")
  fireEvent.click(cancel)
  expect(commands).toEqual([{ type: 'cancelTraining', training: first.id }])
})

test('each section links to its wiki article', () => {
  opened = []
  renderPanel(setup())
  for (const article of [
    'armies',
    'recruiting',
    'commanders',
    'mercenaries',
    'supply-and-attrition',
  ]) {
    fireEvent.click(screen.getByRole('button', { name: `See ${article}` }))
  }
  expect(opened).toEqual([
    'armies',
    'recruiting',
    'commanders',
    'mercenaries',
    'supply-and-attrition',
  ])
})

test('the war section shows the sides and points, and Make peace opens the dialog', () => {
  let g = withPower(withRelation(setup(), player, 'aidmir', 20), player, 100)
  g = declareWar(g, rules, player, 'aidmir')
  const early = renderPanel(g)
  const headings = [...screen.getByTestId('military-panel').querySelectorAll('h3')].map((h) =>
    h.firstChild!.textContent!.trim(),
  )
  expect(headings[0]).toBe('War')
  const war = screen.getByTestId('military-war')
  expect(war.textContent).toContain(`${text.t('country.seirone.name')}`)
  expect(screen.getByTestId('military-war-points').textContent).toBe('War points 0')
  expect(screen.getByTestId('military-war-points').title.split('\n')).toEqual([
    'Occupied provinces 0',
    'Battles 0',
    'Total 0',
  ])
  expect(screen.getByTestId('military-war-support').textContent).toBe(
    `War support: ${text.t('country.seirone.name')} 100 · ${text.t('country.aidmir.name')} 100`,
  )
  // White peace is always possible: the dialog opens at any points.
  const make = screen.getByTestId('military-make-peace')
  expect(make.getAttribute('aria-disabled')).not.toBe('true')
  fireEvent.click(make)
  expect(early.peace()).toBe(1)
  fireEvent.click(war.querySelector('.wiki-link')!)
  expect(opened.at(-1)).toBe('war')
  // At peace: no war section.
  cleanup()
  renderPanel(setup())
  expect(screen.queryByTestId('military-war')).toBeNull()
})

test('picking in the Leads dropdown lets go of the keyboard, so a key typed next does not change it', () => {
  const g = setup()
  renderPanel(g)
  const commander = g.military.commanders[player]![0]!
  const select = screen.getByTestId(`military-assign-${commander.id}`) as HTMLSelectElement
  select.focus()
  expect(document.activeElement).toBe(select)
  fireEvent.change(select, { target: { value: armiesOf(g, player)[0]!.id } })
  expect(document.activeElement).not.toBe(select)
})

test('each war has its row: Make peace opens its own dialog, Separate peace leaves the war', () => {
  // Seirone leads a war on Aidmir and fights beside Mercia against Eccitia.
  let g = withPower(withRelation(setup(), player, 'aidmir', 20), player, 100)
  g = declareWar(g, rules, player, 'aidmir')
  g = withWar(g, ['mercia', player], ['eccitia'])
  const [led, joined] = g.war.wars
  const { commands, peaceWars } = renderPanel(g)
  const ledRow = screen.getByTestId(`military-war-${led!.id}`)
  fireEvent.click(ledRow.querySelector('[data-testid="military-make-peace"]')!)
  expect(peaceWars).toEqual([led!.id])
  const joinedRow = screen.getByTestId(`military-war-${joined!.id}`)
  expect(joinedRow.querySelector('[data-testid="military-make-peace"]')).toBeNull()
  fireEvent.click(joinedRow.querySelector('[data-testid="military-separate-peace"]')!)
  expect(commands).toContainEqual({ type: 'separatePeace', war: joined!.id })
})
