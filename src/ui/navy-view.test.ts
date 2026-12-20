import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  advanceDay,
  applyCommand,
  armiesOf,
  declareWar,
  dockWarship,
  fixed,
  mayRaid,
  newGame,
  percent,
  routeNeed,
  type Command,
  type GameState,
} from '../sim'
import {
  setStock,
  withWorkingBuildings,
  withFinishedResearch,
  withHeritage,
  withResearchBonuses,
} from '../sim/test-rules'
import { militaryPortView, navyPanelView, shipyardView } from './navy-view'

// The base game as Seirone: 4 cargo caravels, a shipyard and a military port at Torvik, and a standing
// fleet of 3 caravels and a galley calling Torvik home.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const rich = (g: GameState) =>
  ['gold', 'goods', 'equipment'].reduce(
    (s, stock) => setStock(s, player, stock as 'gold', fixed(10_000)),
    g,
  )
const start = () => rich(newGame(rules, 1, player))

function act(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, player, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

test("the Navy panel's merchant line says how much sea trade the cargo moves", () => {
  const g = act(start(), {
    type: 'openRoute',
    partner: 'dagoria',
    good: 'luxuries',
    direction: 'buy',
  })
  const route = g.trade.routes[0]!
  const need = routeNeed(g, rules, route)
  // Three routes like it, and cargo for two of them.
  const three: GameState = {
    ...g,
    trade: {
      ...g.trade,
      routes: [route, { ...route, id: 'route-8' }, { ...route, id: 'route-9' }],
    },
    navy: { ...g.navy, merchant: { [player]: { caravel: 2 * need, carrack: 0, galleon: 0 } } },
  }
  expect(navyPanelView(three, rules, text, player).merchant).toEqual({
    cargo: `Cargo ${2 * need} of ${3 * need} needed · trade 67%`,
    ships: `Caravels ${2 * need} · Carracks 0 · Galleons 0`,
    transports: null,
  })
  expect(navyPanelView(start(), rules, text, player).merchant.cargo).toBe(
    'Cargo 4: no sea route needs it',
  )
})

test("the Navy panel lists the fleets, what's building, the admirals and the costs", () => {
  let g = act(start(), { type: 'buildShip', province: 'torvik', ship: 'galley' })
  g = act(g, { type: 'buildShip', province: 'torvik', ship: 'caravel' })
  const view = navyPanelView(g, rules, text, player)
  expect(view.fleets).toHaveLength(1)
  expect(view.fleets[0]).toMatchObject({
    name: 'Fleet 1',
    summary: '4 ships · Hull 100% · Morale 100%',
    doing: 'Idle',
  })
  const days = rules.navy.ships.find((s) => s.id === 'galley')!.cost.days
  expect(view.building).toEqual([`Torvik: Galley, ${days} days`, 'Torvik: Caravel (queued)'])
  expect(view.admirals.hired).toEqual([])
  expect(view.admirals.candidates).toHaveLength(rules.navy.admirals.candidates)
  expect(view.admirals.candidates[0]!.refusal).toBeNull()
  expect(view.costs).toBe('Warships -1.9 gold, -0.9 food · Cargo ships -0.4 gold a month')
})

test('the shipyard greys a galley without a military port', () => {
  const g = withWorkingBuildings(start(), rules, 'torvik', ['trading_port', 'shipyard'])
  const view = shipyardView(g, rules, text, player, 'torvik')!
  expect(view.build.map((b) => [b.ship, b.refusal])).toEqual([
    ['caravel', null],
    ['carrack', null],
    ['galley', 'Needs a military port here'],
    ['galleon', 'Needs the Galleons research'],
  ])
  expect(view.build[0]!.label).toBe('Caravel: 20 gold, 10 goods, 90 days')
  // A galley is a warship from the start: its crew and equipment are paid with the order.
  expect(view.build[2]!.label).toBe('Galley: 15 gold, 8 goods, 200 crew, 5 equipment, 60 days')
  expect(shipyardView(g, rules, text, player, 'leon')).toBeNull()
})

test('the military port counts its warships and greys a refit when full', () => {
  let g = start()
  for (let i = 0; i < 21; i++) g = dockWarship(g, rules, player, 'torvik', 'caravel')
  const view = militaryPortView(g, rules, text, player, 'torvik')!
  expect(view.warships).toBe('Warships 25 of 25')
  expect(view.refit.map((r) => r.label)).toEqual([
    'Refit a cargo caravel as a warship: 100 crew, 5 equipment, 30 days',
    'Refit a cargo carrack as a warship: 250 crew, 15 equipment, 30 days',
    'Refit a cargo galleon as a warship: 200 crew, 10 equipment, 30 days',
  ])
  expect(view.refit.map((r) => [r.ship, r.refusal])).toEqual([
    ['caravel', 'The port is full (25 of 25)'],
    ['carrack', 'No cargo carrack to refit'],
    ['galleon', 'No cargo galleon to refit'],
  ])
  expect(view.targets).toEqual([
    { ship: 'caravel', count: 0, more: null },
    { ship: 'carrack', count: 0, more: null },
    { ship: 'galley', count: 0, more: null },
    { ship: 'galleon', count: 0, more: 'Needs the Galleons research' },
  ])
  expect(view.waiting).toBeNull()
  expect(militaryPortView(g, rules, text, player, 'leon')).toBeNull()
})

test('the merchant fleet line counts the cargo away as transports', () => {
  expect(navyPanelView(start(), rules, text, player).merchant.transports).toBeNull()
  let g = declareWar(start(), rules, player, 'aidmir')
  const army = armiesOf(g, player)[0]!
  const moved = { ...army, province: 'torvik', regiments: army.regiments.slice(0, 3) }
  g = { ...g, military: { ...g.military, armies: { ...g.military.armies, [army.id]: moved } } }
  g = act(g, { type: 'landArmy', army: army.id, to: 'quinara' })
  expect(navyPanelView(g, rules, text, player).merchant).toMatchObject({
    cargo: 'Cargo 1: no sea route needs it',
    transports: '3 away as transports',
  })
  // Ashore, the transports are still away until they sail home.
  for (let d = 0; d < 14; d++) g = advanceDay(g, rules)
  expect(g.military.armies[army.id]!.province).toBe('quinara')
  expect(navyPanelView(g, rules, text, player).merchant.transports).toBe('3 away as transports')
  for (let d = 0; d < 14; d++) g = advanceDay(g, rules)
  expect(navyPanelView(g, rules, text, player).merchant.transports).toBeNull()
})

test("the shipyard's days count Shipwright Guilds", () => {
  const g = withResearchBonuses(
    withWorkingBuildings(start(), rules, 'torvik', ['trading_port', 'shipyard']),
    player,
    { 'shipyard.speed': percent(10) },
  )
  const view = shipyardView(g, rules, text, player, 'torvik')!
  expect(view.build[0]!.label).toBe('Caravel: 20 gold, 10 goods, 82 days')
})

test('the shipyard names the research that shortens its ships', () => {
  const built = withWorkingBuildings(start(), rules, 'torvik', ['trading_port', 'shipyard'])
  expect(shipyardView(built, rules, text, player, 'torvik')!.research).toEqual([])
  const g = withFinishedResearch(built, rules, player, ['shipwright_guilds_1'])
  const view = shipyardView(g, rules, text, player, 'torvik')!
  expect(view.research).toEqual(['Shipwright Guilds I: Shipyard speed +10%'])
  expect(view.build[0]!.label).toBe('Caravel: 20 gold, 10 goods, 82 days')
})

test('the military port reads its capacity and names Naval Docks', () => {
  const g = withFinishedResearch(start(), rules, player, ['naval_docks_1'])
  const view = militaryPortView(g, rules, text, player, 'torvik')!
  expect(view.warships).toBe('Warships 4 of 30')
  expect(view.research).toEqual(['Naval Docks I: Military port capacity +5'])
  expect(militaryPortView(start(), rules, text, player, 'torvik')!.research).toEqual([])
  // Gunpowder's refits read their dearer equipment.
  const gunpowder = withFinishedResearch(start(), rules, player, ['gunpowder_weapons'])
  const port = militaryPortView(gunpowder, rules, text, player, 'torvik')!
  expect(port.refit[0]!.label).toBe(
    'Refit a cargo caravel as a warship: 100 crew, 8 equipment, 30 days',
  )
  expect(port.research).toEqual(['Gunpowder Weapons: Refit equipment +50%'])
})

test("the Navy panel's costs count Gunpowder", () => {
  const g = withFinishedResearch(start(), rules, player, ['gunpowder_weapons'])
  const view = navyPanelView(g, rules, text, player)
  expect(view.costs).toBe('Warships -2.4 gold, -0.9 food · Cargo ships -0.4 gold a month')
  expect(view.research).toEqual(['Gunpowder Weapons: Warship upkeep +25%'])
  expect(navyPanelView(start(), rules, text, player).research).toEqual([])
})

test('a raid on a shore at peace says what it costs in relations', () => {
  const g = newGame(rules, 1, 'mercia')
  // The first sea zone with a shore Mercia raids at peace, and whose.
  const zone = rules.seas.find((z) =>
    z.touches.some((p) => {
      const owner = g.provinces[p]?.owner ?? null
      return owner !== null && owner !== 'mercia' && mayRaid(g, rules, 'mercia', owner)
    }),
  )!
  const victims = [
    ...new Set(
      zone.touches
        .map((p) => g.provinces[p]?.owner ?? null)
        .filter((o): o is string => o !== null && o !== 'mercia' && mayRaid(g, rules, 'mercia', o)),
    ),
  ]
  const op = {
    id: 'operation-1',
    country: 'mercia',
    kind: 'raid' as const,
    zones: [zone.key],
    route: null,
    fleets: [],
    victims: [],
  }
  const raiding = { ...g, navy: { ...g.navy, operations: { [op.id]: op } } }
  const names = victims.map((c) => text.t(`country.${c}.name`)).join(', ')
  expect(navyPanelView(raiding, rules, text, 'mercia').operations[0]!.note).toBe(
    `Raiding at peace: -2 relations a month with ${names}`,
  )
  // Seirone raids only at war: no note.
  const theirs = { ...op, country: 'seirone' }
  const seirone = { ...g, player: 'seirone', navy: { ...g.navy, operations: { [op.id]: theirs } } }
  expect(navyPanelView(seirone, rules, text, 'seirone').operations[0]!.note).toBe(null)
})

test('Island Nation: the shipyard and the military port show the cut price and days', () => {
  const island = withHeritage(rules, player, [
    { stat: 'ship.cost', amount: percent(-10), regions: null },
    { stat: 'ship.days', amount: percent(-10), regions: null },
  ])
  const g = start()
  expect(shipyardView(g, island, text, player, 'torvik')!.build[0]!.label).toBe(
    'Caravel: 18 gold, 9 goods, 81 days',
  )
  expect(militaryPortView(g, island, text, player, 'torvik')!.refit[0]!.label).toBe(
    'Refit a cargo caravel as a warship: 100 crew, 5 equipment, 27 days',
  )
})
