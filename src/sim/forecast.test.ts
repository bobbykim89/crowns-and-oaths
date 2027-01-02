import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed, mul, percent, type Fixed } from './fixed'
import { monthNeed, monthSurplus, routeForecast, type RouteOffer } from './forecast'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { stockLevels } from './market'
import { soldierFood } from './military'
import {
  addArmy,
  setStock,
  testRules,
  treaty,
  withBuildings,
  withHarbour,
  withLuxuriesToday,
  withMarket,
  withRules,
  withTreaty,
  withWar,
} from './test-rules'
import { tradeDay } from './trade-day'
import type { TradeGood } from './trade-rules'

/** The base game's 30 gold a merchant, and a guild that only gives merchants: no bonus to growth or tariffs. */
const plain = (edit: (r: Parameters<Parameters<typeof withRules>[0]>[0]) => void = () => {}) =>
  withRules((r) => {
    r.trade.merchantGoldPerMonth = fixed(30)
    r.buildings = r.buildings.map((b) =>
      b.id === 'merchant_guild'
        ? { ...b, effects: { ...b.effects, tariffBonus: 0, growthBonus: 0 } }
        : b,
    )
    edit(r)
  })
const rules = plain()

const market = (s: GameState, id: string, flows = {}, factors = {}, r: GameRules = rules) =>
  withMarket(s, r, id, flows, factors)
/** North, with a merchant guild, and south: rich, with no armies. */
const world = (r: GameRules = rules, player = 'north'): GameState => {
  let s = withBuildings(newGame(r, 1, player), 'a', ['royal_palace', 'merchant_guild'])
  s = { ...s, military: { ...s.military, armies: {} } }
  for (const id of ['north', 'south'])
    s = market(setStock(s, id, 'gold', fixed(100_000)), id, {}, {}, r)
  return s
}
const sell = (good: TradeGood, partner = 'south'): RouteOffer => ({
  partner,
  good,
  direction: 'sell',
})
const buy = (good: TradeGood, partner = 'south'): RouteOffer => ({
  partner,
  good,
  direction: 'buy',
})
/** South short of minerals, wanting far more than a merchant carries; north with plenty. */
const wanting = (factor = 1.8, r: GameRules = rules) => {
  const s = market(world(r), 'south', { minerals: [0, 100] }, { minerals: factor }, r)
  return setStock(setStock(s, 'north', 'minerals', 1e12), 'south', 'minerals', 0)
}

test('a route to a partner in need: the first month, and once grown', () => {
  const f = routeForecast(wanting(), rules, 'north', sell('minerals'))!
  expect(f.price).toBe(fixed(0.18))
  expect(f.factor).toBe(fixed(1.8))
  // 6 gold of minerals at their value, then 30, at 1.8 times it; the tariff a tenth.
  expect(f.first).toEqual({ units: fixed(60), gold: fixed(10.8), tariff: fixed(1.08) })
  expect(f.grown).toEqual({ units: fixed(300), gold: fixed(54), tariff: fixed(5.4) })
})

test("the first month's figures match what the opened route then moves", () => {
  const s = wanting()
  const f = routeForecast(s, rules, 'north', sell('minerals'))!
  const command = { type: 'openRoute', ...sell('minerals') } as Command
  const opened = applyCommand(s, rules, 'north', command)
  if (!opened.ok) throw new Error(opened.refusal.reason)
  let g = opened.state
  for (let i = 0; i < 31; i++) g = tradeDay(g, rules)
  const { moved, gold, tariff } = g.trade.routes[0]!.month
  for (const [real, said] of [
    [moved, f.first.units],
    [gold, f.first.gold],
    [tariff, f.first.tariff],
  ] as const)
    expect(Math.abs(real - said) / said).toBeLessThan(0.01)
})

test('a gap is filled once: a partner that makes what it uses buys a twelfth of it a month', () => {
  // South uses 1 a day and makes it: 90 wanted, none in stock.
  const s = setStock(market(wanting(), 'south', { minerals: [1, 1] }), 'south', 'minerals', 0)
  const f = routeForecast(s, rules, 'north', sell('minerals'))!
  expect(f.first.units).toBe(fixed(60))
  expect(f.grown.units).toBe(fixed(7.5))
  expect(monthNeed(s, rules, 'south', 'minerals')).toBe(fixed(7.5))
  // Using 3 a day and making 1, it goes on wanting 60 a month besides.
  const more = market(s, 'south', { minerals: [1, 3] })
  expect(monthNeed(more, rules, 'south', 'minerals')).toBe(fixed(60 + 270 / 12))
  // A seller's spare is spread the same way: 1,200 above what it keeps, and 30 a month beyond its use.
  const seller = setStock(
    market(s, 'north', { minerals: [2, 1] }),
    'north',
    'minerals',
    fixed(1380),
  )
  expect(monthSurplus(seller, rules, 'north', 'minerals')).toBe(fixed(130))
})

test('what other routes already bring a partner is wanted no more', () => {
  const s = market(wanting(), 'south', { minerals: [0, 10] })
  const other = applyCommand(s, rules, 'north', {
    type: 'openRoute',
    ...sell('minerals'),
  } as Command)
  if (!other.ok) throw new Error(other.refusal.reason)
  const month = { moved: fixed(200), gold: 0, tariff: 0 }
  const by = (owner: string) => ({
    ...s,
    trade: {
      ...s.trade,
      routes: other.state.trade.routes.map((r) => ({ ...r, owner, lastMonth: month })),
    },
  })
  const grown = (g: GameState) => routeForecast(g, rules, 'north', sell('minerals'))!.grown.units
  // 300 a month and a twelfth of 900.
  expect(grown(s)).toBe(fixed(300))
  expect(grown(by('east'))).toBe(fixed(100 + 75))
  // Its own route for the same offer is the one being weighed.
  expect(grown(by('north'))).toBe(fixed(300))
})

test('a middleman route counts toward what its ends already trade', () => {
  const s = market(wanting(), 'south', { minerals: [2, 10] })
  const rich = market(s, 'north', { minerals: [20, 0] })
  const g: GameState = {
    ...rich,
    trade: {
      ...rich.trade,
      routes: [
        {
          id: 'route-1',
          owner: 'east',
          merchants: 2,
          relationship: fixed(20),
          stopped: false,
          since: 0,
          month: { moved: 0, gold: 0, tariff: 0 },
          lastMonth: { moved: fixed(100), gold: 0, tariff: 0 },
          limit: null,
          kind: 'middleman',
          seller: 'north',
          buyer: 'south',
          good: 'minerals',
        },
      ],
    },
  }
  expect(monthNeed(rich, rules, 'south', 'minerals', null, 0)).toBe(fixed(240))
  expect(monthNeed(g, rules, 'south', 'minerals', null, 0)).toBe(fixed(140))
  expect(monthSurplus(rich, rules, 'north', 'minerals', null, fixed(12))).toBe(fixed(601))
  expect(monthSurplus(g, rules, 'north', 'minerals', null, fixed(12))).toBe(fixed(501))
})

test('a partner that wants none, or a seller with none to spare, forecasts 0', () => {
  const none = { units: 0, gold: 0, tariff: 0 }
  const full = setStock(wanting(), 'south', 'minerals', fixed(90_000))
  for (const [s, offer] of [
    [full, sell('minerals')],
    [setStock(wanting(), 'north', 'minerals', 0), sell('minerals')],
    [wanting(), buy('minerals')],
  ] as const) {
    const f = routeForecast(s, rules, 'north', offer)!
    expect([f.first, f.grown]).toEqual([none, none])
    expect(f.paybackMonths).toBeNull()
  }
})

test('buying costs gold, has no payback, and is worth its units at our own price', () => {
  let s = market(world(), 'south', {}, { minerals: 0.5 })
  s = market(setStock(s, 'south', 'minerals', 1e12), 'north', { minerals: [0, 1] }, { minerals: 2 })
  const f = routeForecast(s, rules, 'north', buy('minerals'))!
  expect(f.first).toEqual({ units: fixed(60), gold: -fixed(3), tariff: fixed(0.3) })
  expect(f.grown).toEqual({ units: fixed(300), gold: -fixed(15), tariff: fixed(1.5) })
  expect(f.ownWorth).toBe(fixed(60))
  expect(f.paybackMonths).toBeNull()
})

test('the buyer pays only from the gold it may spend', () => {
  const poor = setStock(wanting(1), 'south', 'gold', 0)
  expect(routeForecast(poor, rules, 'north', sell('minerals'))!.first.units).toBe(0)
  // An AI's imports are held to what it saved for trade.
  let s = market(world(rules, 'south'), 'north', { minerals: [0, 1000] })
  s = setStock(setStock(s, 'south', 'minerals', 1e12), 'north', 'minerals', 0)
  const none = { army: 0, navy: 0, building: 0, trade: 0 }
  const savings = { shares: none, saved: { ...none, trade: fixed(5) }, counted: none }
  s = { ...s, countries: { ...s.countries, north: { ...s.countries.north!, savings } } }
  const ai = routeForecast(s, rules, 'north', buy('minerals'))!
  const mine = routeForecast({ ...s, player: 'north' }, rules, 'north', buy('minerals'))!
  expect(-ai.grown.gold).toBeLessThan(-mine.grown.gold)
  expect(-ai.grown.gold).toBeGreaterThan(0)
})

test('payback counts the relationship growing', () => {
  // 6 gold the first month and 0.3 more each month: 54 after 9 months would be flat; it is 64.8.
  const r = plain((x) => {
    x.trade.tariff = 0
    x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(57) }
  })
  const f = routeForecast(wanting(1, r), r, 'north', sell('minerals'))!
  expect(f.opening).toBe(fixed(57))
  expect(f.paybackMonths).toBe(9)
  const never = plain((x) => {
    x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(1_000_000) }
  })
  expect(
    routeForecast(wanting(1, never), never, 'north', sell('minerals'))!.paybackMonths,
  ).toBeNull()
})

test('payback counts a stock once: what a seller has in store, and the gap a partner fills', () => {
  const opening = (gold: number) =>
    plain((x) => {
      x.trade.tariff = 0
      x.trade.open = { ...x.trade.open, monthsOfTax: 0, minGold: fixed(gold) }
    })
  // North mines nothing, so its 50 minerals bring 5 gold and no more, all in the first month.
  const store = (r: GameRules) =>
    routeForecast(
      setStock(wanting(1, r), 'north', 'minerals', fixed(50)),
      r,
      'north',
      sell('minerals'),
    )!
  expect(store(opening(5)).first.gold).toBe(fixed(5))
  expect(store(opening(5)).paybackMonths).toBe(1)
  expect(store(opening(6)).paybackMonths).toBeNull()
  // South has no army: it wants 500 equipment, 100 gold's worth, and wears none out.
  const gap = (r: GameRules) => {
    const s = setStock(setStock(world(r), 'north', 'equipment', 1e12), 'south', 'equipment', 0)
    return routeForecast(s, r, 'north', sell('equipment'))!.paybackMonths
  }
  expect(gap(opening(100))).toBeGreaterThan(1)
  expect(gap(opening(101))).toBeNull()
  // A partner that also uses 1 mineral a day buys 3 gold a month for good, past the 9 gold its gap is worth.
  const lasting = (r: GameRules) => {
    const s = market(world(r), 'south', { minerals: [0, 1] }, {}, r)
    return routeForecast(
      setStock(setStock(s, 'north', 'minerals', 1e12), 'south', 'minerals', 0),
      r,
      'north',
      sell('minerals'),
    )!.paybackMonths
  }
  // 9 + 3 a month reaches 30 in the 7th month.
  expect(lasting(opening(30))).toBe(7)
})

test('two merchants carry twice as much', () => {
  const f = routeForecast(wanting(1), rules, 'north', sell('minerals'), undefined, 2)!
  expect(f.first.units).toBe(fixed(120))
  expect(f.grown.units).toBe(fixed(600))
})

test('too few cargo ships cut a sea route', () => {
  const r = withHarbour((x) => {
    x.trade.merchantGoldPerMonth = fixed(30)
  })
  let s = newGame(r, 1, 'north')
  s = market(setStock(s, 'east', 'gold', fixed(100_000)), 'east', { minerals: [0, 100] }, {}, r)
  s = setStock(setStock(s, 'north', 'minerals', 1e12), 'east', 'minerals', 0)
  const with_ = (caravel: number): Fixed => {
    const merchant = { ...s.navy.merchant, north: { caravel, carrack: 0, galleon: 0 } }
    const g = { ...s, navy: { ...s.navy, merchant } }
    return routeForecast(g, r, 'north', sell('minerals', 'east'))!.grown.units
  }
  // 30 gold a month at 5 a ship: 6.
  expect(with_(6)).toBe(fixed(300))
  expect(with_(3)).toBe(fixed(150))
  expect(with_(0)).toBe(0)
})

test('no forecast for a partner at war, without land or out of reach; one that refuses still has it', () => {
  const s = wanting()
  expect(
    routeForecast(withWar(s, ['north'], ['south']), rules, 'north', sell('minerals')),
  ).toBeNull()
  expect(routeForecast(s, rules, 'north', sell('minerals', 'nowhere'))).toBeNull()
  expect(routeForecast(s, rules, 'north', sell('minerals', 'north'))).toBeNull()
  const landless = {
    ...s,
    provinces: Object.fromEntries(
      Object.entries(s.provinces).map(([k, p]) => [
        k,
        p.owner === 'south' ? { ...p, owner: null } : p,
      ]),
    ),
  }
  expect(routeForecast(landless, rules, 'north', sell('minerals'))).toBeNull()
  const embargo = withTreaty(s, treaty('embargo', 'south', 'north', s.day))
  expect(routeForecast(embargo, rules, 'north', sell('minerals'))).not.toBeNull()
})

test('a forecast before the first day has real numbers', () => {
  const s = newGame(testRules(), 1, 'north')
  for (const good of ['food', 'goods', 'minerals', 'equipment', 'luxuries', 'coal'] as const)
    for (const offer of [sell(good), buy(good)]) {
      const f = routeForecast(s, testRules(), 'north', offer)!
      for (const n of [
        f.price,
        f.factor,
        f.opening,
        f.ownWorth,
        ...Object.values(f.first),
        ...Object.values(f.grown),
      ])
        expect(Number.isSafeInteger(n)).toBe(true)
      expect(f.factor).toBeGreaterThanOrEqual(percent(50))
    }
})

test('what a month makes and uses counts, not only the stock today', () => {
  // South mines 10 a day into an empty store and uses none; north, with its want in stock, uses 3 a day.
  let s = market(world(), 'south', { minerals: [10, 0] })
  s = setStock(market(s, 'north', { minerals: [0, 3] }), 'south', 'minerals', 0)
  const from = routeForecast(s, rules, 'north', buy('minerals'))!
  expect([from.first.units, from.grown.units]).toEqual([fixed(60), fixed(300)])
  // A partner stocked to its want of 270 wants the 90 a month it uses.
  s = setStock(market(world(), 'south', { minerals: [0, 3] }), 'south', 'minerals', fixed(270))
  s = setStock(s, 'north', 'minerals', 1e12)
  const to = routeForecast(s, rules, 'north', sell('minerals'))!
  expect([to.first.units, to.grown.units]).toEqual([fixed(60), fixed(90)])
  // 60 above its want: 30 of the month's use are its own, and over a year a twelfth of the 60.
  const above = routeForecast(
    setStock(s, 'south', 'minerals', fixed(330)),
    rules,
    'north',
    sell('minerals'),
  )!
  expect([above.first.units, above.grown.units]).toEqual([fixed(30), fixed(85)])
})

test('before the first day, luxuries are worked out from the provinces', () => {
  const r = plain()
  const s = withBuildings(world(r), 'c', ['artisan_guild'])
  const today = { made: 0, wanted: 0, sold: 0, bought: 0, worth: 0, kinds: {} }
  const fresh: GameState = {
    ...s,
    countries: Object.fromEntries(
      Object.entries(s.countries).map(([id, c]) => [
        id,
        { ...c, flows: null, luxuriesToday: today },
      ]),
    ),
  }
  const f = routeForecast(fresh, r, 'north', buy('luxuries'))!
  expect(f.first.units).toBeGreaterThan(0)
})

test('food and luxuries we could not use are worth nothing to us', () => {
  let s = setStock(world(), 'south', 'food', 1e12)
  s = market(s, 'north', { food: [0, 1] })
  const { want } = stockLevels(s, rules, 'north', 'food')
  // With all it wants in stock, only the 30 it eats in a month count.
  const f = routeForecast(setStock(s, 'north', 'food', want), rules, 'north', buy('food'))!
  expect(f.grown.units).toBeGreaterThan(fixed(30))
  expect(f.ownWorth).toBe(mul(fixed(30), rules.trade.values.food))
  const stuffed = setStock(s, 'north', 'food', 2 * want)
  expect(routeForecast(stuffed, rules, 'north', buy('food'))!.ownWorth).toBe(0)
})

test('food an army eats is food its country can use', () => {
  const r = testRules()
  let s = setStock(newGame(r, 1, 'north'), 'south', 'food', 1e12)
  s = setStock(s, 'north', 'food', stockLevels(s, r, 'north', 'food').want)
  const peace: GameState = { ...s, military: { ...s.military, armies: {} } }
  const army = addArmy(peace, r, 'army-9', 'north', 'a', Array<string>(200).fill('spear'))
  const need = (state: GameState) => monthNeed(state, r, 'north', 'food', null, 0)
  // Its harvest covers its people, but not its soldiers' 180 or so a month as well: before the first day, and
  // once a day has run.
  for (const [state, fed] of [
    [army, peace],
    [advanceDay(army, r), advanceDay(peace, r)],
  ] as const) {
    expect(need(fed)).toBeLessThan(fixed(1))
    expect(soldierFood(state, r, 'north')).toBeGreaterThan(fixed(5))
    expect(need(state)).toBeGreaterThan(fixed(50))
    expect(routeForecast(state, r, 'north', buy('food'))!.ownWorth).toBeGreaterThan(0)
  }
})

test('a good that keeps is worth nothing to a country with no use for it', () => {
  const s = setStock(setStock(world(), 'south', 'coal', 1e12), 'south', 'minerals', 1e12)
  // North burns no coal and has nothing that works minerals.
  for (const good of ['coal', 'minerals'] as const) {
    expect(stockLevels(s, rules, 'north', good).want).toBe(0)
    const f = routeForecast(s, rules, 'north', buy(good))!
    expect(f.grown.units).toBeGreaterThan(0)
    expect(f.ownWorth).toBe(0)
  }
  // With a use it keeps for later, so all of it counts, even past the want.
  const using = setStock(market(s, 'north', { minerals: [0, 1] }), 'north', 'minerals', fixed(500))
  const f = routeForecast(using, rules, 'north', buy('minerals'))!
  expect(f.ownWorth).toBe(mul(f.grown.units, using.countries.north!.prices!.minerals))
})

test("a luxuries route's forecast is what it then pays and moves", () => {
  const roomy = plain((r) => {
    r.trade.merchantGoldPerMonth = fixed(30_000)
  })
  const days = (s: GameState) =>
    withLuxuriesToday(
      withLuxuriesToday(s, 'north', { made: 100, kinds: { spices: 100 } }),
      'south',
      { wanted: 15 },
    )
  let s = days(world(roomy))
  const f = routeForecast(s, roomy, 'north', sell('luxuries'))!
  // Rare to south: ten a day fill its want of 15, at 1.5 times its price.
  expect(f.price).toBe(mul(fixed(1.5), rules.trade.values.luxuries))
  expect(f.first.units).toBe(fixed(300))
  const opened = applyCommand(s, roomy, 'north', {
    type: 'openRoute',
    ...sell('luxuries'),
  } as Command)
  if (!opened.ok) throw new Error(opened.refusal.reason)
  s = opened.state
  for (let day = 0; day < 30; day++) s = tradeDay(days(s), roomy)
  const { moved, gold, tariff } = s.trade.routes[0]!.month
  expect(Math.abs(moved - f.first.units)).toBeLessThan(fixed(1))
  expect(Math.abs(gold - f.first.gold)).toBeLessThan(fixed(0.1))
  expect(Math.abs(tariff - f.first.tariff)).toBeLessThan(fixed(0.1))
})

test('rare luxuries bought are worth 1.5 times our own price, as far as we want them', () => {
  const roomy = plain((r) => {
    r.trade.merchantGoldPerMonth = fixed(30_000)
  })
  let s = withLuxuriesToday(world(roomy), 'north', { wanted: 15 })
  s = withLuxuriesToday(s, 'south', { made: 100, kinds: { spices: 100 } })
  const f = routeForecast(s, roomy, 'north', buy('luxuries'))!
  // The 300 a month that meet our want do the work of 450.
  expect(f.ownWorth).toBe(mul(fixed(450), rules.trade.values.luxuries))
})

test("the player's forecast still counts the player's own ships", () => {
  const harbour = withHarbour()
  let s = newGame(harbour, 1, 'north')
  s = setStock(setStock(s, 'north', 'food', fixed(1_000_000)), 'east', 'food', 0)
  s = { ...setStock(s, 'east', 'gold', fixed(100_000)), navy: { ...s.navy, merchant: {} } }
  const offer = sell('food', 'east')
  expect(routeForecast(s, harbour, 'north', offer)!.grown.units).toBe(0)
  // With the ships it would need, the same route moves its all.
  const needed = routeForecast(s, harbour, 'north', offer, undefined, 1, 'needed')!
  const merchant = { north: { caravel: 3, carrack: 0, galleon: 0 } }
  const shipped = { ...s, navy: { ...s.navy, merchant } }
  expect(needed.grown.units).toBeGreaterThan(0)
  expect(needed.grown).toEqual(routeForecast(shipped, harbour, 'north', offer)!.grown)
})
