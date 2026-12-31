// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { armiesOf, fixed, newGame, ONE, REBELS, type BattleDay } from '../sim'
import { addArmy, addBattle, onlyArmies } from '../sim/test-rules'
import { BattlePanel } from './BattlePanel'
import { battleView } from './battle-view'
import { ContentProvider } from './content-context'
import { WikiLinksProvider } from './wiki-link'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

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

// Leon's Army 1 attacks two regiments of rebels in Leon; one day fought.
const day: BattleDay = {
  roll: 5,
  power: {
    units: fixed(70),
    terrain: fixed(-0.15),
    matchups: 0,
    heritage: 0,
    morale: 0,
    landing: 0,
    archers: 0,
    trait: 0,
    research: 0,
    faction: 0,
    fortress: 0,
    food: 0,
    equipment: 0,
    coalShort: false,
    commander: ONE,
    dice: fixed(1.15),
    total: fixed(68.4),
  },
  lost: fixed(600),
  moraleLost: fixed(1.5),
  moraleExtra: fixed(0.5),
}
let game = newGame(content.rules, 1, 'leon')
const mine = armiesOf(game, 'leon')[0]!.id
game = addArmy(game, content.rules, 'army-90', REBELS, 'leon', ['rebels', 'rebels'])
game = onlyArmies(game, [mine, 'army-90'])
game = addBattle(game, [mine], ['army-90'], { day: 1, last: { attacker: day, defender: day } })
const view = battleView(game, content.rules, 'battle-1', content.text)!

function renderPanel() {
  const armies: string[] = []
  const provinces: string[] = []
  let closed = 0
  render(
    <BattlePanel
      view={view}
      onSelectArmy={(id) => armies.push(id)}
      onSelectProvince={(key) => provinces.push(key)}
      onClose={() => closed++}
    />,
  )
  return { armies, provinces, closed: () => closed }
}

test('the battle panel shows both sides and links each army', () => {
  opened = []
  const { armies, provinces, closed } = renderPanel()
  const panel = screen.getByTestId('battle-panel')
  expect(panel.textContent).toContain('Battle of Leon')
  expect(panel.textContent).toContain('Day 1')
  const attacker = screen.getByTestId('battle-attacker')
  expect(attacker.textContent).toContain('Attacking')
  expect(attacker.textContent).toContain('Leon')
  expect(attacker.textContent).toContain('15,000')
  expect(attacker.textContent).toContain('Lost 600 today, 0 in all')
  expect(attacker.textContent).toContain('Rolled 5: ×1.15')
  expect(attacker.textContent).toContain('No commander')
  const defender = screen.getByTestId('battle-defender')
  expect(defender.textContent).toContain('Defending')
  expect(defender.textContent).toContain('Rebels')
  fireEvent.click(screen.getByRole('button', { name: 'Army 1 of Leon' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rebels in Leon' }))
  expect(armies).toEqual([mine, 'army-90'])
  fireEvent.click(screen.getByRole('button', { name: 'Leon' }))
  expect(provinces).toEqual(['leon'])
  fireEvent.click(screen.getByRole('button', { name: 'See battles' }))
  fireEvent.click(screen.getAllByRole('button', { name: 'See morale' })[0]!)
  expect(opened).toEqual(['battles', 'morale'])
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})

test("each side lists its power's factors on the panel", () => {
  renderPanel()
  const [attacker] = screen.getAllByTestId('battle-power-lines')
  const lines = [...attacker!.querySelectorAll('li')].map((li) => li.textContent)
  expect(lines).toEqual(['Units 70', 'Terrain -15%', 'Dice ×1.15', '= 68.4'])
})

test('before the first day no power lines show', () => {
  const fresh = addBattle(
    onlyArmies(
      addArmy(newGame(content.rules, 1, 'leon'), content.rules, 'army-90', REBELS, 'leon', [
        'rebels',
      ]),
      [mine, 'army-90'],
    ),
    [mine],
    ['army-90'],
  )
  render(
    <BattlePanel
      view={battleView(fresh, content.rules, 'battle-1', content.text)!}
      onSelectArmy={() => {}}
      onSelectProvince={() => {}}
      onClose={() => {}}
    />,
  )
  expect(screen.queryAllByTestId('battle-power-lines')).toEqual([])
})

test('the morale lost today shows its causes in a tooltip', () => {
  vi.useFakeTimers()
  renderPanel()
  fireEvent.pointerEnter(screen.getAllByText('Lost 1.5 morale today')[0]!)
  act(() => vi.advanceTimersByTime(300))
  const tip = screen.getByTestId('tooltip')
  expect(tip.textContent).toContain("The enemy's power ÷ ours: 1")
  expect(tip.textContent).toContain('Enemy artillery, battlemages and shock: 0.5')
})

test('a side fighting at a landing penalty links its power to the Landings article', () => {
  opened = []
  const landed = addBattle(game, [mine], ['army-90'], {
    day: 1,
    last: { attacker: { ...day, power: { ...day.power, landing: fixed(-0.5) } }, defender: day },
  })
  render(
    <BattlePanel
      view={battleView(landed, content.rules, 'battle-1', content.text)!}
      onSelectArmy={() => {}}
      onSelectProvince={() => {}}
      onClose={() => {}}
    />,
  )
  const links = screen.getAllByRole('button', { name: 'See landings' })
  expect(links).toHaveLength(1)
  expect(screen.getByTestId('battle-attacker').contains(links[0]!)).toBe(true)
  fireEvent.click(links[0]!)
  expect(opened).toEqual(['landings'])
})
