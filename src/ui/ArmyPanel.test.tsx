// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import {
  applyCommand,
  armiesOf,
  declareWar,
  newGame,
  REBELS,
  type Command,
  type GameState,
} from '../sim'
import {
  addArmy,
  addBattle,
  onlyArmies,
  withFinishedResearch,
  withProvince,
} from '../sim/test-rules'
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

function renderPanel(id: string, state: GameState = game) {
  const commands: Command[] = []
  const provinces: string[] = []
  const battles: string[] = []
  let closed = 0
  render(
    <ArmyPanel
      view={armyView(state, content.rules, id, content.text, 'leon')!}
      onCommand={(c) => commands.push(c)}
      onSelectProvince={(key) => provinces.push(key)}
      onSelectBattle={(battle) => battles.push(battle)}
      onClose={() => closed++}
    />,
  )
  return { commands, provinces, battles, closed: () => closed }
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

test('an army in battle links to its battle', () => {
  let g = addArmy(game, content.rules, 'army-90', REBELS, 'leon', ['rebels'])
  g = addBattle(g, [army.id], ['army-90'], { day: 2 })
  const { provinces, battles } = renderPanel(army.id, g)
  const where = screen.getByTestId('army-where')
  expect(where.textContent).toBe('In battle at Leon, day 2')
  fireEvent.click(where)
  expect(battles).toEqual(['battle-1'])
  expect(provinces).toEqual([])
})

test("the rebels' panel shows no costs", () => {
  const g = addArmy(game, content.rules, 'army-90', REBELS, 'leon', ['rebels'])
  renderPanel('army-90', g)
  const panel = screen.getByTestId('army-panel')
  expect(panel.textContent).toContain('Rebels in Leon')
  expect(panel.textContent).not.toContain('Upkeep')
  expect(screen.queryByRole('button', { name: 'See supply-and-attrition' })).toBeNull()
})

test('an army at sea links its voyage line to the Landings article', () => {
  opened = []
  const theirs = armiesOf(game, 'seirone')[0]!
  const moved = { ...theirs, province: 'torvik', regiments: theirs.regiments.slice(0, 3) }
  let g: GameState = {
    ...game,
    military: { ...game.military, armies: { ...game.military.armies, [theirs.id]: moved } },
  }
  const sailed = applyCommand(g, content.rules, 'seirone', {
    type: 'landArmy',
    army: theirs.id,
    to: 'kaskimaa',
  })
  if (!sailed.ok) throw new Error(sailed.refusal.reason)
  g = sailed.state
  renderPanel(theirs.id, g)
  expect(screen.getByTestId('army-where').textContent).toContain('At sea near')
  fireEvent.click(screen.getByRole('button', { name: 'See landings' }))
  expect(opened).toEqual(['landings'])
  // An army ashore has no such link.
  cleanup()
  renderPanel(army.id)
  expect(screen.queryByRole('button', { name: 'See landings' })).toBeNull()
})

test('the supply line is followed by the research that raises it', () => {
  renderPanel(army.id)
  expect(screen.queryByTestId('army-supply-research')).toBeNull()
  cleanup()
  const researched = withFinishedResearch(game, content.rules, 'leon', [
    'training_grounds_1',
    'training_grounds_2',
    'training_grounds_3',
    'logistics',
  ])
  renderPanel(army.id, researched)
  expect(screen.getByTestId('army-supply-research').textContent).toBe(
    'Logistics: Supply limit +25%',
  )
})

test("a fortress siege's research shows under the where line", () => {
  let g = declareWar(newGame(content.rules, 1, 'seirone'), content.rules, 'seirone', 'aidmir')
  g = addArmy(onlyArmies(g, []), content.rules, 'army-77', 'seirone', 'aidmir', ['battle_engines'])
  g = withProvince(g, 'aidmir', { siege: { country: 'seirone', days: 3 } })
  g = withFinishedResearch(g, content.rules, 'aidmir', ['fortification_1'])
  render(
    <ArmyPanel
      view={armyView(g, content.rules, 'army-77', content.text, 'seirone')!}
      onCommand={() => {}}
      onSelectProvince={() => {}}
      onSelectBattle={() => {}}
      onClose={() => {}}
    />,
  )
  expect(screen.getByTestId('army-siege-research').textContent).toBe(
    'Fortification I: Fortress efficiency +15%',
  )
})
