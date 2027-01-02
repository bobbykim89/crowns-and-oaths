import { expect, test } from 'vitest'
import { armyBudget, armyDue, armyOrder, isRich, recruitMoves, upkeepOf } from './ai-armies'
import { aiDay, thinksToday } from './ai'
import { emptyLedger } from './economy-state'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { placeRegiment, REBELS, supplyLimit } from './military'
import { applyMilitaryCommand, militaryCommandRefusal } from './military-commands'
import { ownedBy } from './ownership'
import {
  addArmy,
  addBattle,
  mastersAiRules,
  onlyArmies,
  seironeRules,
  setStock,
  testRules,
  withRegionValue,
  withEast,
  withProvince,
  withRules,
  withWar,
} from './test-rules'

const rules = testRules()

/** No armies, no player, the AI on. */
const empty = (r: GameRules = rules): GameState => onlyArmies(newGame(r, 1, null, { ai: true }), [])
const army = (s: GameState, id: string) => s.military.armies[id]!
/** North, south's rival, with ten knights at a: a threat south recruits to match. */
const menaced = (s: GameState): GameState =>
  addArmy(
    s,
    rules,
    'army-9',
    'north',
    'a',
    Array.from({ length: 10 }, () => 'knight'),
  )
/** `country` with manpower for ten regiments. */
const manned = (s: GameState, country: string): GameState => ({
  ...s,
  countries: {
    ...s.countries,
    [country]: { ...s.countries[country]!, manpowerPool: fixed(10_000) },
  },
})

/** `country`'s last month earning `tax` gold in taxes and paying `navy` for its warships. */
function earning(s: GameState, country: string, tax: number, navy = 0): GameState {
  const ledger = emptyLedger()
  const here = s.countries[country]!
  const lastMonth = { ...ledger, gold: { ...ledger.gold, tax: fixed(tax), navy: -fixed(navy) } }
  return { ...s, countries: { ...s.countries, [country]: { ...here, lastMonth } } }
}

test('the army budget is the profile share of income, less what the other monthly bills leave no room for', () => {
  const rich = setStock(empty(), 'south', 'gold', fixed(100))
  // Income 10: the 40% share, 4.
  expect(armyBudget(earning(rich, 'south', 10), rules, 'south')).toBe(fixed(4))
  // Warships cost 8 of the 10: 2 is left.
  expect(armyBudget(earning(rich, 'south', 10, 8), rules, 'south')).toBe(fixed(2))
  // In debt by 30, a sixth of it (the reserve months) is paid back from what's left: 10 − 2 − 5 = 3.
  const owing = setStock(earning(empty(), 'south', 10, 2), 'south', 'gold', -fixed(30))
  expect(armyBudget(owing, rules, 'south')).toBe(fixed(3))
  // Bills past the income leave nothing.
  expect(armyBudget(earning(rich, 'south', 10, 12), rules, 'south')).toBe(0)
})

/** `s` with south's savings at these amounts, in the order army, navy, building, trade. */
function saving(s: GameState, [army, navy, building, trade]: readonly number[]): GameState {
  const shares = rules.ai.profiles.find((p) => p.id === 'southern')!.priorities
  const savings = {
    shares,
    saved: {
      army: fixed(army!),
      navy: fixed(navy!),
      building: fixed(building!),
      trade: fixed(trade!),
    },
    counted: { army: 0, navy: 0, building: 0, trade: 0 },
  }
  return {
    ...s,
    countries: { ...s.countries, south: { ...s.countries.south!, savings } },
  }
}

test('the army’s share is of the income before imports, and is the month’s, not the profile’s', () => {
  // Tax 100, 30 of it spent on minerals from abroad: 40% of 100, not of 70.
  const s = setStock(earning(empty(), 'south', 100), 'south', 'gold', fixed(100))
  const here = s.countries.south!
  const gold = { ...here.lastMonth!.gold, trade: -fixed(30) }
  const lastMonth = { ...here.lastMonth!, gold, imports: fixed(30) }
  const buying = {
    ...s,
    countries: { ...s.countries, south: { ...here, lastMonth } },
  }
  expect(armyBudget(buying, rules, 'south')).toBe(fixed(40))
  const thought = saving(s, [0, 0, 0, 0])
  const south = thought.countries.south!
  const shares = { ...south.savings!.shares, army: percent(65) }
  const atWar = {
    ...thought,
    countries: {
      ...thought.countries,
      south: { ...south, savings: { ...south.savings!, shares } },
    },
  }
  expect(armyBudget(atWar, rules, 'south')).toBe(fixed(65))
})

test('a country where no province earns has no army budget, and sheds its army in debt', () => {
  let s = earning(empty(), 'south', 100)
  s = setStock(addArmy(s, rules, 'army-1', 'south', 'c', ['knight']), 'south', 'gold', -fixed(1))
  expect(armyBudget(s, rules, 'south')).toBeGreaterThan(0)
  for (const p of ownedBy(s, rules, 'south')) s = withProvince(s, p.key, { revolt: true })
  expect(armyBudget(s, rules, 'south')).toBe(0)
  // Last month's income would have kept the knight a month longer.
  while (!thinksToday(s, rules, 'south')) s = { ...s, day: s.day + 1 }
  expect(Object.values(aiDay(s, rules).military.armies)).toEqual([])
})

test('recruits are paid from the army’s savings', () => {
  const units = (army: number) => {
    const s = menaced(manned(earning(empty(), 'south', 100), 'south'))
    // Nothing is free: the others saved all the rest.
    const gold = setStock(s, 'south', 'gold', fixed(army + 600))
    return recruitMoves(saving(gold, [army, 200, 200, 200]), rules, 'south').flatMap((m) =>
      m.type === 'recruit' ? [m.unit] : [],
    )
  }
  // A spear costs 20, a levy (none in peace) 10.
  expect(units(25)).toEqual(['spear'])
  expect(units(45)).toEqual(['spear', 'spear'])
  expect(units(15)).toEqual([])
})

test('an army retreats from a stronger enemy two provinces away to its nearest own province', () => {
  // South's levy stands in d (unowned); north's knights wait in a, a step away, and a war runs.
  let s = withWar(empty(), ['north'], ['south'])
  s = addArmy(s, rules, 'army-1', 'south', 'd', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['knight', 'knight'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'c',
  })
  // A weaker enemy is no reason to run.
  const weak = addArmy(withWar(empty(), ['north'], ['south']), rules, 'army-1', 'south', 'd', [
    'knight',
  ])
  const t = addArmy(weak, rules, 'army-2', 'north', 'e', ['levy'])
  expect(armyOrder(t, rules, army(t, 'army-1'))).not.toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'c',
  })
})

test('an army attacks rebels in its own land', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  s = addArmy(s, rules, 'army-2', REBELS, 'e', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
  // Rebels it isn't 1.2 times as strong as are left alone.
  const strong = addArmy(s, rules, 'army-3', REBELS, 'e', ['knight', 'knight'])
  expect(armyOrder(strong, rules, army(strong, 'army-1'))).not.toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
})

test('an army retakes its own occupied land', () => {
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['knight'])
  s = { ...s, provinces: { ...s.provinces, e: { ...s.provinces.e!, occupier: 'south' } } }
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
})

test('an army marching through its own occupied land stops there to retake it', () => {
  // North's army, on its way from b to e, stands in b, which south holds.
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-1', 'north', 'b', ['knight'], { path: ['e'] })
  s = { ...s, provinces: { ...s.provinces, b: { ...s.provinces.b!, occupier: 'south' } } }
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({ type: 'stopArmy', army: 'army-1' })
})

test('an army besieges the enemy capital first', () => {
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-1', 'south', 'd', ['knight', 'knight'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'a',
  })
  // The capital first even where it weighs no more than plain land and lies further off.
  const flat = withRules((x) => {
    // a weighs what b does: as many people, as little built, and no capital doubling.
    x.military.war.weights.capitalTimes = 1
    x.start.population.a = 100_000
    x.start.infrastructure.a = 1
    x.start.buildings.a = []
  })
  let far = withWar(empty(flat), ['south'], ['north'])
  far = addArmy(far, flat, 'army-1', 'south', 'e', ['knight', 'knight'])
  expect(armyOrder(far, flat, army(far, 'army-1'))).toEqual({
    type: 'moveArmy',
    army: 'army-1',
    to: 'a',
  })
  // Standing in it, it stays to besiege.
  const there = addArmy(withWar(empty(), ['south'], ['north']), rules, 'army-1', 'south', 'a', [
    'knight',
  ])
  expect(armyOrder(there, rules, army(there, 'army-1'))).toBeNull()
})

test('past the capital, an army weighs a province against its distance: a near one before a slightly heavier far one', () => {
  // South holds north's capital a; from d, b (1.25) is 2 steps off and e (1.3125) 3.
  let s = withWar(empty(), ['south'], ['north'])
  s = { ...s, provinces: { ...s.provinces, a: { ...s.provinces.a!, occupier: 'south' } } }
  s = addArmy(s, rules, 'army-1', 'south', 'd', ['knight', 'knight'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toMatchObject({ type: 'moveArmy', to: 'b' })
})

test('in peace an army stands near its strongest rival, or else at its capital', () => {
  // South holds c and d; d borders north, its rival.
  const r = withRules((x) => {
    x.start.owners.d = 'south'
    x.start.population.d = 1000
  })
  const s = addArmy(empty(r), r, 'army-1', 'south', 'c', ['levy'])
  expect(armyOrder(s, r, army(s, 'army-1'))).toEqual({ type: 'moveArmy', army: 'army-1', to: 'd' })
  // North, defensive, has no rival: home to its capital.
  const t = addArmy(empty(), rules, 'army-2', 'north', 'b', ['levy'])
  expect(armyOrder(t, rules, army(t, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'a',
  })
  const home = addArmy(empty(), rules, 'army-2', 'north', 'a', ['levy'])
  expect(armyOrder(home, rules, army(home, 'army-2'))).toBeNull()
})

test('two idle armies of a country in one province merge', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({ type: 'mergeArmies', army: 'army-1' })
})

const levies = (n: number) => Array.from({ length: n }, () => 'levy')

test('idle armies beside each other merge even with a stronger enemy near', () => {
  // North's two levies stand in a, its own; south's five knights wait in d, a step away.
  let s = withWar(empty(), ['north'], ['south'])
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['levy'])
  s = addArmy(
    s,
    rules,
    'army-3',
    'south',
    'd',
    levies(5).map(() => 'knight'),
  )
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual({ type: 'mergeArmies', army: 'army-1' })
})

test('an idle army over the supply limit where it stands splits', () => {
  // a feeds 20 of north's regiments.
  const over = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(21))
  expect(armyOrder(over, rules, army(over, 'army-1'))).toEqual({
    type: 'splitArmy',
    army: 'army-1',
  })
  const fits = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(20))
  expect(armyOrder(fits, rules, army(fits, 'army-1'))).toBeNull()
})

test('armies merge only while the merged army fits the supply; the later one finds room elsewhere', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(11))
  s = addArmy(s, rules, 'army-2', 'north', 'a', levies(10))
  // 21 would pass a's 20: army-1, numbered first, keeps a; army-2 goes to b, the next province that feeds it.
  expect(armyOrder(s, rules, army(s, 'army-1'))).toBeNull()
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'b',
  })
  let small = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(10))
  small = addArmy(small, rules, 'army-2', 'north', 'a', levies(10))
  expect(armyOrder(small, rules, army(small, 'army-1'))).toEqual({
    type: 'mergeArmies',
    army: 'army-1',
  })
})

test('an army besieges where its country has supply to spare', () => {
  // a, north's capital, feeds 10 of south's regiments; army-1's 8 are already bound there.
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-2', 'south', 'c', levies(4))
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'a',
  })
  s = addArmy(s, rules, 'army-1', 'south', 'c', levies(8), { path: ['d', 'a'] })
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'b',
  })
})

test("an army no place can feed beside its country's other armies splits", () => {
  // a feeds 20 of north's regiments, b 12, e 6: none holds army-2's 20 beside army-1's 7 at a.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(7))
  s = addArmy(s, rules, 'army-2', 'north', 'a', levies(20))
  expect(armyOrder(s, rules, army(s, 'army-1'))).toBeNull()
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({ type: 'splitArmy', army: 'army-2' })
})

test('an army stands only where it can march: cut off from room, it stays whole', () => {
  // East holds b, so north's e (6 in winter) is cut off from a (20). Eight regiments at e split only into halves
  // that starve at e all the same: it stays whole.
  const r = withEast()
  let s = empty(r)
  s = { ...s, provinces: { ...s.provinces, b: { ...s.provinces.b!, owner: 'east' } } }
  s = addArmy(s, r, 'army-1', 'north', 'e', levies(8))
  expect(armyOrder(s, r, army(s, 'army-1'))).toBeNull()
})

test('a starving army splits only when a place it can reach feeds the half that leaves', () => {
  // b (12) and e (6) are full with armies numbered before it: 22 regiments at a (20) have nowhere to send 11.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'b', levies(12))
  s = addArmy(s, rules, 'army-2', 'north', 'e', levies(supplyLimit(s, rules, 'north', 'e')))
  s = addArmy(s, rules, 'army-3', 'north', 'a', levies(22))
  expect(armyOrder(s, rules, army(s, 'army-3'))).toBeNull()
  // With b empty, its 12 feed the 11 that leave.
  const room = { ...s, military: { ...s.military, armies: { ...s.military.armies } } }
  delete room.military.armies['army-1']
  expect(armyOrder(room, rules, army(room, 'army-3'))).toEqual({
    type: 'splitArmy',
    army: 'army-3',
  })
})

test('a starving army splits only where its own land has room: never on room in land it would not stand on', () => {
  // In winter a (20) and b (12) are full and e feeds 6; unowned d has room, but an army stands only on its own
  // land. Seven regiments at e stay whole rather than split, merge back and split again.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(20))
  s = addArmy(s, rules, 'army-2', 'north', 'b', levies(12))
  s = addArmy(s, rules, 'army-3', 'north', 'e', levies(supplyLimit(s, rules, 'north', 'e') + 1))
  expect(armyOrder(s, rules, army(s, 'army-3'))).toBeNull()
})

test('a small starving army does not split into armies smaller still', () => {
  // army-3's 18 are bound for a (20); army-4's 4 there don't fit, b has room for 2 only, e none. Halves of 2
  // would merge straight back.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'b', levies(10))
  s = addArmy(s, rules, 'army-2', 'north', 'e', levies(supplyLimit(s, rules, 'north', 'e')))
  s = addArmy(s, rules, 'army-3', 'north', 'd', levies(18), { path: ['a'] })
  s = addArmy(s, rules, 'army-4', 'north', 'a', levies(4))
  expect(armyOrder(s, rules, army(s, 'army-4'))).toBeNull()
})

test('armies merge into the one with a commander, else the largest, so the main army keeps its number', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(5))
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({ type: 'mergeArmies', army: 'army-1' })
  const led = addArmy(s, rules, 'army-3', 'north', 'a', ['levy'], { commander: 'commander-1' })
  expect(armyOrder(led, rules, army(led, 'army-2'))).toEqual({
    type: 'mergeArmies',
    army: 'army-3',
  })
})

test('a small army merges with its own beside it even over the supply limit, adding no regiment there', () => {
  // a feeds 20: a levy beside 20 joins them; six (over a quarter of 20) look for room elsewhere instead.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(20))
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({ type: 'mergeArmies', army: 'army-1' })
  let six = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(20))
  six = addArmy(six, rules, 'army-2', 'north', 'a', levies(6))
  expect(armyOrder(six, rules, army(six, 'army-2'))).not.toEqual({
    type: 'mergeArmies',
    army: 'army-2',
  })
})

test('at war with nothing to besiege, an army stands where its country has supply to spare', () => {
  // South's c is cut off from the map: north can't reach it.
  const island = withRules((r) => {
    r.provinces = r.provinces.map((p) =>
      p.key === 'c' || p.key === 'd'
        ? { ...p, neighbors: p.neighbors.filter((n) => n !== 'c' && n !== 'd') }
        : p,
    )
  })
  let s = withWar(empty(island), ['north'], ['south'])
  s = addArmy(s, island, 'army-1', 'north', 'a', levies(10))
  s = addArmy(s, island, 'army-2', 'north', 'a', levies(12))
  expect(armyOrder(s, island, army(s, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'b',
  })
})

test('a retreating army makes for a safe province with supply to spare', () => {
  // South's ten knights at d threaten north's armies at b; b's 12 hold army-1's 10, so army-2 goes to a.
  let s = withWar(empty(), ['south'], ['north'])
  s = addArmy(s, rules, 'army-1', 'north', 'b', levies(10))
  s = addArmy(s, rules, 'army-2', 'north', 'b', levies(4))
  s = addArmy(
    s,
    rules,
    'army-3',
    'south',
    'd',
    Array.from({ length: 10 }, () => 'knight'),
  )
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'a',
  })
})

test('the AI recruits under its upkeep share and stops at it', () => {
  // Income 10 a month: south may spend 4 (40%) on upkeep. Spears give the most strength for their gold.
  let s = menaced(setStock(earning(empty(), 'south', 10), 'south', 'gold', fixed(1000)))
  const moves = recruitMoves(s, rules, 'south').filter((m) => m.type === 'recruit')
  expect(moves[0]).toEqual({ type: 'recruit', province: 'c', unit: 'spear' })
  // Three knights already cost 4.5 a month.
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['knight', 'knight', 'knight'])
  expect(recruitMoves(s, rules, 'south').some((m) => m.type === 'recruit')).toBe(false)
  // Nor without the gold: a spear costs 20, and a month of its upkeep and the levy's is 0.7.
  const poor = addArmy(menaced(earning(empty(), 'south', 10)), rules, 'army-1', 'south', 'c', [
    'levy',
  ])
  const raises = (gold: number) =>
    recruitMoves(setStock(poor, 'south', 'gold', fixed(gold)), rules, 'south').some(
      (m) => m.type === 'recruit',
    )
  expect(raises(20)).toBe(false)
  expect(raises(21)).toBe(true)
})

test('the AI recruits in its own province nearest its largest army', () => {
  // North, rich and manned, is at war with south's ten knights in c, so it recruits.
  const knights = Array.from({ length: 10 }, () => 'knight')
  const rich = manned(
    setStock(earning(empty(), 'north', 10), 'north', 'gold', fixed(1000)),
    'north',
  )
  const threatened = addArmy(
    withWar(rich, ['north'], ['south']),
    rules,
    'army-9',
    'south',
    'c',
    knights,
  )
  const where = (s: GameState) =>
    recruitMoves(s, rules, 'north').find((m) => m.type === 'recruit')?.province
  // Its largest army stands in e: recruits are raised there, not at the capital.
  let s = addArmy(threatened, rules, 'army-1', 'north', 'e', levies(3))
  s = addArmy(s, rules, 'army-2', 'north', 'a', ['levy'])
  expect(where(s)).toBe('e')
  // Its largest army stands in unowned d: in a, its own province a step away.
  expect(where(addArmy(threatened, rules, 'army-1', 'north', 'd', levies(3)))).toBe('a')
  // With no army, at the capital.
  expect(where(threatened)).toBe('a')
})

test('the AI raises recruits only where supply feeds them', () => {
  // North, rich and manned, is at war with south's ten knights in c, so it recruits.
  const knights = Array.from({ length: 10 }, () => 'knight')
  const rich = manned(
    setStock(earning(empty(), 'north', 10), 'north', 'gold', fixed(1000)),
    'north',
  )
  const threatened = addArmy(
    withWar(rich, ['north'], ['south']),
    rules,
    'army-9',
    'south',
    'c',
    knights,
  )
  const where = (s: GameState) =>
    recruitMoves(s, rules, 'north').find((m) => m.type === 'recruit')?.province
  const full = (p: string) => levies(supplyLimit(threatened, rules, 'north', p))
  // Its largest army fills e: the recruit is raised a step away in b, where it is fed.
  const s = addArmy(threatened, rules, 'army-1', 'north', 'e', full('e'))
  expect(where(s)).toBe('b')
  // With every province it holds full, it raises none.
  let packed = addArmy(s, rules, 'army-2', 'north', 'b', full('b'))
  packed = addArmy(packed, rules, 'army-3', 'north', 'a', full('a'))
  expect(where(packed)).toBeUndefined()
})

test('with its largest army at sea, the AI recruits at home', () => {
  // North, at war, has its only army at sea: no land path leads from it, so it recruits by its capital.
  const knights = Array.from({ length: 10 }, () => 'knight')
  const rich = manned(
    setStock(earning(empty(), 'north', 10), 'north', 'gold', fixed(1000)),
    'north',
  )
  let s = addArmy(withWar(rich, ['north'], ['south']), rules, 'army-9', 'south', 'c', knights)
  s = addArmy(s, rules, 'army-1', 'north', 'north_sea', levies(5))
  expect(recruitMoves(s, rules, 'north').find((m) => m.type === 'recruit')?.province).toBe('a')
})

test('in peace the AI recruits only while a rival it can reach by land is stronger', () => {
  const rich = (r: GameRules = rules) =>
    manned(setStock(earning(empty(r), 'south', 10), 'south', 'gold', fixed(1000)), 'south')
  const recruits = (s: GameState, r: GameRules = rules) =>
    recruitMoves(s, r, 'south').flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
  // North, its rival, has no army: nothing to match.
  expect(recruits(rich())).toEqual([])
  // North has a levy: one spear outmatches it.
  const levy = addArmy(rich(), rules, 'army-1', 'north', 'a', ['levy'])
  expect(recruits(levy)).toEqual(['spear'])
  // A spear in training already counts.
  const training = {
    ...levy,
    military: {
      ...levy.military,
      training: [
        { id: 'training-1', country: 'south', province: 'c', unit: 'spear', daysLeft: 30 },
      ],
    },
  }
  expect(recruits(training)).toEqual([])
  // At war it recruits up to its budget, threat or not.
  expect(recruits(withWar(rich(), ['south'], ['north']))).toEqual(['spear', 'spear', 'spear'])
})

test('in peace an AI that reaches no rival by land arms against its strongest rival, who comes by sea', () => {
  const rich = (r: GameRules) =>
    manned(setStock(earning(empty(r), 'south', 10), 'south', 'gold', fixed(1000)), 'south')
  const recruits = (s: GameState, r: GameRules) =>
    recruitMoves(s, r, 'south').flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
  // South on an island: c cut off from d.
  const island = withRules((r) => {
    r.provinces = r.provinces.map((p) =>
      p.key === 'c' || p.key === 'd'
        ? { ...p, neighbors: p.neighbors.filter((n) => n !== 'c' && n !== 'd') }
        : p,
    )
  })
  // North, its rival, has no army: nothing to match.
  expect(recruits(rich(island), island)).toEqual([])
  // North has a levy across the sea: one spear outmatches it.
  const far = addArmy(rich(island), island, 'army-1', 'north', 'a', ['levy'])
  expect(recruits(far, island)).toEqual(['spear'])
  // A rival within reach by land, however weak, keeps a far one out of it: east, also south's rival, holds e,
  // cut off from b, with a levy; north, reached by land, has none.
  const both = withEast((r) => {
    r.start.owners.e = 'east'
    r.provinces = r.provinces.map((p) =>
      p.key === 'b' || p.key === 'e'
        ? { ...p, neighbors: p.neighbors.filter((n) => n !== 'b' && n !== 'e') }
        : p,
    )
    r.ai = {
      ...r.ai,
      profiles: r.ai.profiles.map((p) =>
        p.id === 'southern' ? { ...p, rivals: ['north', 'east'] } : p,
      ),
    }
  })
  const eastArmed = addArmy(rich(both), both, 'army-1', 'east', 'e', ['levy'])
  expect(recruits(eastArmed, both)).toEqual([])
})

test('the AI recruits only what keeps its upkeep within the budget; at peace no base unit', () => {
  // Income 1: a budget of 0.4. A spear (0.5 a month) would pass it; two levies (0.2 each) fit, but only at war.
  const s = menaced(
    manned(setStock(earning(empty(), 'south', 1), 'south', 'gold', fixed(100)), 'south'),
  )
  const units = (state: GameState) =>
    recruitMoves(state, rules, 'south').flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
  expect(units(s)).toEqual([])
  // At war, with 12 gold, a levy fits; a second would need 10 more.
  const poor = setStock(withWar(s, ['south'], ['north']), 'south', 'gold', fixed(12))
  expect(units(poor)).toEqual(['levy'])
})

test('the AI plans each recruit against what the ones before it used up', () => {
  // Thralls give the most strength for their gold, but c holds slaves for one regiment only.
  const thrallRules = withRules((r) => {
    // A standing unit, so it is raised at peace too.
    r.military.units.push({
      ...r.military.units[0]!,
      id: 'thrall',
      class: 'lightInfantry',
      attack: fixed(10),
      defense: fixed(10),
      fromSlaves: true,
    })
    r.military.rosters.test = [...r.military.rosters.test!, 'thrall']
  })
  let s = manned(
    setStock(earning(empty(thrallRules), 'south', 10), 'south', 'gold', fixed(1000)),
    'south',
  )
  s = menaced(withProvince(s, 'c', { slaves: 1000 }))
  const recruits = recruitMoves(s, thrallRules, 'south').filter((m) => m.type === 'recruit')
  expect(recruits.map((m) => m.unit)).toEqual(['thrall', 'spear', 'spear'])
  for (const m of recruits) {
    expect(militaryCommandRefusal(s, thrallRules, 'south', m)).toBeNull()
    s = applyMilitaryCommand(s, thrallRules, 'south', m)
  }
})

test('the AI hires its best candidate for its largest army without a commander', () => {
  let s = setStock(earning(empty(), 'south', 100), 'south', 'gold', fixed(1000))
  // Both cost over 10 a month, enough for a commander to be worth his pay.
  s = addArmy(s, rules, 'army-1', 'south', 'c', Array<string>(7).fill('knight'))
  s = addArmy(s, rules, 'army-2', 'south', 'c', Array<string>(8).fill('knight'))
  const best = [...s.military.candidates.south!].sort(
    (a, b) => b.offense + b.defense - (a.offense + a.defense),
  )[0]!
  const moves = recruitMoves(s, rules, 'south')
  expect(moves).toContainEqual({ type: 'hireCommander', candidate: best.id })
  expect(moves).toContainEqual({ type: 'assignCommander', commander: best.id, army: 'army-2' })
})

/** `country` with `list` as its commanders, each with the given offense and defense. */
function withCommanders(s: GameState, country: string, list: [number, number][]): GameState {
  const base = s.military.candidates[country]![0]!
  const commanders = list.map(([offense, defense], i) => ({
    ...base,
    id: `commander-x${i}`,
    offense,
    defense,
  }))
  return {
    ...s,
    military: { ...s.military, commanders: { ...s.military.commanders, [country]: commanders } },
  }
}

test('commander salaries count against the upkeep share', () => {
  // Income 10: south may spend 4 a month. Two commanders at 4 + 4 points draw 0.5 x 8 = 4 between them.
  let s = setStock(earning(empty(), 'south', 10), 'south', 'gold', fixed(1000))
  s = withCommanders(s, 'south', [
    [2, 2],
    [2, 2],
  ])
  expect(recruitMoves(s, rules, 'south').some((m) => m.type === 'recruit')).toBe(false)
})

test('the AI hires a commander only while upkeep and salaries stay under its share', () => {
  // Income 30: share 12. Seven knights cost 10.5 a month; a 5/5 candidate would draw 5, a 1/1 candidate 1.
  let s = setStock(earning(empty(), 'south', 30), 'south', 'gold', fixed(1000))
  s = addArmy(s, rules, 'army-1', 'south', 'c', Array<string>(7).fill('knight'))
  const base = s.military.candidates.south![0]!
  const dear = { ...base, id: 'commander-dear', offense: 5, defense: 5 }
  const cheap = { ...base, id: 'commander-cheap', offense: 1, defense: 1 }
  const only = (list: (typeof base)[]) => ({
    ...s,
    military: { ...s.military, candidates: { ...s.military.candidates, south: list } },
  })
  // Hire checks run on a full upkeep share, so recruiting is left out here: compare hires only.
  const hires = (g: GameState) =>
    recruitMoves(g, rules, 'south').filter((m) => m.type === 'hireCommander')
  expect(hires(only([dear]))).toEqual([])
  expect(hires(only([cheap]))).toEqual([{ type: 'hireCommander', candidate: 'commander-cheap' }])
})

test('the AI hires the best candidate it can afford, passing over one it cannot', () => {
  // Income 30 (share 12), 12 gold, seven knights at 10.5: a 5/5 candidate's salary of 5 is past the share; a 1/1's is not.
  let s = setStock(earning(empty(), 'south', 30), 'south', 'gold', fixed(12))
  s = addArmy(s, rules, 'army-1', 'south', 'c', Array<string>(7).fill('knight'))
  const base = s.military.candidates.south![0]!
  const candidates = [
    { ...base, id: 'commander-dear', offense: 5, defense: 5 },
    { ...base, id: 'commander-cheap', offense: 1, defense: 1 },
  ]
  s = {
    ...s,
    military: { ...s.military, candidates: { ...s.military.candidates, south: candidates } },
  }
  expect(recruitMoves(s, rules, 'south')).toEqual([
    { type: 'hireCommander', candidate: 'commander-cheap' },
    { type: 'assignCommander', commander: 'commander-cheap', army: 'army-1' },
  ])
})

test('the army’s savings pay for a commander once they cover a month of the army’s upkeep', () => {
  // Income 200: share 80. Forty knights cost 60 a month, six months of which are past the savings' limit of 300.
  const knights = Array<string>(40).fill('knight')
  let s = addArmy(earning(empty(), 'south', 200), rules, 'army-1', 'south', 'c', knights)
  const cheap = {
    ...s.military.candidates.south![0]!,
    id: 'commander-cheap',
    offense: 1,
    defense: 1,
  }
  s = {
    ...s,
    military: { ...s.military, candidates: { ...s.military.candidates, south: [cheap] } },
  }
  expect(upkeepOf(s, rules, 'south')).toBe(fixed(60))
  const hires = (army: number) => {
    // Nothing is free: the others saved all the rest.
    const gold = setStock(s, 'south', 'gold', fixed(army + 600))
    return recruitMoves(saving(gold, [army, 200, 200, 200]), rules, 'south').filter(
      (m) => m.type === 'hireCommander',
    )
  }
  const hired = [{ type: 'hireCommander', candidate: 'commander-cheap' }]
  expect(hires(300)).toEqual(hired)
  // 60 and the commander's own 1.
  expect(hires(61)).toEqual(hired)
  expect(hires(60)).toEqual([])
})

test('the AI hires a commander only for an army he makes stronger than his pay in regiments would', () => {
  // A point costs 0.5 a month and adds 10% to attack or defense, 5% of the army: as much as 0.5 more a month of
  // regiments once the army costs 10. A spear costs 0.5.
  const hires = (spears: number) => {
    const s = addArmy(
      setStock(earning(empty(), 'south', 200), 'south', 'gold', fixed(1000)),
      rules,
      'army-1',
      'south',
      'c',
      Array<string>(spears).fill('spear'),
    )
    return recruitMoves(s, rules, 'south').filter((m) => m.type === 'hireCommander').length
  }
  expect(hires(19)).toBe(0)
  expect(hires(20)).toBe(1)
})

test('an army is reconsidered every few days by its number, and when it arrives', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['levy'])
  const a = army(s, 'army-1')
  const due = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((i) =>
    armyDue({ ...s, day: s.day + i }, rules, a),
  )
  expect(due.length).toBe(2)
  expect(due[1]! - due[0]!).toBe(rules.ai.armyEveryDays)
  // Marching to b, it is due the day it arrives.
  s = {
    ...s,
    military: { ...s.military, armies: { 'army-1': { ...a, path: ['b'], progress: 1000 } } },
  }
  const next = advanceDay(s, rules)
  expect(army(next, 'army-1').province).toBe('b')
  expect(next.military.due).toContain('army-1')
})

test('the AI day moves its due armies', () => {
  // North's army in b, due today, goes home to its capital a.
  let s = addArmy(empty(), rules, 'army-1', 'north', 'b', ['levy'])
  while (!armyDue(s, rules, army(s, 'army-1'))) s = { ...s, day: s.day + 1 }
  const after = aiDay(s, rules)
  expect(army(after, 'army-1').path).toEqual(['a'])
})

/** North (the masters), rich, manned, slaves at a, both its regions' grip at `grip`, south's ten knights at c. */
function masters(grip: number): { r: GameRules; s: GameState } {
  const r = mastersAiRules()
  let s = onlyArmies(newGame(r, 1, null, { ai: true }), [])
  s = manned(setStock(earning(s, 'north', 10), 'north', 'gold', fixed(1000)), 'north')
  s = withProvince(s, 'a', { slaves: 100_000 })
  s = addArmy(
    s,
    r,
    'army-9',
    'south',
    'c',
    Array.from({ length: 10 }, () => 'knight'),
  )
  s = withRegionValue(s, 'north', 'grip', 'r1', fixed(grip))
  return { r, s: withRegionValue(s, 'north', 'grip', 'r2', fixed(grip)) }
}

test('Aidmir recruits no Slave Infantry while its legitimacy is low', () => {
  const units = (grip: number, lowest = grip) => {
    const { r, s } = masters(grip)
    // At war, so its base units (thralls) may be raised at all.
    const low = withWar(
      withRegionValue(s, 'north', 'grip', 'r1', fixed(lowest)),
      ['north'],
      ['south'],
    )
    return recruitMoves(low, r, 'north').flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
  }
  // At 60 thralls give the most strength for their gold, as before.
  expect(units(60)[0]).toBe('thrall')
  expect(units(60, 40)).not.toContain('thrall')
  expect(units(60, 40).length).toBeGreaterThan(0)
})

test("Aidmir's armies stand where legitimacy is lowest", () => {
  const { r, s: base } = masters(60)
  let s = withRegionValue(base, 'north', 'grip', 'r1', fixed(30))
  s = withRegionValue(s, 'north', 'grip', 'r2', fixed(45))
  s = addArmy(s, r, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, r, 'army-2', 'north', 'b', ['levy'])
  s = addArmy(s, r, 'army-3', 'north', 'e', ['thrall'])
  // Lowest first, one army each: army 1 to r1 (b), army 2 to r2 (e).
  expect(armyOrder(s, r, army(s, 'army-1'))).toEqual({ type: 'moveArmy', army: 'army-1', to: 'b' })
  expect(armyOrder(s, r, army(s, 'army-2'))).toEqual({ type: 'moveArmy', army: 'army-2', to: 'e' })
  // An army with slave regiments can't hold a region down: it acts as without the habit (small, it gathers to
  // army 2 at b, its nearest army of the same size with a lower number).
  const plain: GameRules = {
    ...r,
    ai: {
      ...r.ai,
      profiles: r.ai.profiles.map((p) => (p.id === 'masters' ? { ...p, habits: {} } : p)),
    },
  }
  expect(armyOrder(s, r, army(s, 'army-3'))).toEqual(armyOrder(s, plain, army(s, 'army-3')))
  expect(armyOrder(s, r, army(s, 'army-3'))).toEqual({ type: 'moveArmy', army: 'army-3', to: 'b' })
  // At war, an army with nothing to besiege holds its region down all the same.
  const war = withWar(s, ['north'], ['south'])
  expect(armyOrder(war, r, army(war, 'army-2'))).toEqual({
    type: 'moveArmy',
    army: 'army-2',
    to: 'e',
  })
})

// Gathering. The test map's a–b–e is a line; north stands at a in peace (nearest south), so an army gathering
// to e can only be gathering. a feeds 20 of north's regiments.
const moveTo = (to: string, id = 'army-1') => ({ type: 'moveArmy', army: id, to })

test('a small army marches to a bigger army of its own nearby, and merges on arriving', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'e', levies(3))
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual(moveTo('e'))
  let there = addArmy(empty(), rules, 'army-1', 'north', 'e', ['levy'])
  there = addArmy(there, rules, 'army-2', 'north', 'e', levies(3))
  // Into the bigger army, which keeps its number.
  expect(armyOrder(there, rules, army(there, 'army-1'))).toEqual({
    type: 'mergeArmies',
    army: 'army-2',
  })
})

test('it gathers only within a few steps', () => {
  const near = withRules((r) => {
    r.ai.gather.within = 1
  })
  let s = addArmy(empty(near), near, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, near, 'army-2', 'north', 'e', levies(3))
  expect(armyOrder(s, near, army(s, 'army-1'))).not.toEqual(moveTo('e'))
})

test('only the smaller (on a tie, the later) army moves: two small armies never cross', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'e', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'b', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-2'))).toEqual(moveTo('e', 'army-2'))
  expect(armyOrder(s, rules, army(s, 'army-1'))).not.toEqual(moveTo('b'))
})

test("an army that isn't much smaller than its supply limit doesn't gather", () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', levies(6))
  s = addArmy(s, rules, 'army-2', 'north', 'e', levies(7))
  expect(armyOrder(s, rules, army(s, 'army-1'))).not.toEqual(moveTo('e'))
})

test("it doesn't gather where the merged army would pass the supply limit", () => {
  const full = supplyLimit(empty(), rules, 'north', 'e')
  let s = addArmy(empty(), rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'e', levies(full))
  expect(armyOrder(s, rules, army(s, 'army-1'))).not.toEqual(moveTo('e'))
})

test('it counts its armies already marching to the bigger army, and not those marching away', () => {
  const full = supplyLimit(empty(), rules, 'north', 'e')
  let s = addArmy(empty(), rules, 'army-2', 'north', 'e', levies(full - 1))
  s = addArmy(s, rules, 'army-3', 'north', 'a', ['levy'])
  // Room for one more regiment at e: with nothing else bound there, it gathers.
  expect(armyOrder(s, rules, army(s, 'army-3'))).toEqual(moveTo('e', 'army-3'))
  // Another small army already on its way takes that room.
  const incoming = addArmy(s, rules, 'army-1', 'north', 'b', ['levy'], { path: ['e'] })
  expect(armyOrder(incoming, rules, army(incoming, 'army-3'))).not.toEqual(moveTo('e', 'army-3'))
  // An army marching away from e frees its room.
  let leaving = addArmy(empty(), rules, 'army-2', 'north', 'e', levies(full - 1))
  leaving = addArmy(leaving, rules, 'army-1', 'north', 'e', ['levy'], { path: ['b'] })
  leaving = addArmy(leaving, rules, 'army-3', 'north', 'a', ['levy'])
  expect(armyOrder(leaving, rules, army(leaving, 'army-3'))).toEqual(moveTo('e', 'army-3'))
})

test('it never leaves a siege it runs, a battle or a retreat', () => {
  let s = withWar(empty(), ['north'], ['south'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', levies(5))
  const sieging = withProvince(addArmy(s, rules, 'army-1', 'north', 'c', ['levy']), 'c', {
    siege: { country: 'north', days: 3 },
  })
  expect(armyOrder(sieging, rules, army(sieging, 'army-1'))).not.toEqual(moveTo('a'))
  const fleeing = addArmy(s, rules, 'army-1', 'north', 'b', ['levy'], { retreating: true })
  expect(armyOrder(fleeing, rules, army(fleeing, 'army-1'))).toBeNull()
  let fighting = addArmy(s, rules, 'army-1', 'north', 'b', ['levy'])
  fighting = addArmy(fighting, rules, 'army-3', 'south', 'b', ['levy'])
  fighting = addBattle(fighting, ['army-1'], ['army-3'])
  expect(armyOrder(fighting, rules, army(fighting, 'army-1'))).toBeNull()
})

test('a small army fights rebels in its own land before gathering', () => {
  let s = addArmy(empty(), rules, 'army-1', 'north', 'b', ['knight'])
  s = addArmy(s, rules, 'army-3', REBELS, 'e', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'a', levies(5))
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual(moveTo('e'))
})

test("a country's only army, small, acts as before", () => {
  const never = withRules((r) => {
    r.ai.gather.within = 0
  })
  const s = addArmy(empty(), rules, 'army-1', 'south', 'c', ['levy'])
  const t = addArmy(empty(never), never, 'army-1', 'south', 'c', ['levy'])
  expect(armyOrder(s, rules, army(s, 'army-1'))).toEqual(armyOrder(t, never, army(t, 'army-1')))
})

test('in peace, with a target, the AI recruits past parity toward the lead it needs to declare', () => {
  const rich = manned(
    setStock(earning(empty(), 'south', 10), 'south', 'gold', fixed(1000)),
    'south',
  )
  const recruits = (s: GameState) =>
    recruitMoves(s, rules, 'south').flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
  // A knight each: south matches north, its rival and target, but declaring needs 1.3 times north's side.
  const matched = addArmy(
    addArmy(rich, rules, 'army-1', 'north', 'a', ['knight']),
    rules,
    'army-2',
    'south',
    'c',
    ['knight'],
  )
  expect(recruits(matched).length).toBeGreaterThan(0)
  // Under a truce north is no target: south stops at parity.
  const truce = {
    ...matched,
    war: { ...matched.war, truces: [{ a: 'south', b: 'north', until: matched.day + 1000 }] },
  }
  expect(recruits(truce)).toEqual([])
})

/** The test rules with piled-up gold drawn down: above 24 months of army upkeep, a 60th a month. */
const idle: GameRules = {
  ...rules,
  ai: { ...rules.ai, idleGold: { months: 24, drawdownMonths: 60 } },
}

test('gold above 24 months of army upkeep raises the army budget by a 60th of the excess', () => {
  const armed = earning(
    addArmy(empty(), rules, 'army-2', 'south', 'c', ['knight', 'knight']),
    'south',
    10,
  )
  const upkeep = upkeepOf(armed, rules, 'south')
  expect(upkeep).toBeGreaterThan(0)
  const at = (gold: number) => armyBudget(setStock(armed, 'south', 'gold', gold), idle, 'south')
  const floor = 24 * upkeep
  // At 24 months of upkeep exactly, nothing is drawn down; 600 gold above it adds 10 a month.
  expect(at(floor + fixed(600)) - at(floor)).toBe(fixed(10))
  expect(at(floor)).toBe(at(floor - fixed(50)))
})

test('debt draws nothing down: the budget is as before', () => {
  const owing = setStock(earning(empty(), 'south', 10, 2), 'south', 'gold', -fixed(30))
  expect(armyBudget(owing, idle, 'south')).toBe(fixed(3))
})

test('a rich AI whose upkeep fills its income share still recruits once its stockpile is drawn down', () => {
  // Income 1: a 0.4 share, which two knights' upkeep already passes; north is stronger, so south wants more.
  let s = addArmy(empty(), rules, 'army-2', 'south', 'c', ['knight', 'knight'])
  s = addArmy(s, rules, 'army-1', 'north', 'a', Array<string>(6).fill('knight'))
  s = manned(earning(s, 'south', 1), 'south')
  const recruits = (gold: number) =>
    recruitMoves(setStock(s, 'south', 'gold', fixed(gold)), idle, 'south').filter(
      (m) => m.type === 'recruit',
    )
  expect(recruits(10)).toEqual([])
  expect(recruits(5000).length).toBeGreaterThan(0)
})

/** The test rules with knights as cheap in gold as levies, so they give the most strength for it. */
const cheapKnights = withRules((r) => {
  r.military.units = r.military.units.map((u) =>
    u.id === 'knight' ? { ...u, gold: fixed(10) } : u,
  )
})

/** South at war with north, rich and manned, its last month's workshops making `made` equipment. */
function armingSouth(r: GameRules, made: number, equipment: number): GameState {
  let s = manned(setStock(earning(empty(r), 'south', 100), 'south', 'gold', fixed(10_000)), 'south')
  s = setStock(withWar(s, ['south'], ['north']), 'south', 'equipment', fixed(equipment))
  const here = s.countries.south!
  const lastMonth = {
    ...here.lastMonth!,
    equipment: { ...here.lastMonth!.equipment, workshops: fixed(made) },
  }
  return { ...s, countries: { ...s.countries, south: { ...here, lastMonth } } }
}

test('the AI recruits an equipped unit only while its workshops and stock cover the upkeep', () => {
  const units = (s: GameState) =>
    recruitMoves(s, cheapKnights, 'south').flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
  // A knight uses 15 equipment a month. South has a knight (12 months of its upkeep is 180) and no workshops:
  // its 180 in stock leaves nothing to draw down, so it raises no knight.
  const armed = (made: number, equipment: number) =>
    addArmy(armingSouth(cheapKnights, made, equipment), cheapKnights, 'army-1', 'south', 'c', [
      'knight',
    ])
  expect(units(armed(0, 180))).not.toContain('knight')
  // Its workshops made 30 last month: one more knight fits, 15 + 15 = 30.
  expect(units(armed(30, 180)).filter((u) => u === 'knight')).toHaveLength(1)
  // No workshops, but 720 in stock above the 12 months kept: 720 ÷ 24 months = 30 a month, one knight more.
  expect(units(armed(0, 180 + 720)).filter((u) => u === 'knight')).toHaveLength(1)
  // 360 above it is 15 a month: the first knight's upkeep already takes it.
  expect(units(armed(0, 180 + 360))).not.toContain('knight')
  // A knight in training counts toward the upkeep: with it, none more fits.
  const training = armed(30, 180)
  const trained: GameState = {
    ...training,
    military: {
      ...training.military,
      training: [
        { id: 'training-1', country: 'south', province: 'c', unit: 'knight', daysLeft: 30 },
      ],
    },
  }
  expect(units(trained)).not.toContain('knight')
})

test('a mercenary unit at home uses equipment, so the AI recruits it only within its supply', () => {
  // The knight as the Eccitian Legionary is: a contract for others, an ordinary regiment for its home.
  const atHome = withRules((r) => {
    r.military.units = r.military.units.map((u) =>
      u.id === 'knight'
        ? { ...u, gold: fixed(10), home: ['south'], mercenary: { days: 360, maxDays: 1080 } }
        : u,
    )
  })
  const units = (made: number) =>
    recruitMoves(armingSouth(atHome, made, 60), atHome, 'south').flatMap((m) =>
      m.type === 'recruit' ? [m.unit] : [],
    )
  // Equipment to raise one, none to keep it.
  expect(units(0)).not.toContain('knight')
  // Its workshops made 15 last month: one knight's upkeep.
  expect(units(15).filter((u) => u === 'knight')).toHaveLength(1)
})

test('a unit with no equipment upkeep is not held back by equipment', () => {
  // No workshops, and equipment enough for one knight's recruiting but none to keep it: the knights are out,
  // the spears (no equipment upkeep) are raised.
  const units = recruitMoves(armingSouth(cheapKnights, 0, 15), cheapKnights, 'south').flatMap(
    (m) => (m.type === 'recruit' ? [m.unit] : []),
  )
  expect(units).not.toContain('knight')
  expect(units).toContain('spear')
})

/** The units `country` recruits at its think. */
const recruited = (s: GameState, r: GameRules, country: string) =>
  recruitMoves(s, r, country).flatMap((m) => (m.type === 'recruit' ? [m.unit] : []))
/** `country` manned, earning 100 a month, with `gold` and equipment enough for any regiment. */
const wealthy = (s: GameState, country: string, gold = 10_000): GameState =>
  setStock(
    manned(setStock(earning(s, country, 100), country, 'gold', fixed(gold)), country),
    country,
    'equipment',
    fixed(20_000),
  )

test('a country is rich above 24 months of its bills, not at them', () => {
  // Four knights' upkeep, over the 40% share of its income, and 2 gold a month of warships.
  const armed = earning(
    addArmy(empty(), rules, 'army-2', 'south', 'c', Array<string>(4).fill('knight')),
    'south',
    10,
    2,
  )
  const line = 24 * (upkeepOf(armed, rules, 'south') + fixed(2))
  expect(isRich(setStock(armed, 'south', 'gold', line), idle, 'south')).toBe(false)
  expect(isRich(setStock(armed, 'south', 'gold', line + 1), idle, 'south')).toBe(true)
})

test('a country that lost its army is no richer for it', () => {
  // No army to pay, but its income of 100 keeps one of 40 a month: the line is 24 × 40 = 960.
  const beaten = withWar(empty(), ['north'], ['south'])
  expect(isRich(wealthy(beaten, 'south', 960), idle, 'south')).toBe(false)
  expect(isRich(wealthy(beaten, 'south', 961), idle, 'south')).toBe(true)
  // At war with 500 gold it raises spears, trained in 3 months, not knights in 8.
  expect(recruited(wealthy(beaten, 'south', 500), idle, 'south')[0]).toBe('spear')
})

test('a country whose army’s savings are full is rich', () => {
  // 900 gold is under 24 months of its usual army's 40 a month.
  const s = wealthy(menaced(empty()), 'south', 900)
  expect(isRich(s, idle, 'south')).toBe(false)
  expect(isRich(saving(s, [299, 0, 0, 0]), idle, 'south')).toBe(false)
  expect(isRich(saving(s, [300, 0, 0, 0]), idle, 'south')).toBe(true)
  expect(recruited(saving(s, [299, 0, 0, 0]), idle, 'south')[0]).toBe('spear')
  expect(recruited(saving(s, [300, 0, 0, 0]), idle, 'south')[0]).toBe('knight')
})

test('nobody is rich before the first month closes, nor when the rules draw nothing down', () => {
  const fresh = setStock(empty(), 'south', 'gold', fixed(100_000))
  expect(fresh.countries.south!.lastMonth).toBeNull()
  expect(isRich(fresh, idle, 'south')).toBe(false)
  expect(isRich(earning(fresh, 'south', 10), idle, 'south')).toBe(true)
  expect(isRich(earning(fresh, 'south', 10), rules, 'south')).toBe(false)
})

test('a rich AI recruits its best unit, a poor one its best value', () => {
  const s = menaced(empty())
  // Knights have 17 attack and defense for 60 gold, spears 10 for 20.
  expect(recruited(wealthy(s, 'south'), idle, 'south')[0]).toBe('knight')
  // The same country while nothing counts as rich.
  expect(recruited(wealthy(s, 'south'), rules, 'south')[0]).toBe('spear')
  // Four spears and 20 a month of warships: 520 gold is under two years of its bills.
  const poor = addArmy(s, rules, 'army-1', 'south', 'c', Array<string>(4).fill('spear'))
  const billed = setStock(
    setStock(manned(earning(poor, 'south', 100, 20), 'south'), 'south', 'gold', fixed(520)),
    'south',
    'equipment',
    fixed(20_000),
  )
  expect(isRich(billed, idle, 'south')).toBe(false)
  expect(recruited(billed, idle, 'south')[0]).toBe('spear')
})

/** Mages as strong as knights (17) and dearer, though listed after them. */
const dearMages = withRules((r) => {
  r.ai.idleGold = { months: 24, drawdownMonths: 60 }
  r.military.units = r.military.units.map((u) =>
    u.id === 'mage' ? { ...u, attack: fixed(9), defense: fixed(8), gold: fixed(80) } : u,
  )
})

test('of two equally strong units a rich AI recruits the dearer', () => {
  expect(recruited(wealthy(menaced(empty(dearMages)), 'south'), dearMages, 'south')[0]).toBe('mage')
})

test('a rich AI takes the next best unit when it cannot keep the best one supplied', () => {
  // Workshops made 10 last month and 10 are in stock: a mage's upkeep, not a knight's 15.
  expect(recruited(armingSouth(idle, 10, 10), idle, 'south')[0]).toBe('mage')
})

test('a rich AI passes over units that need coal while its coal is short', () => {
  // North burns coal, and a shortage weakens its knights as it does Seirone's Battle Engines.
  const base = seironeRules()
  const burning: GameRules = {
    ...base,
    ai: idle.ai,
    factions: { ...base.factions, coal: { ...base.factions.coal, weakUnits: ['knight'] } },
  }
  const best = (burned: number) => {
    const s = wealthy(withWar(empty(burning), ['north'], ['south']), 'north')
    const here = s.countries.north!
    const lastMonth = {
      ...here.lastMonth!,
      coalWanted: fixed(10),
      coal: { ...here.lastMonth!.coal, burned: -fixed(burned) },
    }
    const north = { ...here, lastMonth }
    return recruited({ ...s, countries: { ...s.countries, north } }, burning, 'north')[0]
  }
  expect(best(10)).toBe('knight')
  expect(best(0)).toBe('mage')
})

/** `s` with north owning d, so it borders south's c. North has no rivals. */
const bordering = (s: GameState) => withProvince(s, 'd', { owner: 'north' })
/** South with four knights in c, north with none. */
const guarded = (r: GameRules = idle) =>
  addArmy(empty(r), r, 'army-1', 'south', 'c', Array<string>(4).fill('knight'))

test('in peace a rich AI arms to match its strongest land neighbor, though it is no rival', () => {
  const s = bordering(guarded())
  expect(recruited(wealthy(s, 'north'), idle, 'north').length).toBeGreaterThan(0)
  // Not rich, it arms only against rivals, and has none.
  expect(recruited(wealthy(s, 'north'), rules, 'north')).toEqual([])
})

test('a rich AI does not arm against a country it shares no border with', () => {
  // d is nobody's: north reaches south through it, but they don't touch.
  expect(recruited(wealthy(guarded(), 'north'), idle, 'north')).toEqual([])
})

test('a rich AI with a target still arms past its neighbor, to the lead it needs', () => {
  let s = addArmy(bordering(empty()), rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  s = wealthy(addArmy(s, rules, 'army-2', 'south', 'c', ['knight', 'knight']), 'south')
  // South matches north, but declaring on it needs 1.3 times its strength.
  expect(recruited(s, idle, 'south')).toEqual(['knight'])
})

test('a rich AI never arms past its neighbor', () => {
  // South's five spears are 25 to north's two knights' 17: one more knight, 8.5, would pass them.
  let s = addArmy(bordering(empty()), idle, 'army-1', 'south', 'c', Array<string>(5).fill('spear'))
  s = wealthy(addArmy(s, idle, 'army-2', 'north', 'a', ['knight', 'knight']), 'north')
  expect(recruited(s, idle, 'north')).toEqual([])
  // Six spears, 30: one knight fits under them, two don't.
  s = addArmy(s, idle, 'army-1', 'south', 'c', Array<string>(6).fill('spear'))
  expect(recruited(s, idle, 'north')).toEqual(['knight'])
})

/**
 * `s` after both countries recruit by turns, each round's regiments trained at once and both kept `wealthy`,
 * until a round in which neither moves; null when 40 rounds don't bring one.
 */
function standstill(s: GameState, r: GameRules): GameState | null {
  let now = s
  for (let round = 0; round < 40; round++) {
    let moved = false
    for (const country of ['north', 'south']) {
      now = wealthy(now, country)
      for (const move of recruitMoves(now, r, country)) {
        if (move.type !== 'recruit' && move.type !== 'disbandRegiment') continue
        expect(militaryCommandRefusal(now, r, country, move)).toBeNull()
        now = applyMilitaryCommand(now, r, country, move)
        moved = true
      }
      const { training } = now.military
      now = { ...now, military: { ...now.military, training: [] } }
      for (const t of training)
        now = placeRegiment(now, r, country, t.province, {
          id: `trained-${round}-${t.id}`,
          unit: t.unit,
          soldiers: r.military.regimentSize,
          mercenary: null,
        })
    }
    if (!moved) return now
  }
  return null
}

test('two rich neighbors match each other and stop', () => {
  let s = addArmy(bordering(guarded()), idle, 'army-2', 'north', 'a', ['knight'])
  s = {
    ...s,
    war: { ...s.war, truces: [{ a: 'south', b: 'north', until: s.day + 100_000 }] },
  }
  const end = standstill(s, idle)
  expect(end).not.toBeNull()
  const units = (country: string) =>
    Object.values(end!.military.armies)
      .filter((a) => a.country === country)
      .flatMap((a) => a.regiments.map((x) => x.unit))
  // Four knights each, well under what c or a can feed.
  expect(units('north')).toEqual(Array(4).fill('knight'))
  expect(units('south')).toEqual(Array(4).fill('knight'))
  expect(supplyLimit(end!, idle, 'south', 'c')).toBeGreaterThan(4)
})

/** The regiments sent home and the units recruited, in the order `south` names them. */
const swapped = (s: GameState, r: GameRules = idle) =>
  recruitMoves(s, r, 'south').flatMap((m) =>
    m.type === 'recruit' ? [m.unit] : m.type === 'disbandRegiment' ? [m.regiment] : [],
  )
/** South rich in c with one army of `units`, north without any: nothing for it to recruit in peace. */
const settledSouth = (units: readonly string[], r: GameRules = idle) =>
  wealthy(addArmy(empty(r), r, 'army-1', 'south', 'c', units), 'south')
/** `s` with `n` of south's knights in training. */
const training = (s: GameState, n: number): GameState => ({
  ...s,
  military: {
    ...s.military,
    training: Array.from({ length: n }, (_, i) => ({
      id: `training-${i}`,
      country: 'south',
      province: 'c',
      unit: 'knight',
      daysLeft: 30,
    })),
  },
})

test('a rich AI at peace swaps its weakest regiment for its best unit, one a month', () => {
  expect(swapped(settledSouth(['mage', 'spear', 'spear', 'mage']))).toEqual(['army-1-r1', 'knight'])
  // Only its best unit left: nothing to swap.
  expect(swapped(settledSouth(['knight', 'knight']))).toEqual([])
})

test('it swaps for a dearer unit of the same strength, and never back', () => {
  expect(swapped(settledSouth(['knight'], dearMages), dearMages)).toEqual(['army-1-r0', 'mage'])
  expect(swapped(settledSouth(['mage'], dearMages), dearMages)).toEqual([])
})

test('it swaps only while under a tenth of its regiments, at least one, are in training', () => {
  const three = settledSouth(['spear', 'spear', 'spear'])
  expect(swapped(training(three, 0))).toHaveLength(2)
  expect(swapped(training(three, 1))).toEqual([])
  const half: GameRules = { ...idle, ai: { ...idle.ai, swapShare: percent(50) } }
  const four = settledSouth(['spear', 'spear', 'spear', 'spear'], half)
  expect(swapped(training(four, 1), half)).toHaveLength(2)
  expect(swapped(training(four, 2), half)).toEqual([])
})

test('it does not swap while poor, at war, or with something to recruit', () => {
  const s = settledSouth(['spear', 'spear'])
  expect(swapped(s, rules)).toEqual([])
  expect(swapped(withWar(s, ['south'], ['north']))).not.toContain('army-1-r0')
  expect(swapped(menaced(s))).not.toContain('army-1-r0')
})

test('a swap passes over mercenaries, and regiments in battle, retreating or on foreign land', () => {
  // Each time army-1's spear can't go: alone nothing is swapped, beside a mage in army-2 the mage is.
  const cases: ((s: GameState) => GameState)[] = [
    (s) => {
      const a = army(s, 'army-1')
      const hired = { ends: s.day + 300, totalDays: 0 }
      const regiments = a.regiments.map((x) => ({ ...x, mercenary: hired }))
      return {
        ...s,
        military: { ...s.military, armies: { ...s.military.armies, [a.id]: { ...a, regiments } } },
      }
    },
    (s) => addBattle(addArmy(s, idle, 'army-3', REBELS, 'c', ['levy']), ['army-1'], ['army-3']),
    (s) => addArmy(s, idle, 'army-1', 'south', 'c', ['spear'], { retreating: true }),
    (s) => addArmy(s, idle, 'army-1', 'south', 'd', ['spear']),
  ]
  for (const stuck of cases) {
    const alone = stuck(settledSouth(['spear']))
    expect(swapped(alone)).toEqual([])
    expect(swapped(addArmy(alone, idle, 'army-2', 'south', 'c', ['mage']))).toEqual([
      'army-2-r0',
      'knight',
    ])
  }
})

test('with no men to spare, the old regiment makes the new one', () => {
  const drained = (soldiers: number): GameState => {
    const s = settledSouth(['spear'])
    const a = army(s, 'army-1')
    const regiments = a.regiments.map((x) => ({ ...x, soldiers: fixed(soldiers) }))
    return {
      ...s,
      countries: { ...s.countries, south: { ...s.countries.south!, manpowerPool: 0 } },
      military: { ...s.military, armies: { ...s.military.armies, [a.id]: { ...a, regiments } } },
    }
  }
  expect(swapped(drained(1000))).toEqual(['army-1-r0', 'knight'])
  // Too few come back to fill the new one: the old one stays.
  expect(swapped(drained(400))).toEqual([])
})

test('it keeps its old regiment when no better one can be kept', () => {
  expect(swapped(setStock(settledSouth(['spear']), 'south', 'equipment', 0))).toEqual([])
})

test('no commander is sent to an army its swap emptied', () => {
  // army-1's spear outnumbers army-2's worn mages, so its commander would have gone there.
  let s = addArmy(settledSouth(['spear']), idle, 'army-2', 'south', 'c', ['mage'])
  const worn = army(s, 'army-2')
  const regiments = worn.regiments.map((x) => ({ ...x, soldiers: fixed(500) }))
  const armies = { ...s.military.armies, 'army-2': { ...worn, regiments } }
  s = withCommanders({ ...s, military: { ...s.military, armies } }, 'south', [[1, 1]])
  expect(recruitMoves(s, idle, 'south')).toEqual([
    { type: 'disbandRegiment', regiment: 'army-1-r0' },
    { type: 'recruit', province: 'c', unit: 'knight' },
    { type: 'assignCommander', commander: 'commander-x0', army: 'army-2' },
  ])
})

test('two rich neighbors that swap still come to a standstill', () => {
  // Neither has a rival, so only the neighbor rule and swaps arm them.
  const calm: GameRules = { ...idle, ai: { ...idle.ai, countries: {} } }
  let s = addArmy(bordering(empty(calm)), calm, 'army-1', 'south', 'c', ['spear', 'spear', 'mage'])
  s = addArmy(s, calm, 'army-2', 'north', 'a', ['spear', 'spear', 'spear', 'spear'])
  const end = standstill(s, calm)
  expect(end).not.toBeNull()
  const units = (country: string) =>
    Object.values(end!.military.armies)
      .filter((a) => a.country === country)
      .flatMap((a) => a.regiments.map((x) => x.unit))
  // As many regiments as the bigger army had at the start, all knights now.
  expect(units('north')).toEqual(Array(4).fill('knight'))
  expect(units('south')).toEqual(Array(4).fill('knight'))
})
