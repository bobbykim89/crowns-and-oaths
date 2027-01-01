import { expect, test } from 'vitest'
import { applyCommand } from './commands'
import { nextFloat, seedDice } from './dice'
import { pairKey } from './diplomacy-rules'
import { eatenBy, emptyLedger, foodDemand, ledgerChange, type EventTargets } from './economy-state'
import type { Condition, Effect } from './event-rules'
import {
  applyEffects,
  conditionHolds,
  monthOfTax,
  mostRestless,
  paymentProblem,
  protections,
  upfrontCost,
} from './event-effects'
import { fixed, mul, ONE, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { provinceOutput } from './province-output'
import {
  addArmy,
  addFleet,
  normal,
  runDays,
  setRevolt,
  setStability,
  setStock,
  setTaxLevel,
  testRules,
  withAdvisor,
  withBuildings,
  withHarvest,
  withProvince,
  withRules,
  BALANCE_METER,
  federationRules,
  treaty,
  withEast,
  withFaction,
  withMeter,
  withRelation,
  withTreaty,
  withWar,
  regionalRules,
  withRegionValue,
  withColonies,
  withSeaLane,
  withInfirmary,
  withStaffed,
} from './test-rules'
import { cedeProvince } from './ownership'
import { hasTreaty, isFederation, relationOf } from './diplomacy'
import { factionBonus, meterValue } from './meters'
import { hasClaim, truceBetween, withTruces } from './war'
import { EMPTY_MONTH, type Route } from './trade'

// North owns a, b and e (all in the west); south owns c (east); d is unowned (east).
const rules = testRules()
const g = () => normal(newGame(rules, 1))
const none: EventTargets = {
  province: null,
  building: null,
  advisorType: null,
  advisor: null,
  person: null,
  subject: null,
  matches: [],
}
const at = (province: string, more: Partial<EventTargets> = {}): EventTargets => ({
  ...none,
  province,
  ...more,
})
const source = { from: 'event' as const, id: 'test_country' }
const apply = (s: GameState, effects: Effect[], targets = none, country = 'north') =>
  applyEffects(s, rules, country, targets, effects, source)

/** A game whose last month's tax and corruption are set by hand. */
function withLastMonth(s: GameState, tax: number, corruption = 0): GameState {
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, tax, corruption } }
  return {
    ...s,
    countries: { ...s.countries, north: { ...s.countries.north!, lastMonth } },
  }
}

test("a month of tax is last month's tax before corruption", () => {
  const s = withLastMonth(g(), fixed(52), -fixed(9))
  expect(monthOfTax(s, rules, 'north')).toBe(fixed(52))
})

test('a month of tax is never less than the floor', () => {
  expect(monthOfTax(g(), rules, 'north')).toBe(fixed(10))
  // After the first month, last month's: a small country's month of tax over 31 days is below the floor.
  const later = runDays(g(), 31)
  expect(later.countries.north!.lastMonth!.gold.tax).toBeLessThan(fixed(10))
  expect(monthOfTax(later, rules, 'north')).toBe(fixed(10))
})

test("before the first month ends, a month of tax is a full month at today's rate", () => {
  // A hundred times the people: well over the floor.
  const s = withProvince(g(), 'a', { population: 15_000_000 })
  const perDay = ['a', 'b', 'e'].reduce((sum, key) => sum + provinceOutput(s, rules, key).tax, 0)
  expect(monthOfTax(s, rules, 'north')).toBe(perDay * monthsToDays(rules, 1))
  expect(monthOfTax(s, rules, 'north')).toBeGreaterThan(fixed(10))
  // A province in revolt pays nothing, so it doesn't count.
  const risen = setRevolt(s, 'a')
  expect(monthOfTax(risen, rules, 'north')).toBe(fixed(10))
})

test('each condition kind holds and fails as described', () => {
  const s = withBuildings(
    withProvince(
      withAdvisor(
        setTaxLevel(
          setStability(withHarvest(g(), 'north', 'poor'), 'north', fixed(35)),
          'north',
          'high',
        ),
        'north',
        'interior',
        1,
      ),
      'b',
      { stability: fixed(45), shortfall: percent(10) },
    ),
    'b',
    ['farm'],
  )
  const holds = (c: Condition, province: string | null = 'b', state = s) =>
    conditionHolds(state, rules, 'north', province, c)
  expect(holds({ kind: 'stabilityBelow', points: fixed(40) })).toBe(true)
  expect(holds({ kind: 'stabilityBelow', points: fixed(35) })).toBe(false)
  expect(holds({ kind: 'stabilityAtLeast', points: fixed(35) })).toBe(true)
  expect(holds({ kind: 'taxLevelAtLeast', level: 'high' })).toBe(true)
  expect(holds({ kind: 'taxLevelAtLeast', level: 'very_high' })).toBe(false)
  expect(holds({ kind: 'taxLevelAtMost', level: 'moderate' })).toBe(false)
  expect(holds({ kind: 'harvest', in: ['poor'] })).toBe(true)
  expect(holds({ kind: 'harvest', in: ['normal', 'bountiful'] })).toBe(false)
  expect(holds({ kind: 'hasAdvisor' })).toBe(true)
  expect(holds({ kind: 'hasAdvisor' }, 'b', g())).toBe(false)
  expect(holds({ kind: 'months', in: [1] })).toBe(true)
  expect(holds({ kind: 'months', in: [2, 3] })).toBe(false)
  expect(holds({ kind: 'localStabilityBelow', points: fixed(50) })).toBe(true)
  expect(holds({ kind: 'localStabilityBelow', points: fixed(45) })).toBe(false)
  expect(holds({ kind: 'localStabilityBelow', points: fixed(50) }, null)).toBe(false)
  expect(holds({ kind: 'hasBuilding', in: null })).toBe(true)
  expect(holds({ kind: 'hasBuilding', in: ['mine'] })).toBe(false)
  expect(holds({ kind: 'hasBuilding', in: null }, 'e')).toBe(false)
  expect(holds({ kind: 'foodShortfall' })).toBe(true)
  expect(holds({ kind: 'foodShortfall' }, 'a')).toBe(false)
  const either: Condition = {
    kind: 'anyOf',
    conditions: [{ kind: 'foodShortfall' }, { kind: 'harvest', in: ['bountiful'] }],
  }
  expect(holds(either)).toBe(true)
  expect(holds(either, 'a')).toBe(false)
  const corrupt = withLastMonth(s, fixed(100), -fixed(15))
  expect(holds({ kind: 'corruptionAtLeast', share: percent(15) }, null, corrupt)).toBe(true)
  expect(holds({ kind: 'corruptionAtLeast', share: percent(16) }, null, corrupt)).toBe(false)
  expect(holds({ kind: 'corruptionAtLeast', share: percent(1) }, null, g())).toBe(false)
})

test('gold months and building shares are priced from the country', () => {
  const s = withLastMonth(g(), fixed(40))
  expect(upfrontCost(s, rules, 'north', none, [{ kind: 'gold', months: -fixed(1.5) }])).toEqual({
    gold: fixed(60),
    food: 0,
    goods: 0,
    equipment: 0,
  })
  const farm = rules.buildings.find((b) => b.id === 'farm')!
  expect(
    upfrontCost(s, rules, 'north', at('b', { building: 'farm' }), [
      { kind: 'gold', buildingShare: percent(-50) },
    ]).gold,
  ).toBe(mul(farm.cost.gold, percent(50)))
  // Gains cost nothing.
  expect(upfrontCost(s, rules, 'north', none, [{ kind: 'gold', months: fixed(2) }]).gold).toBe(0)
})

test('food is priced in days of the province or the country', () => {
  const s = g()
  expect(
    upfrontCost(s, rules, 'north', at('b'), [{ kind: 'food', days: -30, of: 'province' }]).food,
  ).toBe(eatenBy(s.provinces.b!.population, rules) * 30)
  expect(
    upfrontCost(s, rules, 'north', at('b'), [{ kind: 'food', days: -10, of: 'country' }]).food,
  ).toBe(foodDemand(s, rules, 'north') * 10)
})

test('with gold below zero, an option that takes no gold still works, and one that gives gold too', () => {
  const broke = setStock(g(), 'north', 'gold', -fixed(5))
  expect(paymentProblem(broke, rules, 'north', none, [])).toBeNull()
  expect(
    paymentProblem(broke, rules, 'north', none, [{ kind: 'gold', months: fixed(1) }]),
  ).toBeNull()
  expect(
    paymentProblem(broke, rules, 'north', none, [{ kind: 'stability', points: -fixed(5) }]),
  ).toBeNull()
  expect(paymentProblem(broke, rules, 'north', none, [{ kind: 'gold', months: -fixed(1) }])).toBe(
    'ui.event.needGold',
  )
})

test("an option the country can't pay is refused", () => {
  const pay: Effect[] = [{ kind: 'gold', months: -fixed(1) }]
  expect(paymentProblem(setStock(g(), 'north', 'gold', fixed(10)), rules, 'north', none, pay)).toBe(
    null,
  )
  expect(paymentProblem(setStock(g(), 'north', 'gold', fixed(9)), rules, 'north', none, pay)).toBe(
    'ui.event.needGold',
  )
  expect(
    paymentProblem(setStock(g(), 'north', 'food', 0), rules, 'north', at('b'), [
      { kind: 'food', days: -1, of: 'province' },
    ]),
  ).toBe('ui.event.needFood')
  // Gold inside a gamble isn't taken up front.
  const gamble: Effect[] = [
    {
      kind: 'gamble',
      outcomes: [{ id: 'x', chance: ONE, effects: [{ kind: 'gold', months: -fixed(100) }] }],
    },
  ]
  expect(paymentProblem(setStock(g(), 'north', 'gold', 0), rules, 'north', none, gamble)).toBe(null)
})

test('gold and food go to the Events ledger lines', () => {
  const s = g()
  const { state } = apply(
    s,
    [
      { kind: 'gold', months: -fixed(1) },
      { kind: 'food', days: -10, of: 'province' },
    ],
    at('b'),
  )
  const before = s.countries.north!
  const after = state.countries.north!
  expect(after.stock.gold - before.stock.gold).toBe(-fixed(10))
  expect(after.month.gold.events).toBe(-fixed(10))
  expect(after.month.goldIn).toBe(before.month.goldIn)
  const gift = apply(s, [{ kind: 'gold', months: fixed(1) }], at('b')).state.countries.north!
  expect(gift.month.goldIn - before.month.goldIn).toBe(fixed(10))
  expect(after.stock.food - before.stock.food).toBe(after.month.food.events)
  expect(after.month.food.events).toBe(-eatenBy(s.provinces.b!.population, rules) * 10)
  for (const stock of ['gold', 'food'] as const) {
    expect(ledgerChange(after.month, stock) - ledgerChange(before.month, stock)).toBe(
      after.stock[stock] - before.stock[stock],
    )
  }
})

test("stability effects collect as the month's event pushes", () => {
  const { state } = apply(g(), [
    { kind: 'stability', points: -fixed(5) },
    { kind: 'stability', points: fixed(2) },
  ])
  expect(state.countries.north!.month.stabilityEvents).toBe(-fixed(3))
  expect(state.countries.north!.stability).toBe(fixed(50))
})

test('population changes by its share at once, never below 1', () => {
  const s = g()
  const { state } = apply(s, [{ kind: 'population', share: percent(-3) }], at('b'))
  expect(state.provinces.b!.population).toBe(97_000)
  const tiny = withProvince(s, 'b', { population: 1 })
  expect(
    apply(tiny, [{ kind: 'population', share: percent(-50) }], at('b')).state.provinces.b!
      .population,
  ).toBe(1)
  // No province: nothing changes.
  expect(apply(s, [{ kind: 'population', share: percent(-3) }]).state.provinces).toEqual(
    s.provinces,
  )
})

test("a modifier effect starts on the country or the event's province", () => {
  const s = g()
  const { state } = apply(
    s,
    [
      { kind: 'modifier', modifier: 'tax', amount: percent(-20), months: 12, on: 'country' },
      { kind: 'modifier', modifier: 'farming', amount: percent(20), months: 6, on: 'province' },
    ],
    at('b'),
  )
  expect(state.countries.north!.modifiers).toEqual([
    {
      from: 'event',
      source: 'test_country',
      kind: 'tax',
      amount: percent(-20),
      province: null,
      until: s.day + monthsToDays(rules, 12),
    },
    {
      from: 'event',
      source: 'test_country',
      kind: 'farming',
      amount: percent(20),
      province: 'b',
      until: s.day + monthsToDays(rules, 6),
    },
  ])
})

test("an event's revolt lasts until its modifier ends, even where stability is high", () => {
  // The rebels who rise in b (every country's land raises them) wait longer than the test to break away.
  const slow = {
    ...rules,
    military: { ...rules.military, war: { ...rules.military.war, breakawayMonths: 24 } },
  }
  const run = (from: GameState, days: number) => runDays(from, days, slow)
  // At 70, the province's -20 leaves it at 50, well above the threshold of 30.
  const s = setStability(g(), 'north', fixed(70))
  const risen = apply(s, [{ kind: 'revolt' }], at('b')).state
  const feb = run(risen, 31)
  expect(feb.provinces.b!.revolt).toBe(true)
  // The modifier ends on day 183 (3 July) and goes on the first 1st after, 1 August (day 212).
  const july = run(risen, 211)
  expect(july.provinces.b!.revolt).toBe(true)
  const august = run(risen, 212)
  expect(august.countries.north!.modifiers).toEqual([])
  expect(august.provinces.b!.revolt).toBe(false)
})

test('the tax level moves one step, and not past either end', () => {
  const down = (level: string) =>
    apply(setTaxLevel(g(), 'north', level), [{ kind: 'taxLevel', steps: -1 }]).state.countries
      .north!.taxLevel
  expect(down('high')).toBe('moderate')
  expect(down('very_low')).toBe('very_low')
  const up = apply(setTaxLevel(g(), 'north', 'very_high'), [{ kind: 'taxLevel', steps: 1 }])
  expect(up.state.countries.north!.taxLevel).toBe('very_high')
})

test('a revolt sets the province rising with the revolt modifier, and recomputes its local stability', () => {
  const s = setStability(g(), 'north', fixed(45))
  const { state } = apply(s, [{ kind: 'revolt' }], at('b'))
  expect(state.provinces.b!.revolt).toBe(true)
  expect(state.provinces.b!.stability).toBe(fixed(25))
  expect(state.countries.north!.modifiers).toEqual([
    {
      from: 'event',
      source: 'test_country',
      kind: 'localStability',
      amount: -fixed(20),
      province: 'b',
      until: s.day + monthsToDays(rules, 6),
      holdsRevolt: true,
    },
  ])
})

test('a revolt with no province does nothing', () => {
  const s = g()
  expect(apply(s, [{ kind: 'revolt' }]).state).toEqual(s)
})

test('losing a building removes one of it; a building already gone changes nothing', () => {
  const s = withBuildings(g(), 'b', ['farm', 'farm', 'mine'])
  const once = apply(s, [{ kind: 'loseBuilding' }], at('b', { building: 'farm' })).state
  expect(once.provinces.b!.buildings).toEqual(['farm', 'mine'])
  const gone = apply(s, [{ kind: 'loseBuilding' }], at('b', { building: 'tax_office' })).state
  expect(gone.provinces.b!.buildings).toEqual(['farm', 'farm', 'mine'])
})

test('losing a building takes its staff with it, so buildings and staff stay in step', () => {
  const s = withBuildings(g(), 'b', ['farm', 'mine'])
  const staffed = {
    ...s,
    provinces: {
      ...s.provinces,
      b: {
        ...s.provinces.b!,
        staff: [
          { lowWage: 1, middle: 0, elites: 0, slaves: 0 },
          { lowWage: 2, middle: 0, elites: 0, slaves: 0 },
        ],
      },
    },
  }
  const after = apply(staffed, [{ kind: 'loseBuilding' }], at('b', { building: 'farm' })).state
  expect(after.provinces.b!.buildings).toEqual(['mine'])
  expect(after.provinces.b!.staff).toEqual([{ lowWage: 2, middle: 0, elites: 0, slaves: 0 }])
})

test('an advisor leaving empties the post; an empty post changes nothing', () => {
  const s = withAdvisor(g(), 'north', 'treasury', 3)
  const targets = {
    ...none,
    advisorType: 'treasury',
    advisor: s.countries.north!.advisors.treasury!.id,
  }
  const left = apply(s, [{ kind: 'advisorLeaves' }], targets).state
  expect(left.countries.north!.advisors.treasury).toBeUndefined()
  const again = apply(left, [{ kind: 'advisorLeaves' }], targets)
  expect(again.state).toEqual(left)
  // Someone else in the post stays.
  const other = apply(s, [{ kind: 'advisorLeaves' }], { ...targets, advisor: 'someone-else' })
  expect(other.state).toEqual(s)
})

test('a spread schedules the event in another province of the same region and owner', () => {
  const spread = (chance: number): Effect => ({
    kind: 'spread',
    chance: percent(chance),
    perInfrastructure: percent(-10),
    halvedBy: 'patrol_office',
    min: percent(5),
  })
  // Certain: b (infrastructure 1) spreads to a or e, both north's and in the west.
  const sure = apply(g(), [spread(100)], at('b')).state.countries.north!.spreads
  expect(sure).toHaveLength(1)
  expect(['a', 'e']).toContain(sure[0]!.province)
  expect(sure[0]).toMatchObject({
    event: 'test_country',
    day: g().day + rules.events.spreadDelayDays,
  })
  // Never to a province in revolt, or on the event's cooldown, or another owner's.
  let s = setRevolt(g(), 'a')
  s = {
    ...s,
    countries: {
      ...s.countries,
      north: { ...s.countries.north!, cooldowns: { 'test_country@e': s.day + 100 } },
    },
  }
  expect(apply(s, [spread(100)], at('b')).state.countries.north!.spreads).toEqual([])
  // From a (infrastructure 5) with a patrol office: 100 − 40 = 60, halved to 30%.
  let hits = 0
  for (let seed = 1; seed <= 2000; seed++) {
    const base = withBuildings({ ...g(), dice: seedDice(seed) }, 'a', ['patrol_office'])
    if (apply(base, [spread(100)], at('a')).state.countries.north!.spreads.length > 0) hits++
  }
  expect(hits / 2000).toBeGreaterThan(0.26)
  expect(hits / 2000).toBeLessThan(0.34)
  // Never below the minimum.
  let low = 0
  for (let seed = 1; seed <= 2000; seed++) {
    const base = withBuildings({ ...g(), dice: seedDice(seed) }, 'a', ['patrol_office'])
    if (apply(base, [spread(10)], at('a')).state.countries.north!.spreads.length > 0) low++
  }
  expect(low / 2000).toBeGreaterThan(0.03)
  expect(low / 2000).toBeLessThan(0.07)
})

test('a gamble rolls its outcomes by chance and reports which', () => {
  const gamble: Effect = {
    kind: 'gamble',
    outcomes: [
      { id: 'calm', chance: percent(50), effects: [{ kind: 'stability', points: fixed(3) }] },
      { id: 'rising', chance: percent(50), effects: [{ kind: 'revolt' }] },
    ],
  }
  let calm = 0
  for (let seed = 1; seed <= 2000; seed++) {
    const { state, outcome } = apply({ ...g(), dice: seedDice(seed) }, [gamble], at('b'))
    expect(state.dice).not.toEqual(seedDice(seed))
    if (outcome === 'calm') {
      calm++
      expect(state.countries.north!.month.stabilityEvents).toBe(fixed(3))
      expect(state.provinces.b!.revolt).toBe(false)
    } else {
      expect(outcome).toBe('rising')
      expect(state.provinces.b!.revolt).toBe(true)
    }
  }
  expect(calm / 2000).toBeGreaterThan(0.46)
  expect(calm / 2000).toBeLessThan(0.54)
  expect(apply(g(), []).outcome).toBeNull()
})

test('the most restless province is the lowest local stability not in revolt', () => {
  let s = withProvince(g(), 'b', { stability: fixed(20) })
  s = withProvince(s, 'e', { stability: fixed(20) })
  expect(mostRestless(s, rules, 'north')).toBe('b')
  expect(mostRestless(setRevolt(s, 'b'), rules, 'north')).toBe('e')
  const all = setRevolt(setRevolt(setRevolt(s, 'a'), 'b'), 'e')
  expect(mostRestless(all, rules, 'north')).toBeNull()
})

const repel: Effect = {
  kind: 'repel',
  perProtection: percent(30),
  dominance: fixed(50),
  repelled: { id: 'repulsed', effects: [] },
  raided: {
    id: 'raided',
    effects: [
      { kind: 'gold', months: -fixed(1) },
      { kind: 'food', days: -30, of: 'province' },
      { kind: 'population', share: -percent(3) },
    ],
  },
}
const withDominance = (
  s: GameState,
  zone: string,
  points: number,
  country = 'north',
): GameState => ({
  ...s,
  navy: {
    ...s.navy,
    dominance: {
      ...s.navy.dominance,
      [country]: { ...s.navy.dominance[country], [zone]: fixed(points) },
    },
  },
})

test('each protection adds 30% to repel the pirates', () => {
  // e is north's shore on the north sea's north_sea zone. Dominance is the player's.
  const bare = setStock(normal(newGame(rules, 1, 'north')), 'north', 'food', fixed(100_000))
  expect(protections(bare, rules, 'north', 'e', fixed(50))).toBe(0)
  const walled = withBuildings(bare, 'e', ['fortress'])
  expect(protections(walled, rules, 'north', 'e', fixed(50))).toBe(1)
  // Another country's army doesn't help; one of north's elsewhere doesn't either.
  const foreign = addArmy(walled, rules, 'army-9', 'south', 'e', ['levy'])
  expect(protections(foreign, rules, 'north', 'e', fixed(50))).toBe(1)
  const away = addArmy(walled, rules, 'army-8', 'north', 'b', ['levy'])
  expect(protections(away, rules, 'north', 'e', fixed(50))).toBe(1)
  // A fortress only another terrain gives is no protection; one e's plains give is.
  const onTerrain = (terrain: string) =>
    withRules((r) => {
      const fort = r.buildings.find((b) => b.id === 'fortress')!
      fort.inTerrain = { [terrain]: { fortress: fort.effects.fortress } }
      fort.effects = { ...fort.effects, fortress: null }
    })
  expect(protections(walled, onTerrain('plains'), 'north', 'e', fixed(50))).toBe(1)
  expect(protections(walled, onTerrain('desert'), 'north', 'e', fixed(50))).toBe(0)
  const guarded = addArmy(walled, rules, 'army-1', 'north', 'e', ['levy'])
  expect(protections(guarded, rules, 'north', 'e', fixed(50))).toBe(2)
  expect(protections(withDominance(guarded, 'north_sea', 49), rules, 'north', 'e', fixed(50))).toBe(
    2,
  )
  // Dominance in a zone e doesn't touch doesn't count.
  expect(protections(withDominance(guarded, 'south_sea', 90), rules, 'north', 'e', fixed(50))).toBe(
    2,
  )
  const held = withDominance(guarded, 'north_sea', 50)
  expect(protections(held, rules, 'north', 'e', fixed(50))).toBe(3)
  // The dominance counted is the raided country's own, whoever the player is.
  expect(protections({ ...held, player: 'south' }, rules, 'north', 'e', fixed(50))).toBe(3)
  expect(
    protections(withDominance(guarded, 'north_sea', 90, 'south'), rules, 'north', 'e', fixed(50)),
  ).toBe(2)
  // Three protections: 90% repelled.
  let repelled = 0
  for (let seed = 1; seed <= 2000; seed++) {
    const { outcome } = apply({ ...held, dice: seedDice(seed) }, [repel], at('e'))
    if (outcome === 'repulsed') repelled++
  }
  expect(Math.abs(repelled / 2000 - 0.9)).toBeLessThan(0.03)
})

test('repelled pirates take nothing; otherwise gold, people and food are lost', () => {
  // Two protections: 60% to repel.
  const s = addArmy(
    withBuildings(setStock(g(), 'north', 'food', fixed(100_000)), 'e', ['fortress']),
    rules,
    'army-1',
    'north',
    'e',
    ['levy'],
  )
  let repelled = 0
  let raided = 0
  for (let seed = 1; seed <= 2000; seed++) {
    const before = { ...s, dice: seedDice(seed) }
    const { state, outcome } = apply(before, [repel], at('e'))
    expect(state.dice).not.toEqual(before.dice)
    const north = state.countries.north!
    if (outcome === 'repulsed') {
      repelled++
      expect(north.stock).toEqual(s.countries.north!.stock)
      expect(state.provinces.e!.population).toBe(s.provinces.e!.population)
    } else {
      expect(outcome).toBe('raided')
      raided++
      expect(north.month.gold.events).toBe(-fixed(10))
      expect(north.month.food.events).toBe(-eatenBy(s.provinces.e!.population, rules) * 30)
      expect(state.provinces.e!.population).toBeLessThan(s.provinces.e!.population)
    }
  }
  expect(raided).toBeGreaterThan(0)
  expect(Math.abs(repelled / 2000 - 0.6)).toBeLessThan(0.04)
  // Nothing is taken up front: the raid is a chance, like a gamble's.
  expect(upfrontCost(s, rules, 'north', at('e'), [repel])).toEqual({
    gold: 0,
    food: 0,
    goods: 0,
    equipment: 0,
  })
})

// Phase 12's tools: meters, wars, peace, relations, claims, embargoes and routes.
const muberk = withFaction(rules, 'north', 'muberk', [BALANCE_METER])
const asPlayer = (r = rules) => newGame(r, 1, 'north')
const balanceOf = (s: GameState) => meterValue(s, muberk, 'north', 'balanceOfPower')

/** A route of `owner`'s: international with `partner`, or domestic in province a with null. */
const routeOf = (owner: string, partner: string | null, relationship = fixed(50)): Route => {
  const base = {
    id: `route-${owner}-${partner}`,
    owner,
    merchants: 1,
    relationship,
    stopped: false,
    since: 0,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
  }
  return partner === null
    ? { ...base, kind: 'domestic', province: 'a' }
    : { ...base, kind: 'international', partner, good: 'food', direction: 'sell' }
}
const withRoutes = (s: GameState, routes: Route[]): GameState => ({
  ...s,
  trade: { ...s.trade, routes },
})

test("a meter condition reads the country's meter, half-open", () => {
  const between: Condition = {
    kind: 'meter',
    meter: 'balanceOfPower',
    atLeast: fixed(40),
    below: fixed(60),
  }
  const holds = (value: number) =>
    conditionHolds(
      withMeter(asPlayer(muberk), 'north', 'balanceOfPower', fixed(value)),
      muberk,
      'north',
      null,
      between,
    )
  expect(holds(40)).toBe(true)
  expect(holds(59.9)).toBe(true)
  expect(holds(39.9)).toBe(false)
  expect(holds(60)).toBe(false)
  // A country without the meter never meets it.
  expect(conditionHolds(asPlayer(muberk), muberk, 'south', null, between)).toBe(false)
})

test('a meter effect moves the meter, held to its range, and may start a lean', () => {
  const s = asPlayer(muberk)
  const up = (amount: number, from = s) =>
    applyEffects(
      from,
      muberk,
      'north',
      none,
      [{ kind: 'meter', meter: 'balanceOfPower', amount: fixed(amount) }],
      source,
    ).state
  expect(balanceOf(up(10))).toBe(fixed(60))
  expect(balanceOf(up(80))).toBe(fixed(100))
  expect(balanceOf(up(-80))).toBe(0)
  const leaning = applyEffects(
    s,
    muberk,
    'north',
    none,
    [
      {
        kind: 'meter',
        meter: 'balanceOfPower',
        amount: fixed(5),
        lean: { perMonth: fixed(0.5), months: 24 },
      },
    ],
    source,
  ).state
  expect(leaning.factions.north!.meters.balanceOfPower).toEqual({
    value: fixed(55),
    lean: { perMonth: fixed(0.5), until: s.day + monthsToDays(muberk, 24), source },
  })
  // A move without a lean keeps the one running.
  expect(up(1, leaning).factions.north!.meters.balanceOfPower!.lean).toEqual(
    leaning.factions.north!.meters.balanceOfPower!.lean,
  )
})

test("a meter effect moves a computer-played country's meter", () => {
  const s = newGame(muberk, 1, 'south')
  const up = applyEffects(
    s,
    muberk,
    'north',
    none,
    [{ kind: 'meter', meter: 'balanceOfPower', amount: fixed(10) }],
    source,
  ).state
  expect(balanceOf(up)).toBe(fixed(60))
})

test('a newer lean replaces the older', () => {
  const s = asPlayer(muberk)
  const lean = (perMonth: number, months: number): Effect => ({
    kind: 'meter',
    meter: 'balanceOfPower',
    amount: 0,
    lean: { perMonth: fixed(perMonth), months },
  })
  const after = applyEffects(
    s,
    muberk,
    'north',
    none,
    [lean(0.5, 24), lean(-0.5, 12)],
    source,
  ).state
  expect(after.factions.north!.meters.balanceOfPower!.lean).toEqual({
    perMonth: fixed(-0.5),
    until: s.day + monthsToDays(muberk, 12),
    source,
  })
})

test('atWar holds while the country fights in the war', () => {
  const peace = g()
  const war = withWar(peace, ['north'], ['south'])
  const atWar = (s: GameState, is: boolean, country = 'north') =>
    conditionHolds(s, rules, country, null, { kind: 'atWar', is })
  expect(atWar(peace, true)).toBe(false)
  expect(atWar(peace, false)).toBe(true)
  expect(atWar(war, true)).toBe(true)
  expect(atWar(war, true, 'south')).toBe(true)
  expect(atWar(war, false)).toBe(false)
})

test('hasDecision holds once the decision was taken', () => {
  const s = g()
  const taken: Condition = { kind: 'hasDecision', decision: 'hold_festival' }
  expect(conditionHolds(s, rules, 'north', null, taken)).toBe(false)
  const north = s.countries.north!
  const after = {
    ...s,
    countries: { ...s.countries, north: { ...north, decisions: { hold_festival: s.day - 1000 } } },
  }
  // Long after its cooldown, it was still taken.
  expect(conditionHolds(after, rules, 'north', null, taken)).toBe(true)
})

test('hasRoute holds with a running route to that partner or faction', () => {
  const r = withFaction(rules, 'south', 'kush', [])
  const s = withRoutes(g(), [routeOf('north', 'south')])
  const has = (state: GameState, partner: string | null) =>
    conditionHolds(state, r, 'north', null, { kind: 'hasRoute', partner })
  expect(has(s, 'south')).toBe(true)
  expect(has(s, 'kush')).toBe(true)
  expect(has(s, null)).toBe(true)
  expect(has(s, 'east')).toBe(false)
  expect(has(g(), null)).toBe(false)
  // A stopped route doesn't count; a domestic one isn't with a partner.
  expect(has(withRoutes(g(), [{ ...routeOf('north', 'south'), stopped: true }]), 'south')).toBe(
    false,
  )
  expect(has(withRoutes(g(), [routeOf('north', null)]), 'south')).toBe(false)
})

test('a middleman route counts as a route with each of its ends', () => {
  const r = withEast((x) => {
    x.start.owners.d = 'east'
  })
  const { id, owner, merchants, relationship, stopped, since, month, lastMonth, limit } = routeOf(
    'south',
    null,
  )
  const route: Route = {
    id,
    owner,
    merchants,
    relationship,
    stopped,
    since,
    month,
    lastMonth,
    limit,
    kind: 'middleman',
    seller: 'north',
    buyer: 'east',
    good: 'food',
  }
  const s = withRoutes(normal(newGame(r, 1, 'south')), [route])
  const has = (partner: string | null) =>
    conditionHolds(s, r, 'south', null, { kind: 'hasRoute', partner })
  expect([has('north'), has('east'), has(null)]).toEqual([true, true, true])
  const moved = (partner: string) =>
    applyEffects(
      s,
      r,
      'south',
      none,
      [{ kind: 'routeRelationship', partner, amount: fixed(10) }],
      source,
    ).state.trade.routes[0]!.relationship
  expect(moved('north')).toBe(fixed(60))
  expect(moved('east')).toBe(fixed(60))
})

test('relation with a faction changes every country of it', () => {
  const r = withFaction(withFaction(withEast(), 'south', 'kush', []), 'east', 'kush', [])
  const s = normal(newGame(r, 1, 'north'))
  const after = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'relation', with: 'kush', amount: fixed(-15) }],
    source,
  ).state
  expect(relationOf(after, 'north', 'south')).toBe(relationOf(s, 'north', 'south') - fixed(15))
  expect(relationOf(after, 'north', 'east')).toBe(relationOf(s, 'north', 'east') - fixed(15))
  const one = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'relation', with: 'east', amount: fixed(10) }],
    source,
  ).state
  expect(relationOf(one, 'north', 'east')).toBe(relationOf(s, 'north', 'east') + fixed(10))
  expect(relationOf(one, 'north', 'south')).toBe(relationOf(s, 'north', 'south'))
})

test('a claim effect gives a claim that lasts as a justified one, refreshing one held', () => {
  const s = g()
  const years = rules.military.war.claims.years
  const until = s.day + monthsToDays(rules, years * 12)
  const after = apply(s, [{ kind: 'claim', on: 'south' }]).state
  expect(after.war.claims).toEqual([{ country: 'north', on: 'south', until }])
  const old = {
    ...s,
    war: { ...s.war, claims: [{ country: 'north', on: 'south', until: s.day + 5 }] },
  }
  expect(apply(old, [{ kind: 'claim', on: 'south' }]).state.war.claims).toEqual([
    { country: 'north', on: 'south', until },
  ])
})

test('a bonus effect is permanent and read by factionBonus', () => {
  const s = asPlayer(muberk)
  const bonus: Effect = { kind: 'bonus', stat: 'army.attack', amount: percent(10) }
  const once = applyEffects(s, muberk, 'north', none, [bonus], source).state
  expect(once.factions.north!.bonuses).toEqual({ 'army.attack': percent(10) })
  // Beside the Balance's 5% at 50.
  expect(factionBonus(once, muberk, 'north', 'army.attack')).toBe(percent(15))
  const twice = applyEffects(once, muberk, 'north', none, [bonus], source).state
  expect(twice.factions.north!.bonuses['army.attack']).toBe(percent(20))
})

test("routeRelationship moves only the player's routes with that partner, within 0-100", () => {
  const routes = [routeOf('north', 'south'), routeOf('north', null), routeOf('south', 'north')]
  const s = withRoutes(g(), routes)
  const move = (amount: number, partner: string | null = 'south') =>
    apply(s, [
      { kind: 'routeRelationship', partner, amount: fixed(amount) },
    ]).state.trade.routes.map((r) => r.relationship)
  expect(move(10)).toEqual([fixed(60), fixed(50), fixed(50)])
  expect(move(70)).toEqual([fixed(100), fixed(50), fixed(50)])
  expect(move(-70)).toEqual([0, fixed(50), fixed(50)])
  expect(move(10, null)).toEqual([fixed(60), fixed(50), fixed(50)])
})

test("declareWar declares at once with a claim, breaking a treaty in the way at the breaker's cost", () => {
  const r = withEast()
  let s = normal(newGame(r, 1, 'north'))
  s = withTreaty(s, treaty('alliance', 'north', 'south', s.day))
  s = withRelation(s, 'north', 'south', 80)
  const power = s.countries.north!.diplomaticPower
  const { state: after, outcome } = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'declareWar', on: 'south' }],
    source,
  )
  expect(outcome).toBeNull()
  expect(after.war.wars[0]).toMatchObject({ attacker: 'north', defender: 'south', claimed: true })
  expect(hasTreaty(after, r, 'alliance', 'north', 'south')).toBe(false)
  // Everyone else thinks less of the breaker; the war costs no power and no claimless-war stability.
  expect(relationOf(after, 'north', 'east')).toBe(relationOf(s, 'north', 'east') - fixed(5))
  expect(after.countries.north!.diplomaticPower).toBe(power)
  expect(after.countries.north!.modifiers.some((m) => m.source === 'warNoClaim')).toBe(false)
})

test('declareWar does nothing while already at war with the target, and says so', () => {
  const r = withEast()
  const s = withWar(normal(newGame(r, 1, 'north')), ['north'], ['south'])
  const { state: after, outcome } = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'declareWar', on: 'south' }],
    source,
  )
  expect(outcome).toBe('atWar')
  expect(after.war.wars).toEqual(s.war.wars)
  expect(after.war.claims).toEqual(s.war.claims)
})

test('declareWar does nothing under a truce with the target, and says so: none of the later effects', () => {
  const r = withEast()
  const s0 = normal(newGame(r, 1, 'north'))
  const s = withTruces(s0, r, ['north'], ['south'])
  const pay = { kind: 'gold', amount: fixed(50) } as const
  const { state: after, outcome } = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'declareWar', on: 'south' }, pay],
    source,
  )
  expect(outcome).toBe('truce')
  expect(after.war.wars).toEqual([])
  expect(after.war.claims).toEqual(s.war.claims)
  expect(truceBetween(after, 'north', 'south')).not.toBeNull()
  expect(after.countries.north!.stock.gold).toBe(s.countries.north!.stock.gold)
  // A truce with someone else is no bar.
  const other = withTruces(s0, r, ['north'], ['east'])
  const war = applyEffects(other, r, 'north', none, [{ kind: 'declareWar', on: 'south' }], source)
  expect(war.outcome).toBeNull()
  expect(war.state.war.wars).toHaveLength(1)
})

test('forcedPeace ends the current war with no provinces or terms; without a war it does nothing', () => {
  const s = withWar(asPlayer(), ['north'], ['south'])
  const { state: after, outcome } = apply(s, [{ kind: 'forcedPeace' }])
  expect(outcome).toBeNull()
  expect(after.war.wars).toEqual([])
  expect(after.war.terms).toEqual([])
  for (const [key, p] of Object.entries(after.provinces))
    expect(p.owner, key).toBe(s.provinces[key]!.owner)
  const quiet = apply(asPlayer(), [{ kind: 'forcedPeace' }])
  expect(quiet.outcome).toBe('noWar')
  expect(quiet.state.war).toEqual(asPlayer().war)
})

test("an order that can't be carried out applies none of the option's later effects: no pay for nothing", () => {
  const pay = { kind: 'gold', amount: fixed(50) } as const
  const peace = apply(asPlayer(), [{ kind: 'forcedPeace' }, pay])
  expect(peace.outcome).toBe('noWar')
  expect(peace.state.countries.north!.stock.gold).toBe(asPlayer().countries.north!.stock.gold)
  const r = withEast()
  const s = withWar(normal(newGame(r, 1, 'north')), ['north'], ['south'])
  const war = applyEffects(s, r, 'north', none, [{ kind: 'declareWar', on: 'south' }, pay], source)
  expect(war.outcome).toBe('atWar')
  expect(war.state.countries.north!.stock.gold).toBe(s.countries.north!.stock.gold)
})

test('embargo starts an embargo on the named country, at no power', () => {
  const s = asPlayer()
  const after = apply(s, [{ kind: 'embargo', on: 'south' }]).state
  expect(hasTreaty(after, rules, 'embargo', 'north', 'south')).toBe(true)
  expect(after.countries.north!.diplomaticPower).toBe(s.countries.north!.diplomaticPower)
  // One standing already: nothing more.
  expect(apply(after, [{ kind: 'embargo', on: 'south' }]).state.diplomacy.treaties).toHaveLength(
    after.diplomacy.treaties.length,
  )
})

test('gold amount takes or gives that much and counts in the upfront cost', () => {
  const take: Effect = { kind: 'gold', amount: fixed(-300) }
  const s = setStock(g(), 'north', 'gold', fixed(200))
  expect(upfrontCost(s, rules, 'north', none, [take]).gold).toBe(fixed(300))
  expect(paymentProblem(s, rules, 'north', none, [take])).toBe('ui.event.needGold')
  const rich = setStock(g(), 'north', 'gold', fixed(500))
  expect(paymentProblem(rich, rules, 'north', none, [take])).toBeNull()
  expect(apply(rich, [take]).state.countries.north!.stock.gold).toBe(fixed(200))
  expect(
    apply(rich, [{ kind: 'gold', amount: fixed(100) }]).state.countries.north!.stock.gold,
  ).toBe(fixed(600))
})

const raidersEffect: Effect = {
  kind: 'raiders',
  targets: ['north'],
  chance: percent(70),
  taxMonths: 3,
  relation: fixed(-20),
  success: { id: 'plundered', effects: [{ kind: 'gold', amount: fixed(5) }] },
  failure: { id: 'caught', effects: [] },
  claimBelow: fixed(30),
}

test('raiders succeed at 70% with no protection, a third less for each, never with all three', () => {
  // South sends them; north's only shore is e, on north_sea.
  const bare = setStock(normal(newGame(rules, 1, 'north')), 'north', 'gold', fixed(100_000))
  const rate = (s: GameState) => {
    let won = 0
    for (let seed = 1; seed <= 2000; seed++) {
      const { outcome } = apply({ ...s, dice: seedDice(seed) }, [raidersEffect], none, 'south')
      if (outcome === 'plundered') won++
    }
    return won / 2000
  }
  expect(Math.abs(rate(bare) - 0.7)).toBeLessThan(0.03)
  const walled = withBuildings(bare, 'e', ['fortress'])
  expect(Math.abs(rate(walled) - 0.7 * (2 / 3))).toBeLessThan(0.03)
  const guarded = addArmy(walled, rules, 'army-1', 'north', 'e', ['levy'])
  expect(Math.abs(rate(guarded) - 0.7 / 3)).toBeLessThan(0.03)
  const watched = addFleet(guarded, rules, 'fleet-1', 'north', 'north_sea', ['caravel'])
  expect(rate(watched)).toBe(0)
})

test("raiders' success takes 3 months of the shore's tax; failure costs 20 relation and, below 30, a claim", () => {
  const bare = setStock(normal(newGame(rules, 1, 'north')), 'north', 'gold', fixed(100_000))
  const outcomeOf = (s: GameState) => {
    for (let seed = 1; seed <= 100; seed++) {
      const result = apply({ ...s, dice: seedDice(seed) }, [raidersEffect], none, 'south')
      if (result.outcome === wanted) return result
    }
    throw new Error(`no seed gives ${wanted}`)
  }
  let wanted = 'plundered'
  const won = outcomeOf(bare)
  const gold = provinceOutput(bare, rules, 'e').tax * monthsToDays(rules, 1) * 3
  // The plunder, then the success's own effects (5 gold).
  expect(won.state.countries.south!.stock.gold).toBe(
    bare.countries.south!.stock.gold + gold + fixed(5),
  )
  expect(won.state.countries.north!.stock.gold).toBe(bare.countries.north!.stock.gold - gold)
  expect(won.targets.province).toBe('e')
  wanted = 'caught'
  const lost = outcomeOf(withRelation(bare, 'north', 'south', 50))
  expect(relationOf(lost.state, 'north', 'south')).toBe(fixed(30))
  expect(hasClaim(lost.state, rules, 'north', 'south')).toBe(false)
  const angry = outcomeOf(withRelation(bare, 'north', 'south', 40))
  expect(relationOf(angry.state, 'north', 'south')).toBe(fixed(20))
  expect(hasClaim(angry.state, rules, 'north', 'south')).toBe(true)
})

test('a lean remembers the event or decision that started it', () => {
  const rules = withFaction(testRules(), 'north', 'muberk', [BALANCE_METER])
  const s = newGame(rules, 1, 'north')
  const effect: Effect = {
    kind: 'meter',
    meter: 'balanceOfPower',
    amount: fixed(10),
    lean: { perMonth: fixed(0.5), months: 24 },
  }
  const after = applyEffects(s, rules, 'north', none, [effect], {
    from: 'event',
    id: 'quarrel',
  }).state
  expect(after.factions.north!.meters.balanceOfPower!.lean).toEqual({
    perMonth: fixed(0.5),
    until: s.day + monthsToDays(rules, 24),
    source: { from: 'event', id: 'quarrel' },
  })
})

test('a population effect keeps the slave share', () => {
  const s = withProvince(g(), 'b', { slaves: 30_000 })
  const { state } = apply(s, [{ kind: 'population', share: percent(-10) }], at('b'))
  expect(state.provinces.b).toMatchObject({ population: 90_000, slaves: 27_000 })
})

// Regional meters in events: north holds b in r1 and e in r2; a is in home, which grip does not cover.

const masters = regionalRules()
const mastersGame = () => newGame(masters, 1, 'north')
const gripIn = (s: GameState, region: string) => meterValue(s, masters, 'north', 'grip', region)
const holdsIn = (s: GameState, province: string | null, c: Condition) =>
  conditionHolds(s, masters, 'north', province, c)
const applyAs = (s: GameState, effects: Effect[], targets = none) =>
  applyEffects(s, masters, 'north', targets, effects, source).state

test("a meter condition and effect take the province event's region", () => {
  const s = withRegionValue(mastersGame(), 'north', 'grip', 'r1', fixed(40))
  const below50: Condition = { kind: 'meter', meter: 'grip', below: fixed(50) }
  expect(holdsIn(s, 'b', below50)).toBe(true)
  expect(holdsIn(s, 'e', below50)).toBe(false)
  const after = applyAs(s, [{ kind: 'meter', meter: 'grip', amount: fixed(-5) }], at('e'))
  expect(gripIn(after, 'r2')).toBe(fixed(50))
  expect(gripIn(after, 'r1')).toBe(fixed(40))
})

test("a country event's regional effect names its region", () => {
  const s = mastersGame()
  const after = applyAs(s, [{ kind: 'meter', meter: 'grip', amount: fixed(5), region: 'r1' }])
  expect(gripIn(after, 'r1')).toBe(fixed(65))
  expect(gripIn(after, 'r2')).toBe(fixed(55))
  // A condition naming a region reads it; without one, a country event reads the lowest.
  expect(holdsIn(s, null, { kind: 'meter', meter: 'grip', atLeast: fixed(60), region: 'r1' })).toBe(
    true,
  )
  expect(holdsIn(s, null, { kind: 'meter', meter: 'grip', atLeast: fixed(60) })).toBe(false)
})

test('a region not held: the condition fails and the effect does nothing', () => {
  // d (east) taken mid-month: grip has no value there until the 1st.
  const s = cedeProvince(mastersGame(), masters, 'd', 'north')
  expect(holdsIn(s, 'd', { kind: 'meter', meter: 'grip', atLeast: 0 })).toBe(false)
  expect(holdsIn(s, null, { kind: 'meter', meter: 'grip', atLeast: 0, region: 'east' })).toBe(false)
  const after = applyAs(s, [{ kind: 'meter', meter: 'grip', amount: fixed(5) }], at('d'))
  expect(after.factions).toEqual(s.factions)
  // Home is not covered at all.
  expect(holdsIn(s, 'a', { kind: 'meter', meter: 'grip', atLeast: 0 })).toBe(false)
})

test('slaveShare reads the province or the country', () => {
  const s = withProvince(mastersGame(), 'b', { population: 100_000, slaves: 30_000 })
  const atLeast30: Condition = { kind: 'slaveShare', atLeast: percent(30) }
  expect(holdsIn(s, 'b', atLeast30)).toBe(true)
  expect(holdsIn(s, 'b', { kind: 'slaveShare', below: percent(30) })).toBe(false)
  expect(holdsIn(s, 'e', atLeast30)).toBe(false)
  // The country's share counts every province: b's 30,000 among all of north's people.
  expect(holdsIn(s, null, atLeast30)).toBe(false)
  expect(holdsIn(s, null, { kind: 'slaveShare', atLeast: percent(1) })).toBe(true)
})

test('inRegion', () => {
  const s = mastersGame()
  const inR1: Condition = { kind: 'inRegion', in: ['r1', 'east'] }
  expect(holdsIn(s, 'b', inR1)).toBe(true)
  expect(holdsIn(s, 'e', inR1)).toBe(false)
  expect(holdsIn(s, null, inR1)).toBe(false)
})

test('slaves frees or adds a share', () => {
  const s = withProvince(mastersGame(), 'b', { population: 100_000, slaves: 30_000 })
  const freed = applyAs(s, [{ kind: 'slaves', share: percent(-10) }], at('b')).provinces.b!
  expect(freed).toMatchObject({ population: 100_000, slaves: 27_000 })
  const more = applyAs(s, [{ kind: 'slaves', share: percent(10) }], at('b')).provinces.b!
  expect(more).toMatchObject({ population: 103_000, slaves: 33_000 })
  // A country event: each of its provinces.
  const both = withProvince(s, 'e', { population: 50_000, slaves: 10_000 })
  const all = applyAs(both, [{ kind: 'slaves', share: percent(-10) }])
  expect(all.provinces.b!.slaves).toBe(27_000)
  expect(all.provinces.e!.slaves).toBe(9_000)
  expect(all.provinces.c).toEqual(both.provinces.c)
})

test('a claim on a faction claims each bordering country of it', () => {
  // South and east are southerners; north borders south once it holds d, and never east (no land).
  const r = withFaction(
    withFaction(withEast(), 'south', 'southerners', []),
    'east',
    'southerners',
    [],
  )
  const s = cedeProvince(normal(newGame(r, 1, 'north')), r, 'd', 'north')
  const claims = applyEffects(s, r, 'north', none, [{ kind: 'claim', on: 'southerners' }], source)
    .state.war.claims
  expect(claims.map((c) => c.on)).toEqual(['south'])
  // Without d, north borders no southerner.
  const apart = normal(newGame(r, 1, 'north'))
  expect(
    applyEffects(apart, r, 'north', none, [{ kind: 'claim', on: 'southerners' }], source).state.war
      .claims,
  ).toEqual([])
})

// Phase 12c: the federation's Council.
/** North (Seirone), south, east and two landless members, west and far: five in all. */
const fiveRules = (): GameRules => {
  const r = JSON.parse(JSON.stringify(federationRules())) as {
    -readonly [K in keyof GameRules]: GameRules[K]
  } & { countries: string[] }
  for (const id of ['west', 'far']) {
    r.countries.push(id)
    ;(r.military.countryRoster as Record<string, string>)[id] = 'test'
    ;(r.factions.of as Record<string, string>)[id] = 'federation'
  }
  ;(r.start.relations as unknown as { federation: string[] }).federation = [
    'north',
    'south',
    'east',
    'west',
    'far',
  ]
  return r
}

test('a treaty among the federation binds every pair', () => {
  const r = fiveRules()
  const among: Effect = { kind: 'treaty', treaty: 'alliance', among: 'federation' }
  const alliances = (s: GameState) => s.diplomacy.treaties.filter((t) => t.kind === 'alliance')
  const once = applyEffects(newGame(r, 1, 'north'), r, 'north', none, [among], source).state
  expect(alliances(once)).toHaveLength(10)
  expect(hasTreaty(once, r, 'alliance', 'west', 'far')).toBe(true)
  const twice = applyEffects(once, r, 'north', none, [among], source).state
  expect(alliances(twice)).toHaveLength(10)
})

test('a relation among the federation moves every pair', () => {
  const r = fiveRules()
  const s = newGame(r, 1, 'north')
  const among: Effect = { kind: 'relation', among: 'federation', amount: fixed(10) }
  const after = applyEffects(s, r, 'north', none, [among], source).state
  expect(relationOf(after, 'west', 'far')).toBe(relationOf(s, 'west', 'far') + fixed(10))
  expect(relationOf(after, 'north', 'east')).toBe(fixed(50))
})

test('goods are taken up front, refused when short, and go to the Events ledger line', () => {
  const take: Effect[] = [{ kind: 'goods', amount: -fixed(20) }]
  const s = setStock(g(), 'north', 'goods', fixed(25))
  expect(upfrontCost(s, rules, 'north', none, take).goods).toBe(fixed(20))
  expect(paymentProblem(s, rules, 'north', none, take)).toBeNull()
  expect(
    paymentProblem(setStock(g(), 'north', 'goods', fixed(19)), rules, 'north', none, take),
  ).toBe('ui.event.needGoods')
  const { state } = apply(s, take)
  expect(state.countries.north!.stock.goods).toBe(fixed(5))
  expect(state.countries.north!.month.goods.events).toBe(-fixed(20))
  expect(
    ledgerChange(state.countries.north!.month, 'goods') -
      ledgerChange(s.countries.north!.month, 'goods'),
  ).toBe(-fixed(20))
  // A gift adds.
  const gift = apply(s, [{ kind: 'goods', amount: fixed(10) }]).state
  expect(gift.countries.north!.stock.goods).toBe(fixed(35))
})

// Phase 12c: Reclaim Aravell's tools. ownsRegions' every: false asks for a whole one of the regions. The test map: a, b, e in region west (north's); c, d in east (c south's).
test('ownsRegions every and any', () => {
  const s = g()
  const holds = (c: Condition, country = 'north') => conditionHolds(s, rules, country, null, c)
  expect(holds({ kind: 'ownsRegions', regions: ['west'], every: true })).toBe(true)
  expect(holds({ kind: 'ownsRegions', regions: ['west', 'east'], every: true })).toBe(false)
  expect(holds({ kind: 'ownsRegions', regions: ['west', 'east'], every: false })).toBe(true)
  // Any: a whole one of them. South holds c but not d, so not the whole east.
  expect(holds({ kind: 'ownsRegions', regions: ['east'], every: false }, 'south')).toBe(false)
  const both = withProvince(s, 'd', { owner: 'south' })
  expect(
    conditionHolds(both, rules, 'south', null, {
      kind: 'ownsRegions',
      regions: ['west', 'east'],
      every: false,
    }),
  ).toBe(true)
})

test('holdsIn', () => {
  const s = g()
  const holds = (c: Condition) => conditionHolds(s, rules, 'north', null, c)
  expect(holds({ kind: 'holdsIn', country: 'south', region: 'east' })).toBe(true)
  expect(holds({ kind: 'holdsIn', country: 'south', region: 'west' })).toBe(false)
})

test("regionModifier lands on the other country's provinces there", () => {
  const s = g()
  const { state } = apply(s, [
    {
      kind: 'regionModifier',
      country: 'south',
      region: 'east',
      modifier: 'localStability',
      amount: -fixed(15),
      months: 60,
    },
  ])
  expect(state.countries.south!.modifiers).toEqual([
    {
      from: 'event',
      source: 'test_country',
      kind: 'localStability',
      amount: -fixed(15),
      province: 'c',
      until: s.day + monthsToDays(rules, 60),
    },
  ])
  expect(state.countries.north!.modifiers).toEqual(s.countries.north!.modifiers)
})

test("cores makes the region's provinces cores at once", () => {
  const s = withProvince(
    withProvince(g(), 'b', { conquest: { from: 'south', integrateOn: 99999, integration: null } }),
    'c',
    {
      conquest: { from: 'north', integrateOn: 99999, integration: null },
    },
  )
  const { state } = apply(s, [{ kind: 'cores', region: 'west' }])
  expect(state.provinces.b!.conquest).toBeNull()
  // Not another region, nor another country's.
  expect(state.provinces.c!.conquest).toEqual({
    from: 'north',
    integrateOn: 99999,
    integration: null,
  })
  const south = apply(s, [{ kind: 'cores', region: 'west' }], none, 'south').state
  expect(south.provinces.b!.conquest).toEqual({
    from: 'south',
    integrateOn: 99999,
    integration: null,
  })
})

test('coreTime sets how fast the country cores its conquests in a region', () => {
  const { state } = apply(g(), [{ kind: 'coreTime', region: 'east', years: 5 }])
  expect(state.countries.north!.coreTimes).toEqual({ east: 5 })
})

test('notice reaches the player', () => {
  const s = newGame(rules, 1, 'north')
  const { state } = apply(s, [{ kind: 'notice', id: 'reclaimedAravell' }])
  expect(state.countries.north!.pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'message',
    country: 'north',
    id: 'reclaimedAravell',
  })
})

test("meterDrift scales the meter's drift from now on", () => {
  const r = federationRules()
  const s = newGame(r, 1, 'north')
  const after = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'meterDrift', meter: 'federationDominance', percent: percent(50) }],
    source,
  ).state
  expect(after.factions.north!.meters.federationDominance!.driftPercent).toBe(percent(50))
})

test('leaveFederation removes the country and its dominance meter', () => {
  const r = federationRules()
  const s = newGame(r, 1, 'north')
  const after = applyEffects(s, r, 'north', none, [{ kind: 'leaveFederation' }], source).state
  expect(after.diplomacy.federation).toEqual(['south', 'east'])
  expect(after.factions.north!.meters.federationDominance).toBeUndefined()
  expect(isFederation(after, 'south', 'east')).toBe(true)
  expect(isFederation(after, 'north', 'south')).toBe(false)
})

test('a claim on every country of a faction, bordering or not', () => {
  // South and east are southerners; north borders neither at the start.
  const r = withFaction(
    withFaction(withEast(), 'south', 'southerners', []),
    'east',
    'southerners',
    [],
  )
  const s = normal(newGame(r, 1, 'north'))
  const claims = applyEffects(
    s,
    r,
    'north',
    none,
    [{ kind: 'claim', on: 'southerners', every: true }],
    source,
  ).state.war.claims
  expect(claims.map((c) => c.on)).toEqual(['south', 'east'])
})

test('style sets the name and titles', () => {
  const { state } = apply(g(), [{ kind: 'style', name: 'kush_empire', titles: 'kushEmpire' }])
  expect(state.countries.north!.style).toEqual({ name: 'kush_empire', titles: 'kushEmpire' })
  expect(g().countries.north!.style).toBeNull()
})

test('the colony condition holds for a colony province, and infrastructureBelowMax below the max level', () => {
  const r = withColonies()
  const s = newGame(r, 1, 'north')
  const holds = (state: GameState, province: string, condition: Condition) =>
    conditionHolds(state, r, 'north', province, condition)
  expect(holds(s, 'd', { kind: 'colony' })).toBe(true)
  expect(holds(s, 'a', { kind: 'colony' })).toBe(false)
  const below: Condition = { kind: 'infrastructureBelowMax' }
  const max = r.infrastructure.maxLevel
  expect(holds(withProvince(s, 'a', { infrastructure: max - 1 }), 'a', below)).toBe(true)
  expect(holds(withProvince(s, 'a', { infrastructure: max }), 'a', below)).toBe(false)
  expect(conditionHolds(s, r, 'north', null, below)).toBe(false)
})

test('the colony condition, with no province (a decision or a country event), holds while the country has a colony', () => {
  const r = withColonies()
  const s = newGame(r, 1, 'north')
  const colony: Condition = { kind: 'colony' }
  expect(conditionHolds(s, r, 'north', null, colony)).toBe(true)
  expect(conditionHolds(withProvince(s, 'd', { owner: 'south' }), r, 'north', null, colony)).toBe(
    false,
  )
  expect(conditionHolds(s, r, 'south', null, colony)).toBe(false)
})

test('equipment is taken up front: not enough refuses the option', () => {
  const take: Effect[] = [{ kind: 'equipment', amount: -fixed(10) }]
  const s = setStock(g(), 'north', 'equipment', fixed(12))
  expect(upfrontCost(s, rules, 'north', none, take).equipment).toBe(fixed(10))
  expect(paymentProblem(s, rules, 'north', none, take)).toBeNull()
  expect(
    paymentProblem(setStock(g(), 'north', 'equipment', fixed(5)), rules, 'north', none, take),
  ).toBe('ui.event.needEquipment')
  const { state } = apply(s, take)
  expect(state.countries.north!.stock.equipment).toBe(fixed(2))
  expect(state.countries.north!.month.equipment.events).toBe(-fixed(10))
  expect(
    ledgerChange(state.countries.north!.month, 'equipment') -
      ledgerChange(s.countries.north!.month, 'equipment'),
  ).toBe(-fixed(10))
})

/**
 * The sea lane (south's food route to north runs by sea) and east, holding d, sending the Estrangement:
 * north–east 20, south–east 70.
 */
const lane = withSeaLane((r) => {
  r.countries.push('east')
  r.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
  r.military.countryRoster.east = 'test'
  r.start.dynasties.east = {
    house: null,
    ruler: { given: 'gus', sex: 'male', age: 45, regnal: 1, trait: 'pious' },
    spouse: { given: 'fay', age: 40 },
    children: [],
  }
  r.start.owners.d = 'east'
  r.start.relations.value[pairKey('north', 'east')] = fixed(20)
  r.start.relations.value[pairKey('south', 'east')] = fixed(70)
})

/** South trading food to north by sea, with the gold and food to; `player` playing. */
function laned(player: string | null = null): GameState {
  let s = newGame(lane, 1, player)
  s = setStock(setStock(s, 'south', 'gold', fixed(1000)), 'south', 'food', fixed(100_000))
  const done = applyCommandFor(s, 'south', {
    type: 'openRoute',
    partner: 'north',
    good: 'food',
    direction: 'sell',
  })
  return done
}

function applyCommandFor(
  s: GameState,
  country: string,
  command: Parameters<typeof applyCommand>[3],
) {
  const result = applyCommand(s, lane, country, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const estrangement: Effect = {
  kind: 'estrangement',
  targets: ['north', 'south'],
  chance: percent(60),
  convoyChance: percent(10),
  relation: fixed(-25),
  exposed: fixed(-20),
  claimBelow: fixed(30),
  success: { id: 'estranged', effects: [{ kind: 'gold', amount: fixed(5) }] },
  failure: { id: 'exposed', effects: [] },
}

/** Dice whose third roll (after the victim's and the disguise's) falls in [lo, hi). */
function diceRolling(lo: number, hi: number) {
  for (let seed = 1; ; seed++) {
    let dice = seedDice(seed)
    let roll = 0
    for (let i = 0; i < 3; i++) [roll, dice] = nextFloat(dice)
    if (roll >= lo && roll < hi) return seedDice(seed)
  }
}

const strike = (s: GameState, effect: Effect = estrangement) =>
  applyEffects(s, lane, 'east', none, [effect], source)

test('a successful Estrangement sours the two neighbours', () => {
  const s = { ...laned(), dice: diceRolling(0, 0.6) }
  const { state, outcome } = strike(s)
  expect(outcome).toBe('estranged')
  // South, the only target with a moving sea route, is struck; north, the other, is blamed.
  expect(relationOf(state, 'north', 'south')).toBe(relationOf(s, 'north', 'south') - fixed(25))
  expect(state.countries.east!.stock.gold).toBe(s.countries.east!.stock.gold + fixed(5))
  expect(relationOf(state, 'east', 'south')).toBe(relationOf(s, 'east', 'south'))
})

test('a convoy makes Estrangement fail', () => {
  const s = { ...laned(), dice: diceRolling(0.45, 0.55) }
  expect(strike(s).outcome).toBe('estranged')
  const route = s.trade.routes.find((r) => r.owner === 'south')!.id
  const convoy = {
    id: 'operation-1',
    country: 'south',
    kind: 'convoy' as const,
    zones: [],
    route,
    fleets: [],
    victims: [],
  }
  const guarded = { ...s, navy: { ...s.navy, operations: { 'operation-1': convoy } } }
  const { state, outcome } = strike(guarded)
  expect(outcome).toBe('exposed')
  // East with both -20: north (20) falls to 0 and gains a claim on east; south (70) to 50, no claim.
  expect(relationOf(state, 'east', 'north')).toBe(fixed(0))
  expect(relationOf(state, 'east', 'south')).toBe(fixed(50))
  expect(hasClaim(state, lane, 'north', 'east')).toBe(true)
  expect(hasClaim(state, lane, 'south', 'east')).toBe(false)
  expect(relationOf(state, 'north', 'south')).toBe(relationOf(s, 'north', 'south'))
})

test('an Estrangement with nothing to strike changes nothing', () => {
  // No target has a moving sea route.
  const quiet = { ...laned(), trade: { ...laned().trade, routes: [] } }
  expect(strike(quiet).state).toEqual(quiet)
  // Only one target holds land: there is no one to disguise the pirates as.
  const alone = laned()
  expect(strike(alone, { ...estrangement, targets: ['south'] }).state).toEqual(alone)
})

test('the player struck by an Estrangement, or framed by one, hears of it', () => {
  const won = (player: string) => strike({ ...laned(player), dice: diceRolling(0, 0.6) }).state
  expect(won('south').countries.south!.pending).toContainEqual(
    expect.objectContaining({ kind: 'notice', notice: 'estranged', by: 'north' }),
  )
  expect(won('north').countries.north!.pending).toContainEqual(
    expect.objectContaining({ kind: 'notice', notice: 'framed', victim: 'south' }),
  )
  const lost = (player: string) =>
    strike({ ...laned(player), dice: diceRolling(0.7, 1) }).state.countries[player]!.pending
  for (const player of ['north', 'south']) {
    expect(lost(player)).toContainEqual(
      expect.objectContaining({
        kind: 'notice',
        notice: 'estrangementExposed',
        by: 'east',
        as: 'north',
      }),
    )
  }
})

test('the player struck by the Raiders hears of it', () => {
  // South sends them against north's shore e; north plays.
  const bare = setStock(normal(newGame(rules, 1, 'north')), 'north', 'gold', fixed(100_000))
  const notices = new Set<string>()
  for (let seed = 1; seed <= 40; seed++) {
    const { state, outcome } = apply(
      { ...bare, dice: seedDice(seed) },
      [raidersEffect],
      none,
      'south',
    )
    const notice = state.countries.north!.pending.find((p) => p.kind === 'notice')
    expect(notice).toMatchObject({
      notice: 'raided',
      by: 'south',
      province: 'e',
      took: outcome === 'plundered',
    })
    notices.add(String(outcome))
  }
  expect(notices).toEqual(new Set(['plundered', 'caught']))
  // Sending them as the player tells the player nothing new.
  const sent = apply({ ...bare, player: 'south' }, [raidersEffect], none, 'south').state
  expect(
    sent.countries.south!.pending.some((p) => p.kind === 'notice' && p.notice === 'raided'),
  ).toBe(false)
})

// The campaign record: events marked as plague or piracy.

const marked = withRules((r) => {
  const base = {
    scope: 'province' as const,
    who: null,
    conditions: [],
    weight: 1,
    cooldownMonths: 0,
    options: [],
    defaultOption: 'x',
  }
  r.events.events.push(
    { ...base, id: 'sick', records: 'plague' },
    { ...base, id: 'raid', records: 'piracy' },
  )
})
const applyFrom = (s: GameState, id: string, effects: Effect[], targets = none) =>
  applyEffects(s, marked, 'north', targets, effects, { from: 'event', id })

test("a plague event's population losses count as plague deaths; another event's don't", () => {
  const s = normal(newGame(marked, 1, 'north'))
  const before = s.provinces.a!.population
  const loss: Effect = { kind: 'population', share: -percent(5) }
  const after = applyFrom(s, 'sick', [loss], at('a')).state
  expect(after.records.north!.plague).toBe(before - after.provinces.a!.population)
  expect(after.records.north!.plague).toBeGreaterThan(0)
  expect(applyFrom(s, 'test_country', [loss], at('a')).state.records.north!.plague).toBe(0)
})

test("a piracy event's losses are taken by pirates; repelling it stops piracy", () => {
  const bare = setStock(normal(newGame(marked, 1, 'north')), 'north', 'food', fixed(100_000))
  const raided = applyFrom(bare, 'raid', [{ ...repel, perProtection: 0 } as Effect], at('e')).state
  expect(raided.records.north!.takenByPirates).toBe(
    bare.provinces.e!.population - raided.provinces.e!.population,
  )
  expect(raided.records.north!.piracyStopped).toBe(0)
  const walled = withBuildings(bare, 'e', ['fortress'])
  const sure = { ...repel, perProtection: fixed(1) } as Effect
  const repelled = applyFrom(walled, 'raid', [sure], at('e'))
  expect(repelled.outcome).toBe('repulsed')
  expect(repelled.state.records.north!.piracyStopped).toBe(1)
  expect(repelled.state.records.north!.takenByPirates).toBe(0)
})

test("gold raiders take counts as plundered in the victim's record", () => {
  const bare = setStock(normal(newGame(rules, 1, 'north')), 'north', 'gold', fixed(100_000))
  for (let seed = 1; seed <= 100; seed++) {
    const result = apply({ ...bare, dice: seedDice(seed) }, [raidersEffect], none, 'south')
    if (result.outcome !== 'plundered') continue
    const taken = bare.countries.north!.stock.gold - result.state.countries.north!.stock.gold
    expect(taken).toBeGreaterThan(0)
    expect(result.state.records.north!.plunderedByRaiders).toBe(taken)
    return
  }
  throw new Error('no seed plunders')
})

test("an infirmary halves a plague's deaths", () => {
  const r = withInfirmary(marked)
  const s = normal(newGame(r, 1, 'north'))
  const loss: Effect = { kind: 'population', share: -percent(5) }
  const lost = (state: GameState) =>
    state.provinces.b!.population -
    applyEffects(state, r, 'north', at('b'), [loss], { from: 'event', id: 'sick' }).state.provinces
      .b!.population
  expect(s.provinces.b!.population).toBe(100_000)
  expect(lost(s)).toBe(5000)
  expect(lost(withStaffed(s, 'b', ['infirmary'], [{ elites: 1000 }]))).toBe(2500)
})

test('a half-staffed infirmary cuts a quarter', () => {
  const r = withInfirmary(marked)
  const s = withStaffed(normal(newGame(r, 1, 'north')), 'b', ['infirmary'], [{ elites: 500 }])
  const after = applyEffects(s, r, 'north', at('b'), [{ kind: 'population', share: -percent(5) }], {
    from: 'event',
    id: 'sick',
  }).state
  expect(100_000 - after.provinces.b!.population).toBe(3750)
})

test("an infirmary doesn't change a loss that isn't plague", () => {
  const r = withInfirmary(marked)
  const s = withStaffed(normal(newGame(r, 1, 'north')), 'b', ['infirmary'], [{ elites: 1000 }])
  const after = applyEffects(s, r, 'north', at('b'), [{ kind: 'population', share: -percent(5) }], {
    from: 'event',
    id: 'test_country',
  }).state
  expect(100_000 - after.provinces.b!.population).toBe(5000)
})

// Phase 18g: claims the player gains, or that are gained on the player, by card.

test('a claim effect makes one gained card per new claim, none for one already held', () => {
  const s = normal(newGame(rules, 1, 'north'))
  const once = apply(s, [{ kind: 'claim', on: 'south' }]).state
  expect(once.countries.north!.headlines).toEqual([
    { day: s.day, kind: 'claimGained', country: 'south' },
  ])
  const twice = apply(once, [{ kind: 'claim', on: 'south' }]).state
  expect(twice.countries.north!.headlines).toHaveLength(1)
})

test("an AI's faction claim covering the player makes one claim-on-us card", () => {
  // North and east are northerners; south claims every one of them.
  const r = withFaction(
    withFaction(withEast(), 'north', 'northerners', []),
    'east',
    'northerners',
    [],
  )
  const s = normal(newGame(r, 1, 'north'))
  const after = applyEffects(
    s,
    r,
    'south',
    none,
    [{ kind: 'claim', on: 'northerners', every: true }],
    source,
  ).state
  expect(after.war.claims.map((c) => c.on)).toEqual(['north', 'east'])
  expect(after.countries.north!.headlines).toEqual([
    { day: s.day, kind: 'claimOnUs', country: 'south' },
  ])
})
