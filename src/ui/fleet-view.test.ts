import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  addPirateFleet,
  applyCommand,
  fixed,
  fleetsOf,
  navalBattleDay,
  newGame,
  PIRATES,
  type Command,
  type GameState,
  type Route,
} from '../sim'
import { addFleet, withFinishedResearch, withWar } from '../sim/test-rules'
import { navyPanelView } from './navy-view'
import {
  fleetCounterViews,
  fleetTitle,
  fleetTooltip,
  fleetView,
  navalBattleView,
  zoneTooltip,
} from './fleet-view'

// The base game as Seirone: its standing fleet of 3 caravels and a galley holds the first sea zone Torvik
// touches; Leon's 12 ships hold Leon's.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const start = () => newGame(rules, 1, player)
const ours = (g: GameState) => fleetsOf(g, player)[0]!
const zoneName = (key: string) => text.t(`province.${key}.name`)

test("the fleet view shows a fleet's hull, morale, supplies, ships and costs", () => {
  const g = start()
  const fleet = ours(g)
  const view = fleetView(g, rules, fleet.id, text, player)!
  expect(view).toMatchObject({
    id: fleet.id,
    title: 'Fleet 1 of Seirone',
    where: `In ${zoneName(fleet.place)}`,
    hull: { text: 'Hull 85 / 85', share: 1 },
    morale: { text: 'Morale 20.0 / 20.0', share: 1 },
    supplies: 'Supplies 60 of 60 days',
    admiral: null,
    costs: 'Upkeep -1.9 gold, -0.9 food a month',
    own: true,
  })
  expect(view.ships.map((s) => s.text)).toEqual(['Caravel ×3 60/60', 'Galley ×1 25/25'])
  expect(view.actions.map((a) => [a.id, a.label, a.refusal])).toEqual([
    ['split', 'Split', null],
    ['merge', 'Merge', 'No other idle fleet here to merge'],
    ['stop', 'Stop', 'The fleet is not moving'],
    ['setHome', 'Set home port', 'Not one of your military ports'],
  ])
})

test("a fleet of one ship can't split; another country's fleet shows no buttons", () => {
  const g = addFleet(start(), rules, 'fleet-900', player, 'torvik', ['caravel'], 'torvik')
  const view = fleetView(g, rules, 'fleet-900', text, player)!
  expect(view.where).toBe('Docked at Torvik')
  expect(view.actions.find((a) => a.id === 'split')!.refusal).toBe(
    "A fleet of one ship can't split",
  )
  const leon = fleetsOf(g, 'leon')[0]!
  expect(fleetView(g, rules, leon.id, text, player)).toMatchObject({ own: false, actions: [] })
  expect(fleetView(g, rules, 'fleet-gone', text, player)).toBeNull()
})

test('each fleet has a counter with its ships, and a naval battle a marker', () => {
  const g = start()
  const counters = fleetCounterViews(g, rules, text, { fleet: ours(g).id, navalBattle: null })
  expect(counters).toContainEqual({
    kind: 'fleet',
    id: ours(g).id,
    country: player,
    shipsText: '⚓ 4',
    hull: 1,
    selected: true,
    place: ours(g).place,
  })
  const leon = fleetsOf(g, 'leon')[0]!
  expect(counters.find((c) => c.id === leon.id)).toMatchObject({ shipsText: '⚓ 12' })
  const fought = navalBattleDay(battle(), rules, new Set())
  expect(fleetCounterViews(fought, rules, text, { fleet: null, navalBattle: null })).toContainEqual(
    { kind: 'navalBattle', id: 'naval-battle-1', selected: false, place: ours(g).place },
  )
})

test("a fleet's tooltip: title, ships, hull, morale, admiral, where and supplies", () => {
  const g = start()
  expect(fleetTooltip(g, rules, text, ours(g).id)).toEqual([
    'Fleet 1 of Seirone',
    'Caravel ×3 60/60',
    'Galley ×1 25/25',
    'Hull 85 / 85',
    'Morale 20.0 / 20.0',
    'No admiral',
    `In ${zoneName(ours(g).place)}`,
    'Supplies 60 of 60 days',
  ])
})

/** At war with Leon: five Seirone caravels meet two of Leon's, one nearly sunk, on Seirone's station. */
function battle(): GameState {
  let g = withWar(start(), [player], ['leon'])
  const zone = ours(g).place
  g = addFleet(g, rules, 'fleet-901', player, zone, Array(5).fill('caravel'), 'torvik')
  g = addFleet(g, rules, 'fleet-902', 'leon', zone, ['caravel', 'caravel'], 'leon')
  const leon = g.navy.fleets['fleet-902']!
  const ships = [{ ...leon.ships[0]!, hull: fixed(0.5) }, leon.ships[1]!]
  const battle = {
    id: 'naval-battle-1',
    zone,
    day: 3,
    attacker: { fleets: ['fleet-901'], startHull: fixed(100), lostHull: 0, sunk: 0, brought: {} },
    defender: { fleets: ['fleet-902'], startHull: fixed(20.5), lostHull: 0, sunk: 0, brought: {} },
    joining: [],
    last: null,
  }
  return {
    ...g,
    navy: {
      ...g.navy,
      fleets: { ...g.navy.fleets, 'fleet-902': { ...leon, ships } },
      battles: { [battle.id]: battle },
    },
  }
}

test('the naval battle view shows each side with its hull lost and ships sunk', () => {
  const g = navalBattleDay(battle(), rules, new Set())
  const view = navalBattleView(g, rules, 'naval-battle-1', text)!
  expect(view.title).toBe(`Naval battle at ${zoneName(ours(g).place)}`)
  expect(view.dayText).toBe('Day 4')
  expect(view.attacker).toMatchObject({
    name: 'Seirone',
    roleText: 'Attacking',
    sunkText: 'Sunk 0',
  })
  expect(view.defender).toMatchObject({ name: 'Leon', roleText: 'Defending', sunkText: 'Sunk 1' })
  expect(view.defender.lostText).toMatch(/^Lost [\d.]+ hull today, [\d.]+ in all$/)
  expect(view.attacker.powerLines.at(-1)).toMatch(/^= [\d.]+$/)
  expect(navalBattleView(g, rules, 'naval-battle-9', text)).toBeNull()
})

test("a side's morale reads on its ships' scale, however many fleets it has", () => {
  let g = withWar(start(), [player], ['leon'])
  const zone = ours(g).place
  g = addFleet(g, rules, 'fleet-901', player, zone, ['caravel'], 'torvik')
  g = addFleet(g, rules, 'fleet-902', player, zone, ['caravel'], 'torvik', { morale: fixed(10) })
  g = addFleet(g, rules, 'fleet-903', 'leon', zone, ['caravel'], 'leon')
  const side = (fleets: string[]) => ({
    fleets,
    startHull: fixed(20),
    lostHull: 0,
    sunk: 0,
    brought: {},
  })
  const battle = {
    id: 'naval-battle-1',
    zone,
    day: 0,
    attacker: side(['fleet-901', 'fleet-902']),
    defender: side(['fleet-903']),
    joining: [],
    last: null,
  }
  g = { ...g, navy: { ...g.navy, battles: { [battle.id]: battle } } }
  // Two caravels at 20 and 10 of 20 each: three quarters of the side's 20.
  expect(navalBattleView(g, rules, battle.id, text)!.attacker.morale).toEqual({
    text: 'Morale 15.0 / 20.0',
    share: 0.75,
  })
})

test('a pirate fleet is titled Pirates', () => {
  const g = addPirateFleet(start(), rules, 'grey_reach', 2)
  const pirates = Object.values(g.navy.fleets).find((f) => f.country === PIRATES)!
  expect(fleetTitle(newGame(rules, 1, 'seirone'), text, pirates)).toBe('Pirates')
  expect(fleetTooltip(g, rules, text, pirates.id)[0]).toBe('Pirates')
  const counter = fleetCounterViews(g, rules, text, { fleet: null, navalBattle: null }).find(
    (c) => c.id === pirates.id,
  )
  expect(counter).toMatchObject({ kind: 'fleet', country: PIRATES })
})

test('the zone tooltip gives the dominance and the fleets there', () => {
  // Seirone's and Dagoria's standing fleets both keep station in the Grey Reach.
  let g = addPirateFleet(start(), rules, 'grey_reach', 2)
  g = { ...g, navy: { ...g.navy, dominance: { [player]: { grey_reach: fixed(35) } } } }
  const seirone = fleetsOf(g, player)[0]!
  const dagoria = fleetsOf(g, 'dagoria')[0]!
  expect(zoneTooltip(g, rules, text, 'grey_reach')).toEqual([
    'Dominance 35',
    `Fleet ${seirone.number} of Seirone`,
    `Fleet ${dagoria.number} of Dagoria`,
    'Pirates',
  ])
  // An empty zone: dominance 0 and no fleets.
  const empty = rules.seas.find(
    (z) => !Object.values(g.navy.fleets).some((f) => f.place === z.key),
  )!
  expect(zoneTooltip(g, rules, text, empty.key)).toEqual(['Dominance 0'])
})

function act(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, player, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}
const coastalNext = (zone: string) =>
  rules.seas
    .find((z) => z.key === zone)!
    .neighbors.find((k) => rules.seas.find((z) => z.key === k)!.kind !== 'deep')!

test('the fleet panel names its operation', () => {
  const g0 = start()
  const fleet = ours(g0)
  expect(fleetView(g0, rules, fleet.id, text, player)!.operation).toBeNull()
  const beyond = coastalNext(fleet.place)
  const g = act(g0, { type: 'startPatrol', fleet: fleet.id, zones: [fleet.place, beyond] })
  expect(fleetView(g, rules, fleet.id, text, player)!.operation).toBe(
    `Patrol: ${zoneName(fleet.place)}, ${zoneName(beyond)}`,
  )
  // The Navy panel says what it does.
  expect(navyPanelView(g, rules, text, player).fleets[0]!.doing).toBe(
    `Patrolling ${zoneName(fleet.place)}`,
  )
  const convoy = act(
    act(g0, { type: 'openRoute', partner: 'dagoria', good: 'food', direction: 'sell' }),
    { type: 'startConvoy', fleet: fleet.id, route: 'route-1' },
  )
  expect(fleetView(convoy, rules, fleet.id, text, player)!.operation).toBe('Convoy to Dagoria')
  expect(navyPanelView(convoy, rules, text, player).fleets[0]!.doing).toBe('Convoying to Dagoria')
})

test('a convoy of a middleman route names both its ends', () => {
  const g0 = act(start(), {
    type: 'openRoute',
    partner: 'dagoria',
    good: 'food',
    direction: 'sell',
  })
  const fleet = ours(g0)
  const route = { ...g0.trade.routes[0]!, kind: 'middleman', seller: 'leon', buyer: 'dagoria' }
  const carried = { ...g0, trade: { ...g0.trade, routes: [route as Route] } }
  const menu = fleetView(carried, rules, fleet.id, text, player)!.operationMenu
  expect(menu.find((m) => m.id === 'convoy:route-1')!.label).toBe('Convoy Leon → Dagoria')
  const convoy = act(carried, { type: 'startConvoy', fleet: fleet.id, route: 'route-1' })
  expect(fleetView(convoy, rules, fleet.id, text, player)!.operation).toBe('Convoy Leon → Dagoria')
  expect(navyPanelView(convoy, rules, text, player).fleets[0]!.doing).toBe(
    'Convoying Leon → Dagoria',
  )
})

test('the Operation menu offers patrol, each sea route to convoy, raid and joining, greyed with reasons', () => {
  let g = act(start(), { type: 'openRoute', partner: 'dagoria', good: 'food', direction: 'sell' })
  const station = ours(g).place
  g = addFleet(g, rules, 'fleet-900', player, station, ['caravel'], 'torvik')
  g = act(g, { type: 'startPatrol', fleet: 'fleet-900', zones: [station] })
  const joined = g.navy.duties['fleet-900']!.operation
  const menu = (id: string, state = g) => fleetView(state, rules, id, text, player)!.operationMenu
  expect(menu(ours(g).id).map((m) => [m.id, m.label, m.refusal])).toEqual([
    ['patrol', 'Patrol…', null],
    ['convoy:route-1', 'Convoy to Dagoria', null],
    ['raid', 'Raid…', 'Not at war'],
    ['support', 'Landing support…', null],
    [`join:${joined}`, `Join Patrol: ${zoneName(station)}`, null],
  ])
  // A fleet isn't offered the operation it is on.
  expect(menu('fleet-900').map((m) => m.id)).toEqual([
    'patrol',
    'convoy:route-1',
    'raid',
    'support',
  ])
  // At war with Dagoria, raiding is open (its shore touches the station).
  const war = withWar(g, [player], ['dagoria'])
  expect(menu(ours(war).id, war).find((m) => m.id === 'raid')!.refusal).toBeNull()
  // Another country's fleet has no menu.
  expect(menu(fleetsOf(g, 'dagoria')[0]!.id)).toEqual([])
})

test('a naval battle with pirates names them Pirates', () => {
  const g = navalBattleDay(addPirateFleet(start(), rules, 'grey_reach', 2), rules, new Set())
  const battle = Object.values(g.navy.battles)[0]!
  const view = navalBattleView(g, rules, battle.id, text)!
  expect([view.attacker.name, view.defender.name]).toContain('Pirates')
})

test('a landing support operation reads its zone in the panel and the fleet', () => {
  const fleet = ours(start())
  const g = act(start(), { type: 'startSupport', fleet: fleet.id, zone: fleet.place })
  expect(fleetView(g, rules, fleet.id, text, player)!.operation).toBe(
    `Landing support: ${zoneName(fleet.place)}`,
  )
  expect(navyPanelView(g, rules, text, player).fleets[0]!.doing).toBe(
    `Supporting landings in ${zoneName(fleet.place)}`,
  )
})

test("a fleet's upkeep counts Gunpowder", () => {
  const g = withFinishedResearch(start(), rules, player, ['gunpowder_weapons'])
  const view = fleetView(g, rules, ours(g).id, text, player)!
  // 3 caravels and a galley: 1.9 gold × 1.25.
  expect(view.costs).toBe('Upkeep -2.4 gold, -0.9 food a month')
  expect(view.research).toEqual(['Gunpowder Weapons: Warship upkeep +25%'])
  expect(fleetView(start(), rules, ours(start()).id, text, player)!.research).toEqual([])
})

test('the naval power tooltip has a Research line', () => {
  const g = navalBattleDay(
    withFinishedResearch(battle(), rules, player, ['gunpowder_weapons']),
    rules,
    new Set(),
  )
  const tooltip = navalBattleView(g, rules, 'naval-battle-1', text)!.attacker.powerLines
  expect(tooltip.some((line) => /^Research \+\d+%$/.test(line))).toBe(true)
  const plain = navalBattleDay(battle(), rules, new Set())
  expect(
    navalBattleView(plain, rules, 'naval-battle-1', text)!.attacker.powerLines.some((l) =>
      l.startsWith('Research'),
    ),
  ).toBe(false)
})

const admiral = (id: string) => ({
  id,
  given: 'mira',
  family: 'venn',
  offense: 2,
  defense: 1,
  born: 0,
})

/** Seirone's admirals: adm-b idle, then adm-a leading fleet-901 (fighting, when `fighting`). */
function withAdmirals(fighting: boolean): GameState {
  let g = fighting
    ? battle()
    : addFleet(start(), rules, 'fleet-901', player, 'torvik', ['caravel'], 'torvik')
  const led = { ...g.navy.fleets['fleet-901']!, admiral: 'adm-a' }
  g = {
    ...g,
    navy: {
      ...g.navy,
      fleets: { ...g.navy.fleets, [led.id]: led },
      admirals: { ...g.navy.admirals, [player]: [admiral('adm-b'), admiral('adm-a')] },
    },
  }
  return g
}

test('the admiral list: every admiral with where they are, then No admiral', () => {
  const g = withAdmirals(false)
  const fleet = ours(g)
  const led = g.navy.fleets['fleet-901']!
  const admirals = fleetView(g, rules, fleet.id, text, player)!.admirals!
  expect(admirals.map((a) => [a.id, a.where, a.current, a.refusal])).toEqual([
    ['adm-b', 'Idle', false, null],
    ['adm-a', fleetTitle(g, text, led), false, null],
    [null, '', true, null],
  ])
  expect(admirals[0]!.command).toEqual({ type: 'assignAdmiral', admiral: 'adm-b', fleet: fleet.id })
  expect(admirals[1]!.command).toEqual({ type: 'assignAdmiral', admiral: 'adm-a', fleet: fleet.id })
  expect(admirals[2]!.command).toBeNull()
  const theirs = fleetView(g, rules, led.id, text, player)!.admirals!
  expect(theirs[1]).toMatchObject({ id: 'adm-a', current: true, command: null })
  expect(theirs[2]!.command).toEqual({ type: 'unassignAdmiral', admiral: 'adm-a' })
  const leon = fleetsOf(g, 'leon')[0]!
  expect(fleetView(g, rules, leon.id, text, player)!.admirals).toBeNull()
})

test('an admiral whose fleet is in battle is greyed with the reason', () => {
  const g = withAdmirals(true)
  const admirals = fleetView(g, rules, ours(g).id, text, player)!.admirals!
  expect(admirals.map((a) => a.refusal)).toEqual([null, 'In battle', null])
})

test('a fleet shows its attack and defense with its admiral, and each ship type its stats', () => {
  const g = start()
  const fleet = ours(g)
  const hired = {
    ...g,
    navy: {
      ...g.navy,
      admirals: {
        ...g.navy.admirals,
        [player]: [admiral('adm-x')],
      },
      fleets: { ...g.navy.fleets, [fleet.id]: { ...fleet, admiral: 'adm-x' } },
    },
  }
  const view = fleetView(hired, rules, fleet.id, text, player)!
  expect(view.strength.attack.lines).toContain('Admiral ×1.2')
  expect(view.strength.attack.lines.at(-1)).toBe(
    `= ${view.strength.attack.text.replace('Attack ', '')}`,
  )
  const caravel = rules.navy.ships.find((x) => x.id === 'caravel')!
  expect(view.ships.find((x) => x.type === 'caravel')!.statsText).toBe(
    `Attack ${caravel.attack / 1e6} · Defense ${caravel.defense / 1e6}`,
  )
})
