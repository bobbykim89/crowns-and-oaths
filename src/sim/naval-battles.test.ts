import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed, mul, mulWide, ONE, percent, ratio } from './fixed'
import { newGame, type GameState } from './game'
import { lossRatio } from './battles'
import type { Commander } from './military'
import {
  carrackExtra,
  fleetPower,
  navalBattleDay,
  navalSidePower,
  takeHullDamage,
} from './naval-battles'
import { maxFleetMorale, PIRATES, withFleets, type NavalBattle, type Ship } from './navy'
import { navyDay } from './navy-day'
import { shipOf, type ShipType } from './navy-rules'
import { makePeace, separatePeace } from './peace'
import { addPirateFleet } from './pirates'
import {
  addFleet,
  setStock,
  withBuildings,
  withMilitaryPort,
  withResearchBonuses,
  withSouthPort,
  withWar,
} from './test-rules'

const rules = withSouthPort()

/** North with a military port at e, south with one at c, at peace, played as north. */
function peaceful(seed = 1): GameState {
  const s = withMilitaryPort(newGame(rules, seed, 'north'), 'e')
  return setStock(setStock(s, 'north', 'gold', fixed(1000)), 'south', 'gold', fixed(1000))
}
const atWar = (seed = 1) => withWar(peaceful(seed), ['north'], ['south'])

function days(state: GameState, n: number): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = { ...navyDay(s, rules), day: s.day + 1 }
  return s
}

function apply(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const hullOf = (s: GameState, ids: readonly string[]) =>
  ids.reduce((sum, id) => sum + s.navy.fleets[id]!.ships.reduce((h, x) => h + x.hull, 0), 0)

/** `state` with naval battle `naval-battle-1` in `zone` between fleets already there. */
function withBattle(
  state: GameState,
  zone: string,
  attackers: readonly string[],
  defenders: readonly string[],
  extra: Partial<NavalBattle> = {},
): GameState {
  const side = (ids: readonly string[]) => {
    const brought: Record<string, number> = {}
    for (const id of ids) {
      const fleet = state.navy.fleets[id]!
      brought[fleet.country] = (brought[fleet.country] ?? 0) + fleet.ships.length
    }
    return { fleets: ids, startHull: hullOf(state, ids), lostHull: 0, sunk: 0, brought }
  }
  const battle: NavalBattle = {
    id: 'naval-battle-1',
    zone,
    day: 0,
    attacker: side(attackers),
    defender: side(defenders),
    joining: [],
    last: null,
    ...extra,
  }
  return { ...state, navy: { ...state.navy, battles: { [battle.id]: battle } } }
}
const theBattle = (s: GameState) => s.navy.battles['naval-battle-1']!
const fight = (s: GameState) => navalBattleDay(s, rules, new Set())

const ship = (type: ShipType, hull = shipOf(rules, type).hull, id: string = type): Ship => ({
  id,
  type,
  hull,
  home: 'e',
})

/** An admiral with `offense` and 1 defense, 30 years old. */
function anAdmiral(state: GameState, offense: number): Commander {
  return {
    id: 'adm-1',
    given: 'aldric',
    family: 'venn',
    offense,
    defense: 1,
    born: state.day - 30 * 360,
  }
}
function hire(state: GameState, country: string, fleet: string, offense: number): GameState {
  const admiral = anAdmiral(state, offense)
  return {
    ...state,
    navy: {
      ...state.navy,
      admirals: { ...state.navy.admirals, [country]: [admiral] },
      fleets: {
        ...state.navy.fleets,
        [fleet]: { ...state.navy.fleets[fleet]!, admiral: admiral.id },
      },
    },
  }
}

const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice') as unknown as Record<
    string,
    unknown
  >[]

/** North's five caravels against south's one, worn to `morale`, in north_sea; `extra` edits the battle. */
function lopsided(morale: number, extra: Partial<NavalBattle> = {}, s0 = atWar()): GameState {
  let s = addFleet(s0, rules, 'fleet-1', 'north', 'north_sea', Array(5).fill('caravel'))
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c', { morale })
  return withBattle(s, 'north_sea', ['fleet-1'], ['fleet-2'], extra)
}

// Meeting.

test("a fleet entering an enemy's zone stops and attacks", () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c')
  s = apply(s, { type: 'moveFleet', fleet: 'fleet-1', to: 'south_sea' })
  s = days(s, 7)
  expect(s.navy.fleets['fleet-1']).toMatchObject({ place: 'north_deep', path: [] })
  const battle = Object.values(s.navy.battles)[0]!
  expect([battle.zone, battle.attacker.fleets, battle.defender.fleets]).toEqual([
    'north_deep',
    ['fleet-1'],
    ['fleet-2'],
  ])
})

test('a neutral fleet in the zone neither blocks the battle nor joins it', () => {
  // West is in nobody's war. Its fleet sorts first (fleet-0) in one case and last (fleet-3) in the other.
  for (const neutral of ['fleet-0', 'fleet-3']) {
    let s = addFleet(atWar(), rules, neutral, 'west', 'north_deep', ['caravel'], 'c')
    s = addFleet(s, rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
    s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c')
    s = apply(s, { type: 'moveFleet', fleet: 'fleet-1', to: 'south_sea' })
    s = days(s, 7)
    expect(s.navy.fleets['fleet-1'], neutral).toMatchObject({ place: 'north_deep', path: [] })
    const battle = Object.values(s.navy.battles)[0]
    expect([battle?.attacker.fleets, battle?.defender.fleets], neutral).toEqual([
      ['fleet-1'],
      ['fleet-2'],
    ])
  }
})

test('in a three-way war a naval battle takes two of the enemies, never two at war on one side', () => {
  let s = withWar(withWar(atWar(), ['north'], ['west']), ['south'], ['west'])
  s = addFleet(s, rules, 'fleet-1', 'north', 'north_deep', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c')
  s = addFleet(s, rules, 'fleet-3', 'west', 'north_deep', ['caravel'], 'c')
  const battle = Object.values(fight(s).navy.battles)[0]
  expect([battle?.attacker.fleets, battle?.defender.fleets]).toEqual([['fleet-1'], ['fleet-2']])
})

test('a fleet joins a naval battle only on a side where it is at war with every enemy and no friend', () => {
  // North fights south and east together; west, at war with north and south, fits neither side.
  let s = withWar(peaceful(), ['north'], ['south', 'east'])
  s = addFleet(s, rules, 'fleet-1', 'north', 'north_deep', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c')
  s = addFleet(s, rules, 'fleet-3', 'east', 'north_deep', ['caravel'], 'c')
  s = addFleet(s, rules, 'fleet-4', 'west', 'north_deep', ['caravel'], 'c')
  s = withBattle(s, 'north_deep', ['fleet-1'], ['fleet-2', 'fleet-3'])
  const torn = fight(withWar(s, ['west'], ['north', 'south']))
  expect(torn.navy.battles['naval-battle-1']?.joining).toEqual([])
  const ally = fight(withWar(s, ['west'], ['north']))
  expect(ally.navy.battles['naval-battle-1']?.joining).toEqual([
    { fleet: 'fleet-4', side: 'defender' },
  ])
})

test('a retreating fleet starts no battle', () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_deep', ['caravel'], 'e', {
    retreating: true,
    path: ['north_sea', 'e'],
  })
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c')
  expect(days(s, 1).navy.battles).toEqual({})
})

test('docked fleets never fight', () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'e', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  expect(days(s, 3).navy.battles).toEqual({})
})

test('fleets at peace never fight', () => {
  let s = addFleet(peaceful(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  expect(days(s, 3).navy.battles).toEqual({})
})

// Power.

test('power counts hull share, terrain, admiral and range', () => {
  /** North's `ships` attacking south's caravel in `zone`, the attacker's power on a die of 3. */
  const power = (
    zone: string,
    ships: ShipType[],
    edit = (s: GameState) => s,
    side = 'attacker',
  ) => {
    let s = addFleet(atWar(), rules, 'fleet-1', 'north', zone, ships)
    s = addFleet(s, rules, 'fleet-2', 'south', zone, ['caravel'], 'c')
    s = edit(withBattle(s, zone, ['fleet-1'], ['fleet-2']))
    return navalSidePower(s, rules, theBattle(s), side as 'attacker', 3)
  }
  expect(power('north_sea', ['galley']).total).toBe(fixed(7.5))
  const defending = (s: GameState) => withBattle(s, 'north_deep', ['fleet-2'], ['fleet-1'])
  expect(power('north_deep', ['carrack'], defending, 'defender').total).toBe(fixed(6.6))
  expect(power('north_sea', ['caravel'], (s) => hire(s, 'north', 'fleet-1', 3)).total).toBe(
    fixed(3.9),
  )
  const away = (s: GameState) => ({
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, 'fleet-1': { ...s.navy.fleets['fleet-1']!, daysAway: 61 } },
    },
  })
  expect(power('north_sea', ['caravel'], away).total).toBe(fixed(1.5))
  const halfHull = (s: GameState) => {
    const f = s.navy.fleets['fleet-1']!
    const ships = f.ships.map((x) => ({ ...x, hull: x.hull / 2 }))
    return { ...s, navy: { ...s.navy, fleets: { ...s.navy.fleets, 'fleet-1': { ...f, ships } } } }
  }
  expect(power('north_sea', ['caravel'], halfHull).total).toBe(fixed(1.5))
})

test('carracks take +50% damage scaled by the enemy galley share unless matched by caravels', () => {
  expect(carrackExtra(rules, [ship('carrack')], [ship('galley'), ship('galley')])).toBe(percent(50))
  expect(carrackExtra(rules, [ship('carrack')], [ship('galley'), ship('caravel')])).toBe(
    percent(25),
  )
  expect(carrackExtra(rules, [ship('carrack'), ship('caravel')], [ship('galley')])).toBe(0)
  expect(carrackExtra(rules, [ship('caravel')], [ship('galley')])).toBe(0)
})

test('damage goes to one ship at a time, most damaged first, and sinks it at 0', () => {
  const ships = [
    ship('caravel', fixed(20), 'a'),
    ship('caravel', fixed(5), 'b'),
    ship('caravel', fixed(10), 'c'),
  ]
  expect(takeHullDamage(rules, ships, fixed(12), 0)).toEqual({
    ships: [ship('caravel', fixed(20), 'a'), ship('caravel', fixed(3), 'c')],
    sunk: 1,
  })
  expect(takeHullDamage(rules, [ship('carrack', fixed(10))], fixed(4), percent(50))).toEqual({
    ships: [ship('carrack', fixed(4))],
    sunk: 0,
  })
})

// A day of battle.

test('the defender takes 3% of its hull × the ratio and the attacker 3% ÷ it', () => {
  const s = fight(lopsided(fixed(20)))
  const last = theBattle(s).last!
  const r = lossRatio(rules, last.attacker.power.total, last.defender.power.total)
  expect(r).toBe(fixed(3))
  expect(last.defender.damage).toBe(mul(mul(fixed(20), percent(3)), r))
  expect(last.attacker.damage).toBe(ratio(mul(fixed(100), percent(3)), r))
  expect(hullOf(s, ['fleet-2'])).toBe(fixed(20) - last.defender.damage)
  expect(theBattle(s).defender.lostHull).toBe(last.defender.damage)
  expect(theBattle(s).day).toBe(1)
})

test("morale drains 1 × the enemy's power ratio, within 1/3..3", () => {
  const s = fight(lopsided(fixed(20)))
  const last = theBattle(s).last!
  expect(last.defender.moraleLost).toBe(fixed(3))
  expect(last.attacker.moraleLost).toBe(
    mulWide(fixed(1), lossRatio(rules, last.defender.power.total, last.attacker.power.total)),
  )
  expect(last.attacker.moraleLost).toBe(ratio(fixed(1), fixed(3)))
  expect(s.navy.fleets['fleet-2']!.morale).toBe(fixed(17))
})

test('splitting a side into more fleets gives it no more morale to lose', () => {
  // The same two caravels against south's one: as one fleet, or as two one-ship fleets.
  const share = (s: GameState, ids: string[]) => {
    const fleets = ids.map((id) => s.navy.fleets[id]!)
    const max = fleets.reduce((sum, f) => sum + maxFleetMorale(rules, f), 0)
    return ratio(
      fleets.reduce((sum, f) => sum + f.morale, 0),
      max,
    )
  }
  let one = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel', 'caravel'])
  one = addFleet(one, rules, 'fleet-3', 'south', 'north_sea', ['caravel'], 'c')
  one = fight(withBattle(one, 'north_sea', ['fleet-1'], ['fleet-3']))
  let two = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  two = addFleet(two, rules, 'fleet-2', 'north', 'north_sea', ['caravel'])
  two = addFleet(two, rules, 'fleet-3', 'south', 'north_sea', ['caravel'], 'c')
  two = fight(withBattle(two, 'north_sea', ['fleet-1', 'fleet-2'], ['fleet-3']))
  expect(theBattle(two).last!.attacker.moraleLost).toBe(theBattle(one).last!.attacker.moraleLost)
  expect(share(two, ['fleet-1', 'fleet-2'])).toBe(share(one, ['fleet-1']))
  expect(share(one, ['fleet-1'])).toBeLessThan(ONE)
})

// The end.

test('a side beaten in the first 2 days is sunk entirely', () => {
  const s = fight(lopsided(fixed(1)))
  expect(s.navy.battles).toEqual({})
  expect(s.navy.fleets['fleet-2']).toBeUndefined()
})

test('a side under 10% of its starting hull is sunk entirely', () => {
  const s = fight(
    lopsided(fixed(1), {
      day: 5,
      defender: {
        fleets: ['fleet-2'],
        startHull: fixed(300),
        lostHull: 0,
        sunk: 0,
        brought: { south: 1 },
      },
    }),
  )
  expect(s.navy.fleets['fleet-2']).toBeUndefined()
})

test('otherwise a beaten side retreats to its nearest friendly port at 0 morale', () => {
  const s = fight(lopsided(fixed(1), { day: 5 }))
  expect(s.navy.battles).toEqual({})
  expect(s.navy.fleets['fleet-2']).toMatchObject({
    retreating: true,
    morale: 0,
    path: ['north_deep', 'south_sea', 'c'],
  })
})

test('a beaten side with no friendly port to reach is sunk', () => {
  const noPort = withBuildings(atWar(), 'c', ['royal_palace', 'trading_port', 'shipyard'])
  const s = fight(lopsided(fixed(1), { day: 5 }, noPort))
  expect(s.navy.fleets['fleet-2']).toBeUndefined()
})

test("a sunk fleet's admiral is captured or killed by the dice", () => {
  /** North's fleet with an admiral sunk by south's five caravels, on `seed`'s dice. */
  const lose = (seed: number) => {
    let s = addFleet(atWar(seed), rules, 'fleet-1', 'north', 'north_sea', ['caravel'], 'e', {
      morale: fixed(1),
    })
    s = hire(s, 'north', 'fleet-1', 2)
    s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', Array(5).fill('caravel'), 'c')
    return fight(withBattle(s, 'north_sea', ['fleet-2'], ['fleet-1']))
  }
  const outcomes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(lose)
  const captured = outcomes.filter((s) => s.war.wars[0]!.captives.length > 0)
  const killed = outcomes.filter((s) => s.war.wars[0]!.captives.length === 0)
  expect(captured.length).toBeGreaterThan(0)
  expect(killed.length).toBeGreaterThan(0)
  for (const s of outcomes) {
    expect(s.navy.fleets['fleet-1']).toBeUndefined()
    expect(s.navy.admirals.north).toEqual([])
  }
  expect(captured[0]!.war.wars[0]!.captives).toEqual([
    expect.objectContaining({ id: 'adm-1', offense: 2, admiral: true }),
  ])
  expect(notices(captured[0]!)).toContainEqual(
    expect.objectContaining({ notice: 'admiralGone', how: 'captured' }),
  )
  expect(notices(killed[0]!)).toContainEqual(
    expect.objectContaining({ notice: 'admiralGone', how: 'killed' }),
  )
})

test('a player admiral sunk by pirates is killed, never captured', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let s = addFleet(peaceful(seed), rules, 'fleet-1', 'north', 'north_sea', ['caravel'], 'e', {
      morale: fixed(1),
    })
    s = hire(s, 'north', 'fleet-1', 2)
    s = addPirateFleet(s, rules, 'north_sea', 4)
    const pirate = Object.values(s.navy.fleets).find((f) => f.country === PIRATES)!
    const after = fight(withBattle(s, 'north_sea', [pirate.id], ['fleet-1']))
    expect(after.navy.fleets['fleet-1']).toBeUndefined()
    expect(notices(after)).toContainEqual(
      expect.objectContaining({ notice: 'admiralGone', how: 'killed' }),
    )
  }
})

test('a won naval battle adds 1 war point, 3 when the loser was sunk entirely', () => {
  expect(fight(lopsided(fixed(1))).war.wars[0]!.battles).toBe(fixed(3))
  expect(fight(lopsided(fixed(1), { day: 5 })).war.wars[0]!.battles).toBe(fixed(1))
})

test("peace ends the sides' naval battles", () => {
  const s = makePeace(lopsided(fixed(20)), rules, 'north', {
    war: 'war-1',
    provinces: [],
    terms: [],
  })
  expect(s.navy.battles).toEqual({})
})

test("peace ends a naval battle whose side's first-listed fleet sank today", () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-3', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withBattle(s, 'north_sea', ['fleet-1', 'fleet-3'], ['fleet-2'])
  // Fleet 1 sank: it stays on the battle's list until the next day's join.
  s = withFleets(s, { 'fleet-1': null })
  const after = makePeace(s, rules, 'north', { war: 'war-1', provinces: [], terms: [] })
  expect(after.navy.battles).toEqual({})
})

/** `withSouthPort`, with a third country, east, holding no land. */
const withEastToo = withSouthPort((x) => {
  x.countries.push('east')
  x.dynasty.realms.east = { government: 'empire', culture: 'test' }
  x.start.dynasties.east = JSON.parse(JSON.stringify(Object.values(x.start.dynasties)[0])) as never
})

test("a separate peace takes the leaver's fleets out of a naval battle its ally fights on", () => {
  // North and east against south at sea; east leaves the war.
  const r = withEastToo
  let s = withWar(newGame(r, 1, 'north'), ['north', 'east'], ['south'])
  s = addFleet(s, r, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, r, 'fleet-3', 'east', 'north_sea', ['caravel', 'caravel'])
  s = addFleet(s, r, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withBattle(s, 'north_sea', ['fleet-1', 'fleet-3'], ['fleet-2'])
  const after = separatePeace(s, r, 'east', 'war-1')
  const battle = after.navy.battles['naval-battle-1']!
  expect(battle.attacker.fleets).toEqual(['fleet-1'])
  expect(battle.attacker.startHull).toBe(hullOf(s, ['fleet-1']))
  expect(battle.attacker.brought).toEqual({ north: 1 })
})

test('a naval battle shared across wars counts in each of them', () => {
  // South (war-1 with north, war-2 with east) sinks a worn north fleet and a worn east fleet on day 1.
  const r = withEastToo
  let s = withWar(withWar(newGame(r, 1, 'north'), ['south'], ['north']), ['south'], ['east'])
  s = addFleet(s, r, 'fleet-2', 'south', 'north_sea', Array(5).fill('caravel'), 'c')
  s = addFleet(s, r, 'fleet-1', 'north', 'north_sea', ['caravel'], 'e', { morale: fixed(1) })
  s = addFleet(s, r, 'fleet-3', 'east', 'north_sea', ['caravel'], 'e', { morale: fixed(1) })
  s = withBattle(s, 'north_sea', ['fleet-2'], ['fleet-1', 'fleet-3'])
  const after = navalBattleDay(s, r, new Set())
  expect(after.navy.fleets['fleet-1']).toBeUndefined()
  expect(after.navy.fleets['fleet-3']).toBeUndefined()
  const won = r.military.war.battlePoints.annihilated
  expect(after.war.wars.map((w) => [w.id, w.battles])).toEqual([
    ['war-1', won],
    ['war-2', won],
  ])
})

test('ransom returns a captured admiral to the admirals', () => {
  const s0 = atWar()
  const admiral = anAdmiral(s0, 2)
  const s = {
    ...s0,
    war: {
      ...s0.war,
      wars: [{ ...s0.war.wars[0]!, captives: [{ ...admiral, admiral: true, country: 'north' }] }],
    },
  } as GameState
  const freed = makePeace(s, rules, 'north', {
    war: 'war-1',
    provinces: [],
    terms: ['returnCaptives'],
  })
  expect(freed.navy.admirals.north).toEqual([admiral])
  expect(freed.military.commanders.north ?? []).not.toContainEqual(
    expect.objectContaining({ id: 'adm-1' }),
  )
})

test('the player gets a result notice with ships sunk on both sides', () => {
  const s = fight(lopsided(fixed(1)))
  expect(notices(s)).toContainEqual(
    expect.objectContaining({
      notice: 'navalBattle',
      zone: 'north_sea',
      won: true,
      enemy: 'south',
      sunk: 0,
      enemySunk: 1,
      loserFate: 'sunk',
    }),
  )
})

/** North's `ships` attacking (or defending against) south's caravel in north_sea, on a die of 3. */
function gunpowder(side: 'attacker' | 'defender', bonuses: Record<string, number>) {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withResearchBonuses(s, 'north', bonuses)
  s =
    side === 'attacker'
      ? withBattle(s, 'north_sea', ['fleet-1'], ['fleet-2'])
      : withBattle(s, 'north_sea', ['fleet-2'], ['fleet-1'])
  return navalSidePower(s, rules, theBattle(s), side, 3)
}

test("Gunpowder raises a caravel's attack", () => {
  const power = gunpowder('attacker', { 'ship.caravel.attack': percent(150) })
  expect(power.research).toBe(percent(150))
  // The caravel's 3 attack fights as 7.5.
  expect(power.total).toBe(fixed(7.5))
  expect(gunpowder('attacker', {}).research).toBe(0)
})

test('defense is unchanged', () => {
  const power = gunpowder('defender', { 'ship.caravel.attack': percent(150) })
  expect(power.research).toBe(0)
  expect(power.total).toBe(gunpowder('defender', {}).total)
})

/** North's one `type` attacking (or defending against) south's caravel in north_sea, on a die of 3. */
function armed(type: ShipType, side: 'attacker' | 'defender', bonuses: Record<string, number>) {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', [type])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withResearchBonuses(s, 'north', bonuses)
  s =
    side === 'attacker'
      ? withBattle(s, 'north_sea', ['fleet-1'], ['fleet-2'])
      : withBattle(s, 'north_sea', ['fleet-2'], ['fleet-1'])
  return navalSidePower(s, rules, theBattle(s), side, 3)
}

test('a galleon attacks as a carrack after Gunpowder Weapons, with or without Naval Gunnery', () => {
  const galleon = armed('galleon', 'attacker', {})
  const carrack = armed('carrack', 'attacker', { 'ship.carrack.attack': percent(100) })
  expect(galleon.research).toBe(percent(100))
  expect([galleon.research, galleon.total]).toEqual([carrack.research, carrack.total])
  // Naval Gunnery I, then I to III: +10% a level, as for carracks.
  const gunnery = (level: number) =>
    armed('galleon', 'attacker', { 'ship.galleon.attack': percent(10 * level) })
  expect(gunnery(1).research).toBe(percent(110))
  expect(gunnery(3).research).toBe(percent(130))
  expect(gunnery(3).total).toBe(
    armed('carrack', 'attacker', { 'ship.carrack.attack': percent(130) }).total,
  )
  // Its defense takes none of it.
  expect(armed('galleon', 'defender', {}).research).toBe(0)
})

test('the carrack rule counts carracks only; a galleon matches no carrack', () => {
  expect(carrackExtra(rules, [ship('carrack'), ship('galleon')], [ship('galley')])).toBe(
    percent(50),
  )
  expect(carrackExtra(rules, [ship('galleon')], [ship('galley')])).toBe(0)
})

test('pirates take no research', () => {
  let s = addFleet(peaceful(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addPirateFleet(s, rules, 'north_sea', 2)
  const pirate = Object.values(s.navy.fleets).find((f) => f.country === PIRATES)!
  s = withBattle(s, 'north_sea', [pirate.id], ['fleet-1'])
  const withPirateResearch: GameState = {
    ...s,
    research: {
      ...s.research,
      [PIRATES]: {
        ...s.research.north!,
        bonuses: { 'ship.caravel.attack': percent(150), 'ship.galley.attack': percent(150) },
      },
    },
  }
  const power = navalSidePower(withPirateResearch, rules, theBattle(s), 'attacker', 3)
  expect(power.research).toBe(0)
  expect(power.total).toBe(navalSidePower(s, rules, theBattle(s), 'attacker', 3).total)
})

test("ship research multiplies a ship's attack, terrain and all", () => {
  // A galley's 5 attack at +20% is 6, and its coastal +50% makes 9.
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['galley'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = withResearchBonuses(s, 'north', { 'ship.galley.attack': percent(20) })
  s = withBattle(s, 'north_sea', ['fleet-1'], ['fleet-2'])
  const power = navalSidePower(s, rules, theBattle(s), 'attacker', 3)
  expect(power.total).toBe(fixed(9))
  expect(power.research).toBe(percent(20))
})

// The campaign record.

/** Fights `s`'s naval battle to its end, at most `days` days. */
function fightOut(state: GameState, max = 60): GameState {
  let s = state
  for (let i = 0; i < max && Object.keys(s.navy.battles).length > 0; i++) s = fight(s)
  return s
}

test("a naval battle: each country's ships lost, and the enemy's credited to the other side", () => {
  const s = fightOut(lopsided(fixed(0.5)))
  expect(Object.keys(s.navy.battles)).toEqual([])
  const shipsLeft = (country: string) =>
    Object.values(s.navy.fleets)
      .filter((f) => f.country === country)
      .reduce((n, f) => n + f.ships.length, 0)
  const northLost = 5 - shipsLeft('north')
  const southLost = 1 - shipsLeft('south')
  expect(southLost).toBe(1)
  expect(s.records.north!.ships).toMatchObject({ lost: northLost, sunk: southLost })
  expect(s.records.south!.ships).toMatchObject({ lost: southLost, sunk: northLost })
})

test("a naval battle records the ships each country brought, and each joining fleet's", () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_deep', ['caravel', 'caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_deep', ['caravel'], 'c', { morale: fixed(20) })
  const begun = fight(s)
  const battle = Object.values(begun.navy.battles)[0]!
  expect(battle.attacker.brought).toEqual({ north: 2 })
  expect(battle.defender.brought).toEqual({ south: 1 })
  let joining = withWar(begun, ['east'], ['north'])
  joining = addFleet(joining, rules, 'fleet-3', 'east', 'north_deep', ['caravel', 'caravel'], 'c')
  const joined = fight(fight(joining))
  const after = Object.values(joined.navy.battles)[0]!
  expect(after.defender.fleets).toContain('fleet-3')
  expect(after.defender.brought).toEqual({ south: 1, east: 2 })
})

test('ships sunk go to each ally by the ships it brought, not the ships it has left', () => {
  const r = withEastToo
  let s = withWar(newGame(r, 1, 'north'), ['north', 'east'], ['south'])
  s = addFleet(s, r, 'fleet-1', 'north', 'north_sea', Array(3).fill('caravel'))
  s = addFleet(s, r, 'fleet-3', 'east', 'north_sea', ['caravel'])
  s = addFleet(s, r, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c', { morale: fixed(0.5) })
  s = withBattle(s, 'north_sea', ['fleet-1', 'fleet-3'], ['fleet-2'])
  const battle = theBattle(s)
  s = withBattle(s, 'north_sea', ['fleet-1', 'fleet-3'], ['fleet-2'], {
    attacker: { ...battle.attacker, brought: { north: 1, east: 3 } },
  })
  let after = s
  for (let i = 0; i < 60 && Object.keys(after.navy.battles).length > 0; i++) {
    after = navalBattleDay(after, r, new Set())
  }
  expect(after.navy.fleets['fleet-2']).toBeUndefined()
  expect(after.records.east!.ships.sunk).toBe(1)
  expect(after.records.north!.ships.sunk).toBe(0)
})

test('beating pirates is piracy stopped, and pirates keep no record', () => {
  let s = addFleet(peaceful(), rules, 'fleet-1', 'north', 'north_sea', Array(6).fill('carrack'))
  s = addPirateFleet(s, rules, 'north_sea', 1)
  const pirate = Object.values(s.navy.fleets).find((f) => f.country === PIRATES)!
  s = fightOut(withBattle(s, 'north_sea', ['fleet-1'], [pirate.id]))
  expect(s.navy.fleets[pirate.id]).toBeUndefined()
  expect(s.records.north!.piracyStopped).toBe(1)
  expect(s.records.north!.ships.sunk).toBe(1)
  expect(s.records[PIRATES]).toBeUndefined()
})

test("a fleet's power is its ships' stat × hull share, its range and its admiral", () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel', 'caravel'])
  s = hire(s, 'north', 'fleet-1', 3)
  const fleet = s.navy.fleets['fleet-1']!
  const attack = fleetPower(s, rules, fleet, 'attack')
  const caravel = shipOf(rules, 'caravel')
  expect(attack.ships).toBe(caravel.attack * 2)
  expect(attack.admiral).toBe(fixed(1.3))
  expect(attack.range).toBe(ONE)
  expect(attack.total).toBe(mulWide(caravel.attack * 2, fixed(1.3)))
  const away = { ...fleet, daysAway: 61 }
  expect(fleetPower(s, rules, away, 'attack').range).toBe(rules.navy.range.penalty)
})

test('a fleet alone in a naval battle matches its power when terrain and morale add nothing', () => {
  let s = addFleet(atWar(), rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  s = addFleet(s, rules, 'fleet-2', 'south', 'north_sea', ['caravel'], 'c')
  s = hire(withBattle(s, 'north_sea', ['fleet-1'], ['fleet-2']), 'north', 'fleet-1', 3)
  // Roll 3 is the die's ×1.
  expect(navalSidePower(s, rules, theBattle(s), 'attacker', 3).total).toBe(
    fleetPower(s, rules, s.navy.fleets['fleet-1']!, 'attack').total,
  )
})

test('a pirate fleet has no research, and a fleet with every hull at 0 has power 0', () => {
  const s = addPirateFleet(atWar(), rules, 'north_sea', 1)
  const pirate = Object.values(s.navy.fleets).find((f) => f.country === PIRATES)!
  expect(fleetPower(s, rules, pirate, 'attack').research).toBe(0)
  const sunk = { ...pirate, ships: pirate.ships.map((x) => ({ ...x, hull: 0 })) }
  const none = fleetPower(s, rules, sunk, 'attack')
  expect([none.ships, none.total]).toEqual([0, 0])
})
