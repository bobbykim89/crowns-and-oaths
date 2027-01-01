// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Country, Province } from '../data/content/game-map'
import {
  applyCommand,
  cedeProvince,
  emptyLedger,
  fixed,
  monthsToDays,
  newGame,
  type Command,
  type GameState,
} from '../sim'
import {
  normal,
  runDays,
  setRevolt,
  setStock,
  testRules,
  withBuildings,
  withFinishedResearch,
  withProvince,
  withJobs,
  withLastMonth,
  withStaffed,
} from '../sim/test-rules'
import { ProvincePanel } from './ProvincePanel'
import type { ProvinceTab } from './ui-state'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { provinceEconomyView } from './economy-view'
import { colonyView } from './colony-view'
import { recruitOptions } from './military-view'
import { militaryPortView, shipyardView } from './navy-view'
import { WikiLinksProvider } from './wiki-link'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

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
const economyOf = (key: string) =>
  provinceEconomyView(normal(newGame(testRules(), 1)), testRules(), key, content.text, 'north')

const countries: Country[] = [
  { id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true, stars: 1, capital: null },
]
const land: Province = {
  id: 16,
  key: 'lisco',
  name: 'Lisco',
  kind: 'land',
  terrain: 'plains',
  features: [],
  region: 'aravell',
  luxury: null,
  owner: 'A',
  pieces: [],
  neighbors: [],
  center: [0, 0],
}

test('the province panel shows name, ID, terrain and owner', () => {
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={null}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Lisco' })).toBeTruthy()
  expect(screen.getByText('ID 16')).toBeTruthy()
  expect(screen.getByText('Terrain: Plains')).toBeTruthy()
  expect(screen.getByText('Owner: Test Realm A')).toBeTruthy()
})

test("a foreign province shows its owner's relationship and a link to the Diplomacy panel", () => {
  let opened = 0
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={null}
      foreign={{ relation: 'Relationship 70', onOpenDiplomacy: () => opened++ }}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByText('Relationship 70')).toBeTruthy()
  fireEvent.click(screen.getByTestId('province-diplomacy'))
  expect(opened).toBe(1)
})

test('a land province shows its region and features', () => {
  const river: Province = { ...land, features: ['river', 'shore'] }
  render(
    <ProvincePanel
      province={river}
      owner={river.owner}
      countries={countries}
      economy={null}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByText('Region: Aravell')).toBeTruthy()
  expect(screen.getByText('Features: River, Shore')).toBeTruthy()
})

test('a land province with no features shows no features line', () => {
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={null}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.queryByText(/^Features:/)).toBeNull()
})

test('wasteland shows only its name, ID and Wasteland', () => {
  const waste: Province = {
    ...land,
    kind: 'wasteland',
    terrain: 'mountains',
    owner: null,
    region: null,
    luxury: null,
  }
  const { container } = render(
    <ProvincePanel
      province={waste}
      owner={waste.owner}
      countries={countries}
      economy={null}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByText('Wasteland')).toBeTruthy()
  expect([...container.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
    'ID 16',
    'Wasteland',
  ])
})

test('a sea zone says Sea zone', () => {
  const sea: Province = {
    ...land,
    id: 41,
    key: 'orlen_sea',
    name: 'Orlen Sea',
    kind: 'sea',
    terrain: 'sea',
    owner: null,
  }
  render(
    <ProvincePanel
      province={sea}
      owner={sea.owner}
      countries={countries}
      economy={null}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByText('Sea zone')).toBeTruthy()
  expect(screen.getByText('Terrain: Sea')).toBeTruthy()
  expect(screen.queryByText(/^Owner:/)).toBeNull()
  expect(screen.queryByText(/^Region:/)).toBeNull()
})

test('unowned land says Unowned', () => {
  render(
    <ProvincePanel
      province={land}
      owner={null}
      countries={countries}
      economy={null}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByText('Owner: Unowned')).toBeTruthy()
})

test('the close button closes the panel', () => {
  let closed = 0
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={null}
      onClose={() => closed++}
      onCommand={() => {}}
    />,
  )
  fireEvent.click(screen.getByTitle('Close (Esc)'))
  expect(closed).toBe(1)
})

test('the panel draws the three sections for a land province', () => {
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={economyOf('a')}
      own
      tab="buildings"
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Buildings · 1 of 8 slots' })).toBeTruthy()
  expect(document.querySelector('.building-list .building-label')!.textContent).toBe('Royal palace')
  cleanup()
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={economyOf('a')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  for (const heading of ['Province', 'Produces per month']) {
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
  }
  expect(screen.getByTestId('province-population').textContent).toBe('Population 150,000')
  expect(screen.getByTestId('province-infrastructure').textContent).toBe('Infrastructure 5 / 5')
  expect(screen.getByTestId('produces-gold').textContent).toBe('Gold +3.4')
})

test('unowned land has no Produces section', () => {
  render(
    <ProvincePanel
      province={land}
      owner={null}
      countries={countries}
      economy={economyOf('d')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Province' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Produces per month' })).toBeNull()
})

test("hovering the population shows last month's change", () => {
  vi.useFakeTimers()
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={economyOf('a')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  fireEvent.pointerEnter(screen.getByText('150,000'))
  act(() => vi.advanceTimersByTime(300))
  expect(screen.getByTestId('tooltip').textContent).toContain('No month has ended yet.')
})

// The test rules' provinces: a is north's capital, e a shore, c south's capital.
const panelFor = (
  key: string,
  game = normal(newGame(testRules(), 1)),
  tab: ProvinceTab = 'overview',
) => {
  const onCommand = vi.fn<(command: Command) => void>()
  render(
    <ProvincePanel
      province={{ ...land, key }}
      owner={land.owner}
      countries={countries}
      economy={provinceEconomyView(game, testRules(), key, content.text, 'north')}
      own={game.provinces[key]?.owner === 'north'}
      tab={tab}
      onClose={() => {}}
      onCommand={onCommand}
    />,
  )
  return onCommand
}

test('Build sends the build command', () => {
  const onCommand = panelFor('a', undefined, 'buildings')
  fireEvent.click(screen.getByTestId('build-button-farm'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'build', province: 'a', building: 'farm' })
})

test('a greyed Build button does nothing and its tooltip says why', () => {
  const onCommand = panelFor(
    'a',
    setStock(normal(newGame(testRules(), 1)), 'north', 'gold', fixed(10)),
    'buildings',
  )
  const button = screen.getByTestId('build-button-farm')
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.getAttribute('title')).toBe('Not enough gold')
  fireEvent.click(button)
  expect(onCommand).not.toHaveBeenCalled()
})

test("a building the province can't take shows its reason and no button", () => {
  panelFor('e', undefined, 'buildings')
  const row = screen.getByTestId('build-farm')
  expect(row.textContent).toContain('Not on Shore')
  expect(row.classList.contains('unavailable')).toBe(true)
  expect(screen.queryByTestId('build-button-farm')).toBeNull()
})

test('a construction shows a progress bar and the days left', () => {
  const r = applyCommand(normal(newGame(testRules(), 1)), testRules(), 'north', {
    type: 'build',
    province: 'a',
    building: 'farm',
  })
  if (!r.ok) throw new Error(r.refusal.reason)
  let game = r.state
  for (let i = 0; i < 20; i++) game = runDays(game, 1)
  panelFor('a', game, 'buildings')
  const construction = screen.getByTestId('construction')
  expect(construction.textContent).toContain('Farm (building, 60 days left)')
  expect(construction.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe(
    '25',
  )
})

test('Raise sends the raise command, and its tooltip shows the cost', () => {
  const onCommand = panelFor('b')
  const raise = screen.getByTestId('raise')
  expect(raise.getAttribute('title')).toBe('Raise to level 2: 100 gold · 40 goods · 164 days')
  fireEvent.click(raise)
  expect(onCommand).toHaveBeenCalledWith({ type: 'raiseInfrastructure', province: 'b' })
})

test("another country's province has no Build section or Raise button", () => {
  panelFor('c', undefined, 'buildings')
  expect(screen.queryByTestId('raise')).toBeNull()
  expect(screen.queryByTestId('build-farm')).toBeNull()
  expect(screen.queryByText('Build')).toBeNull()
})

test('a refused Raise still shows what it costs', () => {
  panelFor('b', setStock(normal(newGame(testRules(), 1)), 'north', 'gold', fixed(10)))
  expect(screen.getByTestId('raise').getAttribute('title')).toBe(
    'Not enough gold · Raise to level 2: 100 gold · 40 goods · 164 days',
  )
})

test('at the highest level, Raise only says so', () => {
  panelFor('a')
  expect(screen.getByTestId('raise').getAttribute('title')).toBe('Already at the highest level')
})

test('the province shows its stability and revolt risk', () => {
  panelFor('e')
  expect(screen.getByTestId('province-stability').textContent).toContain('50')
  expect(screen.getByTestId('province-risk').textContent).toBe('Revolt risk: none')
  expect(screen.queryByTestId('province-revolt')).toBeNull()
})

test('a province in revolt says so, and has no Produces section', () => {
  panelFor('b', setRevolt(normal(newGame(testRules(), 1)), 'b'))
  expect(screen.getByTestId('province-revolt').textContent).toBe(
    'In revolt: pays and makes nothing until stability reaches 30',
  )
  expect(screen.queryByTestId('province-risk')).toBeNull()
  expect(screen.queryByTestId('produces-gold')).toBeNull()
})

test("the player's province lists Recruit with each cost on its button; a greyed one says why", () => {
  // Leon with no equipment (it starts with two years of its army's upkeep).
  const game = setStock(newGame(content.rules, 1, 'leon'), 'leon', 'equipment', 0)
  const commands: Command[] = []
  const recruit = recruitOptions(game, content.rules, 'leon', 'leon', content.text)!
  render(
    <ProvincePanel
      province={{ ...land, key: 'leon' }}
      owner="leon"
      countries={countries}
      economy={provinceEconomyView(game, content.rules, 'leon', content.text, 'leon')}
      recruit={recruit}
      own
      tab="army"
      onClose={() => {}}
      onCommand={(c) => commands.push(c)}
    />,
  )
  const heading = screen.getByRole('heading', { name: /^Recruit/ })
  expect(heading.querySelector('.wiki-link')!.textContent).toBe('See recruiting')
  const pikemen = screen.getByTestId('recruit-pikemen')
  const option = recruit.find((o) => o.unit === 'pikemen')!
  expect(pikemen.textContent).toBe(`Pikemen ${option.costText}`)
  expect(pikemen.getAttribute('title')).toContain('Strong against cavalry')
  fireEvent.click(pikemen)
  expect(commands).toEqual([{ type: 'recruit', province: 'leon', unit: 'pikemen' }])
  // Leon has no equipment: Knights are greyed, and say why first.
  const knights = screen.getByTestId('recruit-knights_of_the_realm')
  expect(knights.getAttribute('aria-disabled')).toBe('true')
  expect(knights.getAttribute('title')!.startsWith('Not enough equipment\n')).toBe(true)
  fireEvent.click(knights)
  expect(commands).toHaveLength(1)
})

test('a non-core, occupied province shows it, its occupier and siege', () => {
  // The base game: Seirone's Koskenmaa, taken from Aidmir, held by Aidmir, and Seirone besieging it back.
  const base = content.rules
  let g = newGame(base, 1, 'seirone')
  g = withProvince(g, 'koskenmaa', {
    conquest: { from: 'aidmir', integrateOn: g.day + monthsToDays(base, 14), integration: null },
    occupier: 'aidmir',
    siege: { country: 'seirone', days: 3 },
  })
  render(
    <ProvincePanel
      province={{ ...land, key: 'koskenmaa' }}
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(g, base, 'koskenmaa', content.text, 'seirone')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByTestId('province-core').firstChild!.textContent!.trim()).toBe('Not a core')
  expect(screen.getByTestId('province-occupied').textContent).toBe(
    `Occupied by ${content.text.t('country.aidmir.name')}`,
  )
  expect(screen.getByTestId('province-siege').firstChild!.textContent!.trim()).toBe('Siege 3/10')
  expect(screen.getByTestId('province-core').querySelector('.wiki-link')).not.toBeNull()
  expect(screen.getByTestId('province-siege').querySelector('.wiki-link')).not.toBeNull()
})

test("the player's port province shows the shipyard and the military port", () => {
  // Enough equipment that a galley and a refit can be ordered.
  const game = setStock(newGame(content.rules, 1, 'seirone'), 'seirone', 'equipment', fixed(1000))
  const commands: Command[] = []
  const placed = applyCommand(game, content.rules, 'seirone', {
    type: 'buildShip',
    province: 'torvik',
    ship: 'caravel',
  })
  if (!placed.ok) throw new Error(placed.refusal.reason)
  const state = placed.state
  const order = state.navy.orders[0]!
  render(
    <ProvincePanel
      province={{ ...land, key: 'torvik', features: ['shore'] }}
      own
      tab="navy"
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(state, content.rules, 'torvik', content.text, 'seirone')}
      shipyard={shipyardView(state, content.rules, content.text, 'seirone', 'torvik')}
      port={militaryPortView(state, content.rules, content.text, 'seirone', 'torvik')}
      onClose={() => {}}
      onCommand={(c) => commands.push(c)}
    />,
  )
  const yard = screen.getByRole('heading', { name: /^Shipyard/ })
  expect(yard.querySelector('.wiki-link')).toBeTruthy()
  expect(
    screen.getByRole('heading', { name: /^Military port/ }).querySelector('.wiki-link'),
  ).toBeTruthy()
  fireEvent.click(screen.getByTestId('build-ship-galley'))
  fireEvent.click(screen.getByTestId(`cancel-ship-${order.id}`))
  fireEvent.click(screen.getByTestId('refit-caravel'))
  fireEvent.click(screen.getByTestId('target-caravel-plus'))
  fireEvent.click(screen.getByTestId('target-caravel-minus'))
  expect(commands).toEqual([
    { type: 'buildShip', province: 'torvik', ship: 'galley' },
    { type: 'cancelShip', order: order.id },
    { type: 'refitShip', province: 'torvik', ship: 'caravel' },
    { type: 'setShipTarget', port: 'torvik', ship: 'caravel', count: 1 },
  ])
  expect(screen.getByTestId('port-warships').textContent).toBe('Warships 4 of 25')
})

test('a replacement target at the port capacity greys its + button with why', () => {
  const game = newGame(content.rules, 1, 'seirone')
  const set = applyCommand(game, content.rules, 'seirone', {
    type: 'setShipTarget',
    port: 'torvik',
    ship: 'galley',
    count: 25,
  })
  if (!set.ok) throw new Error(set.refusal.reason)
  render(
    <ProvincePanel
      province={{ ...land, key: 'torvik', features: ['shore'] }}
      own
      tab="navy"
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(set.state, content.rules, 'torvik', content.text, 'seirone')}
      port={militaryPortView(set.state, content.rules, content.text, 'seirone', 'torvik')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  const plus = screen.getByTestId('target-galley-plus')
  expect(plus.getAttribute('aria-disabled')).toBe('true')
  expect(plus.getAttribute('title')).toBe(content.text.t('ui.navy.refusal.badTarget'))
  expect(screen.getByTestId('target-caravel-plus').getAttribute('aria-disabled')).not.toBe('true')
})

test("the shipyard shows the research that shortens its ships, and each order's tooltip names it", () => {
  const game = withFinishedResearch(
    newGame(content.rules, 1, 'seirone'),
    content.rules,
    'seirone',
    ['shipwright_guilds_1'],
  )
  render(
    <ProvincePanel
      province={{ ...land, key: 'torvik', features: ['shore'] }}
      own
      tab="navy"
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(game, content.rules, 'torvik', content.text, 'seirone')}
      shipyard={shipyardView(game, content.rules, content.text, 'seirone', 'torvik')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByTestId('shipyard-research').textContent).toBe(
    'Shipwright Guilds I: Shipyard speed +10%',
  )
  expect(screen.getByTestId('build-ship-caravel').getAttribute('title')).toContain(
    'Shipwright Guilds I: Shipyard speed +10%',
  )
})

test('the military port names the research in its capacity', () => {
  const game = withFinishedResearch(
    newGame(content.rules, 1, 'seirone'),
    content.rules,
    'seirone',
    ['naval_docks_1'],
  )
  render(
    <ProvincePanel
      province={{ ...land, key: 'torvik', features: ['shore'] }}
      own
      tab="navy"
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(game, content.rules, 'torvik', content.text, 'seirone')}
      shipyard={shipyardView(game, content.rules, content.text, 'seirone', 'torvik')}
      port={militaryPortView(game, content.rules, content.text, 'seirone', 'torvik')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByTestId('port-warships').textContent).toBe('Warships 4 of 30')
  expect(screen.getByTestId('port-research').textContent).toBe(
    'Naval Docks I: Military port capacity +5',
  )
})

test("a fortress siege's research shows under the siege line", () => {
  let g = withBuildings(newGame(content.rules, 1, 'seirone'), 'koskenmaa', ['fortress'])
  g = withProvince(g, 'koskenmaa', { siege: { country: 'aidmir', days: 3 } })
  g = withFinishedResearch(g, content.rules, 'seirone', ['fortification_1'])
  render(
    <ProvincePanel
      province={{ ...land, key: 'koskenmaa' }}
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(g, content.rules, 'koskenmaa', content.text, 'seirone')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByTestId('province-siege-research').textContent).toBe(
    'Fortification I: Fortress efficiency +15%',
  )
})

test('the province panel shows the colony line and its action button, and the button gives the command', () => {
  const game = newGame(content.rules, 1, 'leon')
  const commands: Command[] = []
  const { unmount } = render(
    <ProvincePanel
      province={{ ...land, key: 'tolomai' }}
      owner={null}
      countries={countries}
      economy={null}
      colony={colonyView(game, content.rules, content.text, 'leon', 'tolomai')}
      onClose={() => {}}
      onCommand={(c) => commands.push(c)}
    />,
  )
  const heading = screen.getByRole('heading', { name: /^Colonization/ })
  expect(heading.querySelector('.wiki-link')!.textContent).toBe('See colonization')
  const explore = screen.getByTestId('colony-action')
  expect(explore.textContent).toBe('Explore 30 gold · 10 food · 4 months')
  fireEvent.click(explore)
  expect(commands).toEqual([{ type: 'explore', province: 'tolomai' }])
  unmount()
  // Too poor: greyed, and says why first.
  const poor = setStock(game, 'leon', 'gold', 0)
  render(
    <ProvincePanel
      province={{ ...land, key: 'tolomai' }}
      owner={null}
      countries={countries}
      economy={null}
      colony={colonyView(poor, content.rules, content.text, 'leon', 'tolomai')}
      onClose={() => {}}
      onCommand={(c) => commands.push(c)}
    />,
  )
  const greyed = screen.getByTestId('colony-action')
  expect(greyed.getAttribute('aria-disabled')).toBe('true')
  expect(greyed.getAttribute('title')!.startsWith('Not enough gold')).toBe(true)
  fireEvent.click(greyed)
  expect(commands).toHaveLength(1)
  cleanup()
  render(
    <ProvincePanel
      province={{ ...land, key: 'costa_serena' }}
      owner="leon"
      countries={countries}
      economy={null}
      colony={colonyView(game, content.rules, content.text, 'leon', 'costa_serena')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByText('Colony · Bond with Colonies 60')).toBeTruthy()
  expect(screen.queryByTestId('colony-action')).toBe(null)
})

test('the settle heading names Settling and links the settling article', () => {
  const game = cedeProvince(newGame(content.rules, 1, 'seirone'), content.rules, 'torvik', null)
  render(
    <ProvincePanel
      province={{ ...land, key: 'torvik' }}
      owner={null}
      countries={countries}
      economy={null}
      colony={colonyView(game, content.rules, content.text, 'seirone', 'torvik')}
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  const heading = screen.getByRole('heading', { name: /^Settling/ })
  expect(heading.querySelector('.wiki-link')!.textContent).toBe('See settling')
  expect(screen.getByTestId('colony-action').textContent).toBe(
    'Settle 50 gold · 20 food · 1,000 manpower · 12 months',
  )
})

/** Seirone holding Aidmir's Villeas as a non-core, `early` days before it may start integrating, with 500 gold. */
function villeasGame(early = 0): GameState {
  const base = content.rules
  const g = cedeProvince(newGame(base, 1, 'seirone'), base, 'villeas', 'seirone')
  const day = g.provinces.villeas!.conquest!.integrateOn - early
  return setStock({ ...g, day }, 'seirone', 'gold', fixed(500))
}
const villeasPanel = (g: GameState, more: Partial<Parameters<typeof ProvincePanel>[0]> = {}) => (
  <ProvincePanel
    province={{ ...land, key: 'villeas' }}
    owner="seirone"
    countries={countries}
    economy={provinceEconomyView(g, content.rules, 'villeas', content.text, 'seirone')}
    onClose={() => {}}
    onCommand={() => {}}
    {...more}
  />
)

test('Integrate sends integrateProvince; a refused one is greyed with its reason', () => {
  const commands: Command[] = []
  render(villeasPanel(villeasGame(), { onCommand: (c) => commands.push(c) }))
  expect(screen.getByTestId('province-core').title).toContain('Tax -50%')
  fireEvent.click(screen.getByTestId('province-integrate'))
  expect(commands).toEqual([{ type: 'integrateProvince', province: 'villeas' }])
  cleanup()
  render(villeasPanel(villeasGame(monthsToDays(content.rules, 36))))
  const refused = screen.getByTestId('province-integrate')
  expect(refused.getAttribute('aria-disabled')).toBe('true')
  expect(refused.title).toContain('Can start in 3 years')
})

test('Cancel asks through onConfirm', () => {
  const result = applyCommand(villeasGame(), content.rules, 'seirone', {
    type: 'integrateProvince',
    province: 'villeas',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  const asked: [string, Command][] = []
  render(villeasPanel(result.state, { onConfirm: (question, c) => asked.push([question, c]) }))
  expect(screen.getByTestId('province-integration').textContent).toContain(
    'Integrating: 0 of 19 months',
  )
  fireEvent.click(screen.getByTestId('province-cancel-integration'))
  expect(asked).toEqual([
    [
      'Cancel integrating Villeas? The 97 gold is not refunded.',
      { type: 'cancelIntegration', province: 'villeas' },
    ],
  ])
})

/** Seirone's Torvik, a shore with a shipyard and a military port, on `tab`. */
function torvikPanel(
  tab: ProvinceTab,
  more: Partial<Parameters<typeof ProvincePanel>[0]> = {},
): { tabs: ProvinceTab[]; armies: string[] } {
  const game = newGame(content.rules, 1, 'seirone')
  const tabs: ProvinceTab[] = []
  const armies: string[] = []
  render(
    <ProvincePanel
      province={{ ...land, key: 'torvik', features: ['shore'] }}
      owner="seirone"
      countries={countries}
      economy={provinceEconomyView(game, content.rules, 'torvik', content.text, 'seirone')}
      recruit={recruitOptions(game, content.rules, 'torvik', 'seirone', content.text)}
      shipyard={shipyardView(game, content.rules, content.text, 'seirone', 'torvik')}
      port={militaryPortView(game, content.rules, content.text, 'seirone', 'torvik')}
      own
      tab={tab}
      onTab={(t) => tabs.push(t)}
      armies={[]}
      onSelectArmy={(id) => armies.push(id)}
      onClose={() => {}}
      onCommand={() => {}}
      {...more}
    />,
  )
  return { tabs, armies }
}

const heading = (name: RegExp) => screen.queryByRole('heading', { name })

test('an own coastal province has four tabs, each showing its sections', () => {
  const { tabs } = torvikPanel('overview')
  const row = screen.getByTestId('province-tabs')
  expect([...row.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
    'Overview',
    'Buildings',
    'Army',
    'Navy',
  ])
  expect(screen.getByTestId('province-tab-overview').getAttribute('aria-pressed')).toBe('true')
  expect(heading(/^Province$/)).toBeTruthy()
  expect(heading(/^Buildings ·/)).toBeNull()
  expect(heading(/^Recruit/)).toBeNull()
  expect(heading(/^Shipyard/)).toBeNull()
  fireEvent.click(screen.getByTestId('province-tab-navy'))
  expect(tabs).toEqual(['navy'])
  cleanup()
  torvikPanel('buildings')
  expect(heading(/^Buildings ·/)).toBeTruthy()
  expect(heading(/^Build$/)).toBeTruthy()
  expect(heading(/^Province$/)).toBeNull()
  cleanup()
  torvikPanel('army')
  expect(heading(/^Recruit/)).toBeTruthy()
  expect(heading(/^Armies here$/)).toBeTruthy()
  expect(heading(/^Buildings ·/)).toBeNull()
  cleanup()
  torvikPanel('navy')
  expect(heading(/^Shipyard/)).toBeTruthy()
  expect(heading(/^Military port/)).toBeTruthy()
  expect(heading(/^Recruit/)).toBeNull()
})

test('a foreign province shows Overview with no tab row', () => {
  const game = newGame(content.rules, 1, 'seirone')
  render(
    <ProvincePanel
      province={{ ...land, key: 'leon' }}
      owner="leon"
      countries={countries}
      economy={provinceEconomyView(game, content.rules, 'leon', content.text, 'seirone')}
      tab="buildings"
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.queryByTestId('province-tabs')).toBeNull()
  expect(heading(/^Province$/)).toBeTruthy()
  expect(heading(/^Buildings ·/)).toBeNull()
})

test('a kept tab the province lacks shows Overview without changing the choice', () => {
  // Inland: no Navy tab.
  const { tabs } = torvikPanel('navy', { province: { ...land, key: 'torvik', features: [] } })
  expect(screen.queryByTestId('province-tab-navy')).toBeNull()
  expect(screen.getByTestId('province-tab-overview').getAttribute('aria-pressed')).toBe('true')
  expect(heading(/^Province$/)).toBeTruthy()
  expect(heading(/^Shipyard/)).toBeNull()
  expect(tabs).toEqual([])
})

test('the Navy tab says what to build when a building is missing', () => {
  torvikPanel('navy', { shipyard: null, port: null })
  expect(screen.getByTestId('shipyard-needed').textContent).toBe(
    'Needs a shipyard: build one on the Buildings tab',
  )
  expect(screen.getByTestId('port-needed').textContent).toBe(
    'Needs a military port: build one on the Buildings tab',
  )
  cleanup()
  torvikPanel('navy')
  expect(screen.queryByTestId('shipyard-needed')).toBeNull()
  expect(screen.queryByTestId('port-needed')).toBeNull()
})

test('the Army tab lists the armies standing there and selects one', () => {
  const { armies } = torvikPanel('army', {
    armies: [{ id: 'army-1', title: 'Army 1 of Seirone', soldiersText: '6,000' }],
  })
  const button = screen.getByTestId('province-army-army-1')
  expect(button.textContent).toBe('Army 1 of Seirone · 6,000')
  fireEvent.click(button)
  expect(armies).toEqual(['army-1'])
  cleanup()
  torvikPanel('army')
  expect(screen.getByText('No armies here')).toBeTruthy()
})

test("the province panel lists its classes and each building's staff", () => {
  const rules = withJobs({ mine: { lowWage: 10_000 } })
  const g = withStaffed(normal(newGame(rules, 1)), 'b', ['mine'], [{ lowWage: 7000 }])
  const economy = provinceEconomyView(g, rules, 'b', content.text, 'north')
  const panel = (tab: 'overview' | 'buildings') => (
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={economy}
      own
      tab={tab}
      onClose={() => {}}
      onCommand={() => {}}
    />
  )
  render(panel('overview'))
  expect(screen.getByRole('heading', { name: 'Classes' })).toBeTruthy()
  // 100,000 free: 3% nobles, 7,000 at the mine, the rest serfs.
  expect(screen.getByTestId('province-class-serfs').textContent).toBe(
    'Serfs: 90,000 (90% of people, 90% of tax) — 100% content',
  )
  expect(screen.getByTestId('province-class-lowWage').textContent).toBe(
    'Low-wage workers: 7,000 (7% of people, 7% of tax) — 100% content',
  )
  expect(screen.queryByTestId('province-class-slaves')).toBeNull()
  cleanup()
  render(panel('buildings'))
  expect(document.querySelector('.building-list .building-label')!.textContent).toBe(
    'Mine 7,000 / 10,000 jobs',
  )
})

test("the province's own luxury shows in its Overview", () => {
  const spicy = testRules()
  const rules = {
    ...spicy,
    provinces: spicy.provinces.map((p) => (p.key === 'b' ? { ...p, luxury: 'spices' } : p)),
  }
  const panel = (key: string) => (
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={provinceEconomyView(normal(newGame(rules, 1)), rules, key, content.text, 'north')}
      own
      tab="overview"
      onClose={() => {}}
      onCommand={() => {}}
    />
  )
  render(panel('b'))
  expect(screen.getByTestId('province-luxury').textContent).toContain('Luxury: Spices')
  expect(screen.getByTestId('province-luxury').textContent).toContain(
    'A guild here would make 15 a day',
  )
  cleanup()
  render(panel('a'))
  expect(screen.queryByTestId('province-luxury')).toBeNull()
})

test("a class's mood is shown", () => {
  const rules = testRules()
  const l = emptyLedger()
  // 60% of the luxuries wanted were had: nobles want them, serfs don't.
  const g = withLastMonth(normal(newGame(rules, 1)), 'north', {
    ...l,
    luxuriesWanted: fixed(10),
    luxuriesMade: fixed(6),
  })
  const economy = provinceEconomyView(g, rules, 'b', content.text, 'north')
  render(
    <ProvincePanel
      province={land}
      owner={land.owner}
      countries={countries}
      economy={economy}
      own
      tab="overview"
      onClose={() => {}}
      onCommand={() => {}}
    />,
  )
  expect(screen.getByTestId('province-class-nobles').textContent).toContain(
    ' — 60% happy, 40% content',
  )
  // A 0% part is left out.
  expect(screen.getByTestId('province-class-nobles').textContent).not.toContain('unhappy')
  expect(screen.getByTestId('province-class-serfs').textContent).toMatch(/ — 100% content$/)
  expect(screen.getByTestId('province-needs').textContent).toBe(
    'Needs met: goods 100%, luxuries 60%',
  )
})

test("a building's Demolish button asks before demolishing", () => {
  const asked: [string, Command][] = []
  torvikPanel('buildings', { onConfirm: (question, command) => asked.push([question, command]) })
  const economy = provinceEconomyView(
    newGame(content.rules, 1, 'seirone'),
    content.rules,
    'torvik',
    content.text,
    'seirone',
  )!
  const first = economy.buildings.demolish[0]!
  fireEvent.click(screen.getByTestId('demolish-0'))
  expect(asked).toEqual([[first.confirm, first.command]])
})

test('a refused Demolish is greyed with its reason, and none shows where there is nothing to demolish', () => {
  const economy = provinceEconomyView(
    newGame(content.rules, 1, 'seirone'),
    content.rules,
    'torvik',
    content.text,
    'seirone',
  )!
  const refused = {
    ...economy,
    buildings: {
      ...economy.buildings,
      demolish: economy.buildings.demolish.map((d) => ({ ...d!, unavailable: 'In revolt' })),
    },
  }
  torvikPanel('buildings', { economy: refused })
  const button = screen.getByTestId('demolish-0')
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.title).toBe('In revolt')
  cleanup()
  const none = {
    ...economy,
    buildings: { ...economy.buildings, demolish: economy.buildings.demolish.map(() => null) },
  }
  torvikPanel('buildings', { economy: none })
  expect(screen.queryByTestId('demolish-0')).toBeNull()
})
