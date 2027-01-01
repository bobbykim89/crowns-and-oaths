import { expect, test } from 'vitest'
import { dayFlows } from './first-day'
import { ONE, ratio } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { startReasons, type StartReason } from './start-reasons'
import {
  addArmy,
  normal,
  onlyArmies,
  rebellionRules,
  setStock,
  withBuildings,
  withColonies,
  withHarvest,
  withProvince,
  withRelation,
  withRules,
} from './test-rules'

// North starts with a, b (minerals) and e; south with c. d, between a and c, is unowned.

type Edit = Parameters<typeof withRules>[0]
const world = (edit: Edit = () => {}, country = 'north') => {
  const rules = withRules(edit)
  return { rules, state: normal(newGame(rules, 1, country)) }
}
const kinds = (reasons: readonly StartReason[]) => reasons.map((r) => r.kind)
const harder = (state: GameState, rules: GameRules, country = 'north') =>
  startReasons(state, rules, country).harder
const easier = (state: GameState, rules: GameRules, country = 'north') =>
  startReasons(state, rules, country).easier

test('small: as many provinces as the limit or fewer', () => {
  const at = world((r) => (r.difficulty.start.smallProvinces = 3))
  expect(harder(at.state, at.rules)).toContainEqual({ kind: 'small', provinces: 3 })
  const past = world((r) => (r.difficulty.start.smallProvinces = 2))
  expect(kinds(harder(past.state, past.rules))).not.toContain('small')
})

test('large, on worse trade terms: from the trade rules’ limit', () => {
  const at = world((r) => (r.trade.large.provinces = 3))
  expect(easier(at.state, at.rules)).toContainEqual({ kind: 'large', provinces: 3 })
  expect(kinds(harder(at.state, at.rules))).toContain('worseTerms')
  const below = world((r) => (r.trade.large.provinces = 4))
  expect(kinds(easier(below.state, below.rules))).not.toContain('large')
  expect(kinds(harder(below.state, below.rules))).not.toContain('worseTerms')
})

test('unfriendly: a relationship below the limit, on the border or not', () => {
  const { rules, state } = world()
  const south = { kind: 'unfriendly', countries: ['south'], more: 0 }
  expect(harder(withRelation(state, 'north', 'south', 39), rules)).toContainEqual(south)
  expect(kinds(harder(withRelation(state, 'north', 'south', 40), rules))).not.toContain(
    'unfriendly',
  )
  // A country without land is nobody's enemy yet.
  const gone = withProvince(withRelation(state, 'north', 'south', 10), 'c', { owner: null })
  expect(kinds(harder(gone, rules))).not.toContain('unfriendly')
})

test('friendly: a neighbour at the trade rules’ limit, and only across a land border', () => {
  const { rules, state } = world()
  const bordering = withProvince(state, 'd', { owner: 'south' })
  const south = { kind: 'friendly', countries: ['south'], more: 0 }
  expect(easier(withRelation(bordering, 'north', 'south', 60), rules)).toContainEqual(south)
  expect(kinds(easier(withRelation(bordering, 'north', 'south', 59), rules))).not.toContain(
    'friendly',
  )
  expect(kinds(easier(withRelation(state, 'north', 'south', 60), rules))).not.toContain('friendly')
})

test('stronger: a neighbour with twice the soldiers, unless it is friendly', () => {
  const { rules, state } = world()
  const unit = rules.military.units[0]!.id
  const two = onlyArmies(addArmy(state, rules, 'n90', 'north', 'a', [unit]), ['n90'])
  const armed = addArmy(two, rules, 's91', 'south', 'c', [unit, unit])
  const facing = withRelation(withProvince(armed, 'd', { owner: 'south' }), 'north', 'south', 50)
  const south = { kind: 'stronger', countries: ['south'], more: 0 }
  expect(harder(facing, rules)).toContainEqual(south)
  expect(kinds(harder(withRelation(facing, 'north', 'south', 60), rules))).not.toContain('stronger')
  // Not across d while it's unowned.
  expect(kinds(harder(withProvince(facing, 'd', { owner: null }), rules))).not.toContain('stronger')
  // One soldier fewer isn't twice.
  const army = facing.military.armies.s91!
  const fewer = army.regiments.map((g, i) => (i === 0 ? { ...g, soldiers: g.soldiers - ONE } : g))
  const short: GameState = {
    ...facing,
    military: {
      ...facing.military,
      armies: { ...facing.military.armies, s91: { ...army, regiments: fewer } },
    },
  }
  expect(kinds(harder(short, rules))).not.toContain('stronger')
  // With no soldiers of its own, any army is stronger.
  expect(harder(onlyArmies(facing, ['s91']), rules)).toContainEqual(south)
  // Neither has soldiers.
  expect(kinds(harder(onlyArmies(facing, []), rules))).not.toContain('stronger')
})

test('ore: none of its own, some of what it uses, or all', () => {
  const { rules, state } = world()
  const bare = withBuildings(withBuildings(state, 'a', []), 'b', [])
  const without = withProvince(bare, 'b', { owner: null })
  expect(kinds(harder(without, rules))).toContain('noOre')
  expect(kinds(easier(without, rules))).not.toContain('allOre')
  // It mines some and uses none.
  expect(dayFlows(bare, rules, 'north').minerals.used).toBe(0)
  expect(dayFlows(bare, rules, 'north').minerals.made).toBeGreaterThan(0)
  expect(kinds(easier(bare, rules))).toContain('allOre')
  // Workshops past what it mines.
  const busy = withBuildings(bare, 'a', ['workshop', 'workshop', 'workshop', 'workshop'])
  const { made, used } = dayFlows(busy, rules, 'north').minerals
  expect(made).toBeLessThan(used)
  const percentMined = Math.floor((made * 100) / used)
  expect(harder(busy, rules)).toContainEqual({ kind: 'someOre', percent: percentMined })
  expect(kinds(easier(busy, rules))).not.toContain('allOre')
  // What is in stock is not mined.
  expect(harder(setStock(busy, 'north', 'minerals', 1000 * ONE), rules)).toContainEqual({
    kind: 'someOre',
    percent: percentMined,
  })
})

test('a little ore reads as 1%, never 0%', () => {
  const { rules, state } = world((r) => {
    r.economy.minerals.perInfrastructure = 1
  })
  const bare = withBuildings(withBuildings(state, 'b', []), 'a', ['workshop'])
  expect(dayFlows(bare, rules, 'north').minerals.made).toBeGreaterThan(0)
  expect(harder(bare, rules)).toContainEqual({ kind: 'someOre', percent: 1 })
})

test('food: short below what it eats, a surplus from the limit, and nothing between', () => {
  const { rules, state } = world()
  const { made, used } = dayFlows(state, rules, 'north').food
  const share = ratio(made, used)
  expect(share).toBeGreaterThan(ONE)
  const limit = (foodSurplus: number): GameRules => ({
    ...rules,
    difficulty: { ...rules.difficulty, start: { ...rules.difficulty.start, foodSurplus } },
  })
  expect(kinds(easier(state, limit(share)))).toContain('foodSurplus')
  expect(kinds(easier(state, limit(share + 1)))).not.toContain('foodSurplus')
  expect(kinds(harder(state, limit(share + 1)))).not.toContain('foodShort')
  const hungry = world((r) => (r.economy.food.eatenPerPopulation = 5_000))
  expect(kinds(harder(hungry.state, hungry.rules))).toContain('foodShort')
  expect(kinds(easier(hungry.state, hungry.rules))).not.toContain('foodSurplus')
})

test('a poor or bountiful first harvest changes no reason, nor the state', () => {
  const { rules, state } = world()
  const { made, used } = dayFlows(state, rules, 'north').food
  // At the very limit, so a harvest that counted would cross it.
  const edge: GameRules = {
    ...rules,
    difficulty: {
      ...rules.difficulty,
      start: { ...rules.difficulty.start, foodSurplus: ratio(made, used) },
    },
  }
  for (const harvest of ['normal', 'poor', 'bountiful']) {
    const s = withHarvest(state, 'north', harvest)
    const before = JSON.parse(JSON.stringify(s)) as GameState
    expect(kinds(easier(s, edge)), harvest).toContain('foodSurplus')
    expect(s).toEqual(before)
  }
  const past: GameRules = {
    ...edge,
    difficulty: {
      ...edge.difficulty,
      start: { ...edge.difficulty.start, foodSurplus: ratio(made, used) + 1 },
    },
  }
  expect(kinds(easier(withHarvest(state, 'north', 'bountiful'), past))).not.toContain('foodSurplus')
})

test('no land neighbours: no other country’s land touches its own', () => {
  const { rules, state } = world()
  expect(kinds(easier(state, rules))).toContain('noNeighbours')
  const bordering = withProvince(state, 'd', { owner: 'south' })
  expect(kinds(easier(bordering, rules))).not.toContain('noNeighbours')
})

test('luxuries: each kind of its provinces once, in map order', () => {
  const { rules, state } = world((r) => {
    for (const p of r.provinces) {
      if (p.key === 'a' || p.key === 'e') p.luxury = 'furs'
      if (p.key === 'b') p.luxury = 'spices'
    }
  })
  expect(easier(state, rules)).toContainEqual({ kind: 'luxuries', kinds: ['furs', 'spices'] })
  const none = world()
  expect(kinds(easier(none.state, none.rules))).not.toContain('luxuries')
})

test('may break away: the provinces a slave rebellion or a colonies’ rising would take', () => {
  const slaves = rebellionRules()
  const s = newGame(slaves, 1, 'north')
  const held = slaves.provinces.filter(
    (p) => s.provinces[p.key]?.owner === 'north' && ['r1', 'r2'].includes(p.region),
  ).length
  expect(held).toBeGreaterThan(0)
  expect(harder(s, slaves)).toContainEqual({ kind: 'breakaway', provinces: held })

  const colonial = withColonies()
  // d is north's colony, in a region the bond covers.
  const colony = newGame(colonial, 1, 'north')
  expect(harder(colony, colonial)).toContainEqual({ kind: 'breakaway', provinces: 1 })
  expect(kinds(harder(colony, colonial, 'south'))).not.toContain('breakaway')
  const without = withProvince(colony, 'd', { owner: null })
  expect(kinds(harder(without, colonial))).not.toContain('breakaway')
})

test('a country with no land, no soldiers and no food eaten has reasons without a crash', () => {
  const { rules, state } = world()
  const gone = onlyArmies(
    ['a', 'b', 'e'].reduce((s, key) => withProvince(s, key, { owner: null }), state),
    [],
  )
  expect(startReasons(gone, rules, 'north')).toEqual({
    harder: [{ kind: 'small', provinces: 0 }, { kind: 'noOre' }],
    easier: [{ kind: 'noNeighbours' }],
  })
})
