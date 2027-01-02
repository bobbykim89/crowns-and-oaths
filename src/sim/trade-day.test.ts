import { expect, test } from 'vitest'
import { daysInYear, fromDayNumber } from './calendar'
import { applyCommand, type Command } from './commands'
import { withRelationChange } from './diplomacy'
import { emptyLedger, foodDemand, ledgerChange, type CountryState } from './economy-state'
import { STOCK_IDS } from './economy-rules'
import { monthOfTax } from './event-effects'
import { fixed, mul, mulWide, ONE, percent, ratio, roundDiv } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import {
  editDynasty,
  middlemanRules,
  middlemanWorld,
  seaMiddlemanRules,
  setStock,
  testRules,
  treaty,
  withBuildings,
  withHarbour,
  withLuxuriesToday,
  withMarket,
  withResearchBonuses,
  withRules,
  withRulerTrait,
  withSeaLane,
  withTreaty,
  COUNCIL_METER,
  withFaction,
  withMeter,
} from './test-rules'
import { closeTrade, dailyCapacity, routeGrowth, tradeBonus, tradeDay } from './trade-day'
import { priceOf, stockLevels } from './market'
import { closeMonth } from './month'
import { routePath, type Route, type TradeState } from './trade'
import { TRADE_GOODS, type TradeGood } from './trade-rules'

const rules = testRules()
const YEAR = daysInYear(rules.calendar)
/** North with a merchant guild (2 merchants) in its capital. */
const guilded = (r: GameRules = rules) =>
  withBuildings(newGame(r, 1, 'north'), 'a', ['royal_palace', 'merchant_guild'])

const open = (state: GameState, command: Command, r: GameRules = rules) => {
  const result = applyCommand(state, r, 'north', command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}
const sell = (partner: string, good: string) =>
  ({ type: 'openRoute', partner, good, direction: 'sell' }) as Command
const buy = (partner: string, good: string) =>
  ({ type: 'openRoute', partner, good, direction: 'buy' }) as Command
const route = (state: GameState, i = 0): Route => state.trade.routes[i]!
/** Units a day of a good worth `value` that `gold` buys, rounded down. */
const unitsOf = (gold: number, value: number) => Math.floor((gold * ONE) / value)

test('a route moves its capacity, spread over the month', () => {
  // South has no food to speak of, so it wants all north can carry.
  const g = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  // 15 gold a month × 1 merchant × 20% over January's 31 days.
  expect(dailyCapacity(g, rules, route(g))).toBe(roundDiv(fixed(3), 31))
  const after = tradeDay(g, rules)
  const units = unitsOf(roundDiv(fixed(3), 31), fixed(0.05))
  expect(route(after).month.moved).toBe(units)
  expect(route(after).limit).toBeNull()
  expect(after.countries.south!.stock.food).toBe(units)
})

test('the seller spares food above 60 days; a partner wants food up to 90 days', () => {
  const g = open(guilded(), sell('south', 'food'))
  const north = foodDemand(g, rules, 'north')
  const south = foodDemand(g, rules, 'south')
  const spare = setStock(setStock(g, 'north', 'food', north * 60 + fixed(1)), 'south', 'food', 0)
  const spared = tradeDay(spare, rules)
  expect(route(spared).month.moved).toBe(fixed(1))
  expect(route(spared).limit).toBe('spare')
  const full = setStock(g, 'south', 'food', south * 90 - fixed(0.5))
  const wanted = tradeDay(full, rules)
  expect(route(wanted).month.moved).toBe(fixed(0.5))
  expect(route(wanted).limit).toBe('wants')
})

test('coal is traded like minerals', () => {
  const g = setStock(open(guilded(), buy('south', 'coal')), 'south', 'coal', fixed(100))
  const after = tradeDay(g, rules)
  expect(route(after).month.moved).toBeGreaterThan(0)
  expect(after.countries.north!.month.coal.trade).toBe(route(after).month.moved)
  expect(after.countries.south!.month.coal.trade).toBe(-route(after).month.moved)
})

test('a buyer pays no more than it can spare, to the millionth', () => {
  // North buys minerals with 0.0003 gold: 0.003 minerals at 0.1 each.
  const g = setStock(
    setStock(
      using(open(guilded(), buy('south', 'minerals')), 'south', {}),
      'south',
      'minerals',
      1e8,
    ),
    'north',
    'gold',
    300,
  )
  const after = tradeDay(g, rules)
  expect(route(after).month.moved).toBe(3000)
  expect(route(after).limit).toBe('gold')
  expect(after.countries.north!.month.gold.trade).toBe(-300)
  expect(after.countries.north!.stock.gold).toBeGreaterThanOrEqual(0)
  // South buys goods from north with one millionth above its reserve of a month's tax.
  const s = using(open(guilded(), sell('south', 'goods')), 'south', { goods: 10 })
  const reserve = monthOfTax(s, rules, 'south')
  const poor = tradeDay(setStock(s, 'south', 'gold', reserve + 1), rules)
  expect(route(poor).month.moved).toBe(1)
  expect(route(poor).limit).toBe('gold')
  expect(poor.countries.south!.stock.gold).toBeGreaterThanOrEqual(reserve)
  const none = tradeDay(setStock(s, 'south', 'gold', reserve - fixed(1)), rules)
  expect(route(none).month.moved).toBe(0)
})

test('both sides pay and earn on their ledgers, tariffs raised by the bonuses', () => {
  const r = withRules((x) => {
    x.dynasty.traits.push({
      id: 'mercantilist',
      chance: 0,
      stability: 0,
      corruption: 0,
      production: 0,
      diplomacy: 0,
      trade: percent(15),
      attack: 0,
      defense: 0,
      research: 0,
    })
  })
  const g = withRulerTrait(open(guilded(r), sell('south', 'goods'), r), 'north', 'mercantilist')
  expect(tradeBonus(g, r, 'north')).toEqual({
    guild: percent(20),
    advisor: 0,
    ruler: percent(15),
    research: 0,
    faction: 0,
    total: percent(35),
  })
  const after = tradeDay(g, r)
  const moved = route(after).month.moved
  const value = mul(moved, priceOf(after, r, 'south', 'goods'))
  expect(moved).toBeGreaterThan(0)
  const north = after.countries.north!.month
  const south = after.countries.south!.month
  expect(north.gold.trade).toBe(value)
  expect(south.gold.trade).toBe(-value)
  expect(north.goods.trade).toBe(-moved)
  expect(south.goods.trade).toBe(moved)
  expect(north.gold.tariffs).toBe(mul(value, mul(percent(10), percent(135))))
  expect(south.gold.tariffs).toBe(mul(value, percent(10)))
  // Received: the sale and the tariffs; a purchase takes nothing from what came in.
  expect(north.goldIn).toBe(value + north.gold.tariffs)
  expect(south.goldIn).toBe(south.gold.tariffs)
  expect(route(after).month).toEqual({
    moved,
    gold: value,
    tariff: north.gold.tariffs,
  })
  // A regency gives no ruler bonus.
  const young = editDynasty(g, 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, born: g.day - 10 * YEAR },
  }))
  expect(tradeBonus(young, r, 'north').ruler).toBe(0)
})

test('routes share a stock in the order they were opened', () => {
  const r = withHarbour()
  let g = withBuildings(newGame(r, 1, 'north'), 'a', ['royal_palace', 'merchant_guild'])
  g = open(open(g, sell('south', 'goods'), r), sell('east', 'goods'), r)
  const after = tradeDay(setStock(g, 'north', 'goods', fixed(0.05)), r)
  expect(route(after, 0).month.moved).toBe(fixed(0.05))
  expect(route(after, 1).month.moved).toBe(0)
  expect(route(after, 1).limit).toBe('spare')
  expect(after.countries.north!.stock.goods).toBe(0)
})

test('an embargo stops every route between them; lifting it lets them resume', () => {
  const g = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  const embargoed = withTreaty(g, treaty('embargo', 'south', 'north', g.day))
  expect(route(tradeDay(embargoed, rules)).month.moved).toBe(0)
  const lifted = { ...embargoed, diplomacy: { ...embargoed.diplomacy, treaties: [] } }
  expect(route(tradeDay(lifted, rules)).month.moved).toBeGreaterThan(0)
})

test('a blocked route stops and resumes by itself; a stopped one waits', () => {
  const g = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  // 50 − 20.01 = 29.99, under 30 in whole points.
  const cold = withRelationChange(g, 'north', 'south', fixed(-20.01))
  expect(route(tradeDay(cold, rules)).month.moved).toBe(0)
  expect(route(closeTrade(cold, rules)).relationship).toBe(fixed(19))
  const warm = withRelationChange(cold, 'north', 'south', fixed(0.01))
  expect(route(tradeDay(warm, rules)).month.moved).toBeGreaterThan(0)
  const id = route(g).id
  const stopped = open(g, { type: 'routeAction', route: id, action: 'stop' })
  expect(route(tradeDay(stopped, rules)).month.moved).toBe(0)
  expect(route(tradeDay(tradeDay(stopped, rules), rules)).stopped).toBe(true)
})

test('the trade relationship grows by merchants, the guild and a customs union, and declines when stopped', () => {
  // Without a guild: a port's one merchant.
  const port = withBuildings(newGame(rules, 1, 'north'), 'e', ['trading_port'])
  const one = open(port, sell('south', 'food'))
  expect(routeGrowth(one, rules, route(one))).toBe(fixed(1))
  expect(route(closeTrade(one, rules)).relationship).toBe(fixed(21))
  // A guild: +20% growth; three merchants: 1 + 0.5 + 0.5.
  const g = withBuildings(open(guilded(), sell('south', 'food')), 'e', ['trading_port'])
  expect(routeGrowth(g, rules, route(g))).toBe(fixed(1.2))
  const id = route(g).id
  const three = open(open(g, { type: 'routeAction', route: id, action: 'addMerchant' }), {
    type: 'routeAction',
    route: id,
    action: 'addMerchant',
  })
  expect(routeGrowth(three, rules, route(three))).toBe(fixed(2.4))
  // A customs union: +50% more.
  const union = withTreaty(g, treaty('customsUnion', 'south', 'north', g.day))
  expect(routeGrowth(union, rules, route(union))).toBe(fixed(1.7))
  // Capped at 100.
  const high = {
    ...g,
    trade: { ...g.trade, routes: [{ ...route(g), relationship: fixed(99.5) }] },
  }
  expect(route(closeTrade(high, rules)).relationship).toBe(fixed(100))
  // Stopped: −1 a month, floored at 0.
  const stopped = open(g, { type: 'routeAction', route: id, action: 'stop' })
  expect(route(closeTrade(stopped, rules)).relationship).toBe(fixed(19))
  const low = {
    ...stopped,
    trade: { ...stopped.trade, routes: [{ ...route(stopped), relationship: fixed(0.5) }] },
  }
  expect(route(closeTrade(low, rules)).relationship).toBe(0)
})

test('the month rolls over on the 1st', () => {
  const g = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  const day = tradeDay(g, rules)
  const closed = closeTrade(day, rules)
  expect(route(closed).lastMonth).toEqual(route(day).month)
  expect(route(closed).month).toEqual({ moved: 0, gold: 0, tariff: 0 })
})

test('advanceDay runs trade after the economy and closes it on the 1st', () => {
  const g = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  const next = advanceDay(g, rules)
  expect(route(next).month.moved).toBeGreaterThan(0)
  let s = next
  while (fromDayNumber(rules.calendar, s.day).day !== 1) s = advanceDay(s, rules)
  expect(route(s).lastMonth?.moved).toBeGreaterThan(0)
  expect(route(s).relationship).toBe(fixed(21.2))
})

test('ledgers add up over a year of trade, for the player and every partner', () => {
  // No pirates: they'd sink the merchant fleet and stop the sea routes this test watches.
  const r = withHarbour((rules) => {
    rules.navy = { ...rules.navy, pirates: { ...rules.navy.pirates, spawnChance: 0 } }
  })
  let g = withBuildings(newGame(r, 1, 'north'), 'a', ['royal_palace', 'merchant_guild'])
  g = withBuildings(g, 'f', ['trading_port', 'artisan_guild', 'workshop'])
  g = withBuildings(g, 'c', ['royal_palace', 'mine'])
  // A guild and a port: three merchants, then two more ports' worth by hand.
  g = withBuildings(g, 'b', ['trading_port', 'trading_port'])
  // The month's ledger counts what the routes cost to open.
  let start = g
  g = open(g, sell('south', 'food'), r)
  g = open(g, buy('east', 'luxuries'), r)
  g = open(g, sell('east', 'goods'), r)
  g = open(g, buy('south', 'minerals'), r)
  g = open(g, buy('east', 'equipment'), r)
  expect(g.trade.routes).toHaveLength(5)
  // The routes that moved something: a partner filled up to its want buys no more.
  const moving = new Set<string>()
  for (let day = 0; day < YEAR; day++) {
    g = advanceDay(g, r)
    for (const c of Object.values(g.countries)) {
      for (const stock of STOCK_IDS) expect(c.stock[stock]).toBeGreaterThanOrEqual(0)
    }
    if (fromDayNumber(r.calendar, g.day).day !== 1) continue
    for (const x of g.trade.routes) if ((x.lastMonth?.moved ?? 0) > 0) moving.add(x.id)
    for (const id of r.countries) {
      const ledger = g.countries[id]!.lastMonth!
      for (const stock of STOCK_IDS) {
        const change = g.countries[id]!.stock[stock] - start.countries[id]!.stock[stock]
        expect(ledgerChange(ledger, stock), `${id} ${stock}`).toBe(change)
      }
    }
    start = g
  }
  expect(moving.size).toBeGreaterThanOrEqual(3)
})

// The merchant fleet's cut.

const harbour = withHarbour()
/** North selling food to east by sea at relationship 100 (15 gold a month: 3 cargo ships), with `caravels`. */
function cargoRoute(caravels: number, player = 'north'): GameState {
  let s = newGame(harbour, 1, player)
  s = open(s, sell('east', 'food'), harbour)
  const routes = s.trade.routes.map((r) => ({ ...r, relationship: fixed(100) }))
  s = { ...s, trade: { ...s.trade, routes } }
  s = setStock(setStock(s, 'north', 'food', fixed(1_000_000)), 'east', 'food', 0)
  return {
    ...s,
    navy: { ...s.navy, merchant: { north: { caravel: caravels, carrack: 0, galleon: 0 } } },
  }
}

test('below need every sea route moves cargo ÷ need of its units', () => {
  const s = cargoRoute(2)
  const daily = dailyCapacity(s, harbour, route(s))
  const after = tradeDay(s, harbour)
  expect(route(after).month.moved).toBe(unitsOf(mulWide(daily, ratio(2, 3)), fixed(0.05)))
  expect(route(after).limit).toBe('cargo')
  const full = tradeDay(cargoRoute(3), harbour)
  expect(route(full).month.moved).toBe(unitsOf(daily, fixed(0.05)))
  expect(route(full).limit).toBeNull()
})

test("an AI owner short of cargo ships moves its sea route's share", () => {
  // Played as south: north, the route's owner, is an AI country.
  const s = cargoRoute(2, 'south')
  const daily = dailyCapacity(s, harbour, route(s))
  const after = tradeDay(s, harbour)
  expect(route(after).month.moved).toBe(unitsOf(mulWide(daily, ratio(2, 3)), fixed(0.05)))
  expect(route(after).limit).toBe('cargo')
})

test('zero cargo stops every sea route and need 0 cuts nothing', () => {
  const none = tradeDay(cargoRoute(0), harbour)
  expect(route(none).month.moved).toBe(0)
  expect(route(none).limit).toBe('cargo')
  // An overland route with no cargo ships at all moves its capacity.
  const land = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  const after = tradeDay({ ...land, navy: { ...land.navy, merchant: {} } }, rules)
  expect(route(after).limit).toBeNull()
  expect(route(after).month.moved).toBeGreaterThan(0)
})

test("Customs Houses raise both countries' tariffs, each by its own research", () => {
  let g = setStock(open(guilded(), sell('south', 'food')), 'south', 'food', 0)
  g = withResearchBonuses(g, 'north', { 'trade.tariffs': percent(10) })
  g = withResearchBonuses(g, 'south', { 'trade.tariffs': percent(20) })
  expect(tradeBonus(g, rules, 'north')).toMatchObject({ research: percent(10), total: percent(30) })
  const after = tradeDay(g, rules)
  const value = route(after).month.gold
  expect(value).toBeGreaterThan(0)
  // North: 10% × (1 + its guild's 20% + 10%); south: 10% × (1 + 20%).
  expect(after.countries.north!.month.gold.tariffs).toBe(mul(value, mul(percent(10), percent(130))))
  expect(after.countries.south!.month.gold.tariffs).toBe(mul(value, mul(percent(10), percent(120))))
})

test("Harbor Expansion's tariff and growth reach only sea routes", () => {
  const lane = withSeaLane()
  const harbor = { 'seaTrade.tariffs': percent(20), 'seaTrade.growth': percent(20) }
  let sea = open(guilded(lane), sell('south', 'food'), lane)
  sea = withResearchBonuses(setStock(sea, 'south', 'food', 0), 'north', harbor)
  // North's port gone, the same pair goes by land.
  const land = withBuildings(sea, 'e', ['shipyard', 'military_port'])
  expect(routePath(sea, lane, 'north', 'south')).toBe('sea')
  expect(routePath(land, lane, 'north', 'south')).toBe('land')
  expect(tradeBonus(sea, lane, 'north', true).research).toBe(percent(20))
  expect(tradeBonus(sea, lane, 'north').research).toBe(0)
  // Tariffs: 10% × (1 + the guild's 20% + 20%) by sea, × (1 + 20%) by land.
  const tariff = (s: GameState) => {
    const month = route(tradeDay(s, lane)).month
    expect(month.gold).toBeGreaterThan(0)
    return [month.tariff, month.gold] as const
  }
  const [seaTariff, seaGold] = tariff(sea)
  expect(seaTariff).toBe(mul(seaGold, mul(percent(10), percent(140))))
  const [landTariff, landGold] = tariff(land)
  expect(landTariff).toBe(mul(landGold, mul(percent(10), percent(120))))
  // Growth: 1 × (1 + 20% + 20%) by sea, × 1.2 by land.
  expect(routeGrowth(sea, lane, route(sea))).toBe(fixed(1.4))
  expect(routeGrowth(land, lane, route(land))).toBe(fixed(1.2))
  // A domestic route gets neither.
  const home = open(guilded(lane), { type: 'openDomesticRoute', province: 'b' }, lane)
  const domestic = route(home)
  expect(routeGrowth(withResearchBonuses(home, 'north', harbor), lane, domestic)).toBe(
    routeGrowth(home, lane, domestic),
  )
})

test('trade income scales tariffs: a weak Council takes a fifth', () => {
  const mercia = withFaction(rules, 'north', 'mercia', [COUNCIL_METER])
  const g = withMeter(guilded(mercia), 'north', 'councilPower', fixed(25))
  expect(tradeBonus(g, mercia, 'north')).toMatchObject({
    guild: percent(20),
    faction: percent(-20),
    total: 0,
  })
  // A strong one adds a fifth.
  const strong = withMeter(g, 'north', 'councilPower', fixed(80))
  expect(tradeBonus(strong, mercia, 'north')).toMatchObject({
    faction: percent(20),
    total: percent(40),
  })
})

test('prices are set on the 1st, with no routes anywhere, and hold for the month', () => {
  const food = foodDemand(newGame(rules, 1, 'north'), rules, 'south')
  let s = setStock(newGame(rules, 1, 'north'), 'south', 'food', 360 * food)
  const price = () => priceOf(s, rules, 'south', 'food')
  // The first day sets prices never worked out.
  expect(s.countries.south!.prices).toBeNull()
  s = advanceDay(s, rules)
  expect(s.countries.south!.prices).not.toBeNull()
  const january = price()
  for (let i = 0; i < 9; i++) s = advanceDay(s, rules)
  s = setStock(s, 'south', 'food', 0)
  expect(price()).toBe(january)
  while (fromDayNumber(rules.calendar, s.day).day !== 1) {
    s = setStock(advanceDay(s, rules), 'south', 'food', 0)
    if (fromDayNumber(rules.calendar, s.day).day !== 1) expect(price()).toBe(january)
  }
  expect(price()).toBeGreaterThan(january)
  expect(s.countries.north!.prices).not.toBeNull()
})

// Trade by need, at the partner's price.

const country = (s: GameState, id: string, change: Partial<CountryState>): GameState => ({
  ...s,
  countries: { ...s.countries, [id]: { ...s.countries[id]!, ...change } },
})
const idle = { made: 0, used: 0 }
/** `s` with `id` using `used` a day of minerals and of goods, and every price there at its value. */
const using = (s: GameState, id: string, used: { minerals?: number; goods?: number }): GameState =>
  country(s, id, {
    flows: {
      food: idle,
      goods: { made: 0, used: fixed(used.goods ?? 0) },
      minerals: { made: 0, used: fixed(used.minerals ?? 0) },
      equipment: idle,
      coal: idle,
    },
    prices: rules.trade.values,
  })
/** North, the player or an AI, trading with a rich south, its route fully grown; no armies anywhere. */
const grown = (command: Command, player: 'north' | 'south' = 'north'): GameState => {
  const base = newGame(rules, 1, player)
  let s = withBuildings(base, 'a', ['royal_palace', 'merchant_guild'])
  s = { ...s, military: { ...s.military, armies: {} } }
  // The player accepts every import, so its switches stop none of these routes.
  const every = Object.fromEntries(TRADE_GOODS.map((g) => [g, true])) as TradeState['imports']
  s = { ...s, trade: { ...s.trade, imports: every } }
  for (const id of ['north', 'south']) s = using(setStock(s, id, 'gold', fixed(10_000)), id, {})
  s = open(s, command)
  const routes = s.trade.routes.map((x) => ({ ...x, relationship: fixed(100) }))
  return { ...s, trade: { ...s.trade, routes } }
}

test.each([
  ['minerals', { minerals: 10 }, 900],
  ['goods', { goods: 1 }, 290],
  ['equipment', {}, 500],
] as const)('a partner buys %s only up to its want', (good, used, want) => {
  const s = setStock(using(grown(sell('south', good)), 'south', used), 'north', good, fixed(5000))
  const full = tradeDay(setStock(s, 'south', good, fixed(want)), rules)
  expect(route(full).month.moved).toBe(0)
  expect(route(full).limit).toBe('wants')
  const near = tradeDay(setStock(s, 'south', good, fixed(want) - fixed(0.1)), rules)
  expect(route(near).month.moved).toBe(fixed(0.1))
  expect(near.countries.south!.stock[good]).toBe(fixed(want))
})

test('a partner with no use for coal buys none', () => {
  const s = tradeDay(setStock(grown(sell('south', 'coal')), 'north', 'coal', fixed(5000)), rules)
  expect(route(s).month.moved).toBe(0)
  expect(route(s).limit).toBe('wants')
})

test('two routes on one day share what the partner wants', () => {
  const s = grown(sell('south', 'minerals'))
  // The same route twice: each could carry a day's 15 ÷ 31 gold, 4.8 minerals.
  const twice = {
    ...s,
    trade: { ...s.trade, routes: [route(s), { ...route(s), id: 'route-9' }] },
  }
  const short = setStock(
    setStock(using(twice, 'south', { minerals: 10 }), 'north', 'minerals', fixed(5000)),
    'south',
    'minerals',
    fixed(894),
  )
  const after = tradeDay(short, rules)
  const [first, second] = after.trade.routes
  expect(first!.limit).toBeNull()
  expect(second!.limit).toBe('wants')
  expect(first!.month.moved + second!.month.moved).toBe(fixed(6))
  expect(after.countries.south!.stock.minerals).toBe(fixed(900))
})

test('a partner sells only from its spare', () => {
  const s = using(grown(buy('south', 'minerals')), 'south', { minerals: 10 })
  const kept = tradeDay(setStock(s, 'south', 'minerals', fixed(1800)), rules)
  expect(route(kept).month.moved).toBe(0)
  expect(route(kept).limit).toBe('spare')
  const more = tradeDay(setStock(s, 'south', 'minerals', fixed(1801)), rules)
  expect(route(more).month.moved).toBe(fixed(1))
})

test('the player may sell its whole stock, an AI only its spare', () => {
  const at = (player: 'north' | 'south') => {
    const s = using(grown(sell('south', 'minerals'), player), 'north', { minerals: 10 })
    const wanting = setStock(using(s, 'south', { minerals: 10 }), 'south', 'minerals', 0)
    return route(tradeDay(setStock(wanting, 'north', 'minerals', fixed(3)), rules)).month.moved
  }
  expect(at('north')).toBe(fixed(3))
  expect(at('south')).toBe(0)
})

test('the player may buy past its want, an AI stops at it', () => {
  const at = (player: 'north' | 'south') => {
    const s = using(grown(buy('south', 'minerals'), player), 'north', { minerals: 1 })
    const stocked = setStock(setStock(s, 'north', 'minerals', fixed(90)), 'south', 'minerals', 1e12)
    return route(tradeDay(stocked, rules)).month.moved
  }
  expect(at('north')).toBeGreaterThan(0)
  expect(at('south')).toBe(0)
})

test('an AI buying equipment in a crisis fills past its want', () => {
  const s = setStock(grown(buy('south', 'equipment'), 'south'), 'south', 'equipment', 1e12)
  const after = tradeDay(setStock(s, 'north', 'equipment', 1e11), rules)
  expect(route(after).month.moved).toBeGreaterThan(0)
})

test('an AI buying food stops at its want, so none it paid for rots', () => {
  const s = setStock(grown(buy('south', 'food'), 'south'), 'south', 'food', 1e12)
  const { want } = stockLevels(s, rules, 'north', 'food')
  const full = tradeDay(setStock(s, 'north', 'food', want), rules)
  expect(route(full).month.moved).toBe(0)
  expect(route(full).limit).toBe('wants')
  // The next day's meals leave room, and the route fills it.
  const eaten = tradeDay(setStock(s, 'north', 'food', want - fixed(1)), rules)
  expect(route(eaten).month.moved).toBe(fixed(1))
})

test("a route pays the partner's price, and both tariffs follow it", () => {
  const s = setStock(grown(sell('south', 'equipment')), 'north', 'equipment', fixed(5000))
  const south = s.countries.south!
  const dear = country(setStock(s, 'south', 'equipment', 0), 'south', {
    stock: { ...south.stock, equipment: 0 },
    prices: { ...rules.trade.values, equipment: fixed(0.36) },
  })
  const plain = tradeDay(setStock(s, 'south', 'equipment', 0), rules)
  const after = tradeDay(dear, rules)
  const { moved, gold, tariff } = route(after).month
  // The same units as at the plain price, for 1.8 times the gold.
  expect(moved).toBe(route(plain).month.moved)
  expect(gold).toBe(mul(moved, fixed(0.36)))
  expect(tariff).toBe(mul(gold, mul(percent(10), percent(120))))
  expect(after.countries.south!.month.gold.tariffs).toBe(mul(gold, percent(10)))
})

test('a partner keeps months of its tax by what it buys: more for food than for the rest', () => {
  const r = withRules((x) => {
    x.trade.reserveMonthsOfTax = 3
    x.trade.food.reserveMonthsOfTax = 1
  })
  for (const [good, months] of [
    ['equipment', 3],
    ['food', 1],
  ] as const) {
    let s = setStock(grown(sell('south', good)), 'south', good, 0)
    s = setStock(s, 'north', good, 1e12)
    const reserve = months * monthOfTax(s, r, 'south')
    const at = (gold: number) => route(tradeDay(setStock(s, 'south', 'gold', gold), r)).month.moved
    expect([good, at(reserve)]).toEqual([good, 0])
    expect(at(reserve + fixed(1))).toBeGreaterThan(0)
  }
})

/** Merchants that carry all there is, so only what is made, wanted and paid for limits a route. */
const roomy = withRules((r) => {
  r.trade.merchantGoldPerMonth = fixed(30_000)
})

test("an AI's imports share trade's savings", () => {
  // North, an AI with 100 gold of tax, buys minerals and luxuries of a south that has plenty of both.
  let s = using(open(guilded(roomy), buy('south', 'minerals'), roomy), 'north', { minerals: 1e6 })
  s = { ...s, player: 'south' }
  const ore = { ...route(s), lastMonth: { moved: 0, gold: 0, tariff: 0 } } as Route
  const luxuries = { ...ore, id: 'route-9', good: 'luxuries' } as Route
  s = { ...s, trade: { ...s.trade, routes: [ore, luxuries] } }
  const lastMonth = { ...emptyLedger(), gold: { ...emptyLedger().gold, tax: fixed(100) } }
  // Without the fees of opening them.
  s = country(s, 'north', { lastMonth, month: emptyLedger() })
  s = setStock(setStock(s, 'north', 'gold', fixed(1e6)), 'south', 'minerals', 1e12)
  s = setStock(s, 'north', 'minerals', 0)
  s = withLuxuriesToday(withLuxuriesToday(s, 'north', { wanted: 1e5 }), 'south', { made: 1e5 })
  const none = { army: 0, navy: 0, building: 0, trade: 0 }
  /** `state` after three days, north having saved 30 for trade, whose share of its income is `share` percent. */
  const after = (state: GameState, share: number) => {
    const savings = {
      shares: { ...none, trade: percent(share) },
      saved: { ...none, trade: fixed(30) },
      counted: none,
    }
    let g = country(state, 'north', { savings })
    for (let i = 0; i < 3; i++) g = tradeDay(g, roomy)
    return g
  }
  const paid = (g: GameState) => g.trade.routes.reduce((sum, x) => sum - x.month.gold, 0) / ONE
  const limits = (g: GameState) => g.trade.routes.map((x) => x.limit)
  // Its savings, though the month's share is only 10.
  const saved = after(s, 10)
  expect(paid(saved)).toBeCloseTo(30, 3)
  expect(limits(saved)).toEqual(['gold', 'gold'])
  // The month's share, when that is more.
  expect(paid(after(s, 40))).toBeCloseTo(40, 3)
  // Trade has paid a fee of 20 since the think: 10 are left for imports.
  const fee = country(s, 'north', {
    month: { ...emptyLedger(), gold: { ...emptyLedger().gold, routes: -fixed(20) } },
  })
  expect(paid(after(fee, 0))).toBeCloseTo(10, 3)
  // A crisis left 40 gold of the 120 the four areas saved: trade's part is 10, however many days it
  // buys and even when its month's share is more.
  const drained = (state: GameState, share: number) => {
    const g = setStock(state, 'north', 'gold', fixed(40))
    const savings = {
      shares: { ...none, trade: percent(share) },
      saved: { army: fixed(30), navy: fixed(30), building: fixed(30), trade: fixed(30) },
      counted: none,
    }
    let t = country(g, 'north', { savings })
    for (let i = 0; i < 5; i++) t = tradeDay(t, roomy)
    return paid(t)
  }
  for (const share of [0, 40]) {
    expect(drained(s, share)).toBeGreaterThan(9.9)
    // And its part of the tariff on them.
    expect(drained(s, share)).toBeLessThan(10.5)
  }
  // A new month, and trade's share again.
  const closed = country(closeTrade(closeMonth(saved, roomy), roomy), 'north', { lastMonth })
  expect(route(tradeDay(closed, roomy)).month.moved).toBeGreaterThan(0)
  // A route that closes is still paid for: what it bought stays off the savings.
  const shut: GameState = { ...saved, trade: { ...saved.trade, routes: [luxuries] } }
  expect(tradeDay(shut, roomy).trade.routes[0]!.month.moved).toBe(0)
  // The player isn't limited, nor an AI before its first think.
  expect(paid(after({ ...s, player: 'north' }, 10))).toBeGreaterThan(100)
  let early = s
  for (let i = 0; i < 3; i++) early = tradeDay(early, roomy)
  expect(paid(early)).toBeGreaterThan(100)
})

test("a month's imports are what a country's own routes bought for its workshops and people", () => {
  const traded = (offer: typeof buy, good: TradeGood) => {
    const [from, to] = offer === buy ? ['south', 'north'] : ['north', 'south']
    let s = open(guilded(roomy), offer('south', good), roomy)
    s = setStock(setStock(s, 'north', 'gold', fixed(1e6)), 'south', 'gold', fixed(1e6))
    s = setStock(setStock(s, from!, 'minerals', 1e12), to!, 'minerals', 0)
    s = setStock(setStock(s, from!, 'food', 1e12), to!, 'food', 0)
    s = tradeDay(using(s, to!, { minerals: 1e6 }), roomy)
    expect(route(s).month.moved).toBeGreaterThan(0)
    return { s, imports: [s.countries.north!.month.imports, s.countries.south!.month.imports] }
  }
  const ore = traded(buy, 'minerals')
  expect(ore.imports).toEqual([-route(ore.s).month.gold, 0])
  // Food is bought in a crisis, from any savings; and what another's route brings isn't its own import.
  expect(traded(buy, 'food').imports).toEqual([0, 0])
  expect(traded(sell, 'minerals').imports).toEqual([0, 0])
})

// Luxuries of a kind the buyer doesn't make (Phase 20b).

type Day = Parameters<typeof withLuxuriesToday>[2]
/** North selling its luxuries to a rich south. */
function luxuryRoute(north: Day, south: Day): GameState {
  const s = setStock(open(guilded(roomy), sell('south', 'luxuries'), roomy), 'south', 'gold', 1e11)
  return withLuxuriesToday(withLuxuriesToday(s, 'north', north), 'south', south)
}

test('a rare luxury fills more of the want and costs more', () => {
  const s = tradeDay(luxuryRoute({ made: 100, kinds: { spices: 100 } }, { wanted: 15 }), roomy)
  // Ten of them fill a want of 15.
  expect(route(s).month.moved).toBe(fixed(10))
  expect(route(s).limit).toBe('wants')
  const price = priceOf(s, roomy, 'south', 'luxuries')
  expect(route(s).month.gold).toBe(mul(fixed(10), mul(price, fixed(1.5))))
  const south = s.countries.south!
  expect(south.month.luxuriesBought).toBe(fixed(10))
  expect(south.month.luxuriesWorth).toBe(fixed(15))
  expect(south.luxuriesToday.worth).toBe(fixed(15))
  expect(south.month.luxuryKinds).toEqual(['spices'])
  expect(s.countries.north!.month.luxuriesWorth).toBe(0)
  // Its want is met: the same day's second route moves nothing.
  expect(route(tradeDay(s, roomy)).month.moved).toBe(fixed(10))
})

test('a plain foreign luxury counts once at the normal price', () => {
  const s = tradeDay(luxuryRoute({ made: 100 }, { wanted: 15 }), roomy)
  expect(route(s).month.moved).toBe(fixed(15))
  expect(route(s).month.gold).toBe(mul(fixed(15), priceOf(s, roomy, 'south', 'luxuries')))
  expect(s.countries.south!.month.luxuriesWorth).toBe(fixed(15))
  expect(s.countries.south!.month.luxuryKinds).toEqual([])
})

test('a mixed shipment is as rare as what its seller makes', () => {
  const s = tradeDay(
    luxuryRoute(
      { made: 100, kinds: { spices: 50, furs: 25 } },
      { made: 1, wanted: 16, kinds: { furs: 1 } },
    ),
    roomy,
  )
  // Half of it is rare: 1.25 a unit toward the 15 it lacks.
  expect(route(s).month.moved).toBe(fixed(12))
  expect(s.countries.south!.month.luxuriesWorth).toBe(fixed(15))
  expect(s.countries.south!.month.luxuryKinds).toEqual(['spices'])
})

test('variety counts the rare kinds bought, once each', () => {
  const east = withHarbour((r) => {
    r.trade.merchantGoldPerMonth = fixed(3)
  })
  let s = setStock(open(guilded(east), buy('south', 'luxuries'), east), 'north', 'gold', 1e11)
  s = withLuxuriesToday(s, 'north', { wanted: 1000 })
  s = withLuxuriesToday(s, 'south', { made: 10, kinds: { spices: 10 } })
  s = tradeDay(s, east)
  expect(s.countries.north!.month.luxuryKinds).toEqual(['spices'])
  // The same seller again, now with a second kind: spices still count once.
  s = tradeDay(withLuxuriesToday(s, 'south', { made: 20, kinds: { spices: 10, furs: 10 } }), east)
  expect(s.countries.north!.month.luxuryKinds).toEqual(['spices', 'furs'])
  // And another seller of spices adds none.
  const other = s.trade.routes.map((r) => ({ ...r, partner: 'east' }) as Route)
  s = withLuxuriesToday({ ...s, trade: { ...s.trade, routes: other } }, 'east', {
    made: 10,
    kinds: { spices: 10 },
  })
  expect(tradeDay(s, east).countries.north!.month.luxuryKinds).toEqual(['spices', 'furs'])
})

test('a route that moves nothing adds no kind', () => {
  const s = tradeDay(luxuryRoute({ made: 100, kinds: { spices: 100 } }, { wanted: 0 }), roomy)
  expect(route(s).month.moved).toBe(0)
  expect(s.countries.south!.month.luxuryKinds).toEqual([])
})

// Middleman routes (Phase 20b): south between north, which sells, and east, which buys.

const between = middlemanRules()
/** `owner`'s middleman route in `s` at a full trade relationship. */
const carrying = (
  s: GameState,
  good = 'minerals',
  r: GameRules = between,
  [owner, seller, buyer]: readonly [string, string, string] = ['south', 'north', 'east'],
): GameState => {
  const result = applyCommand({ ...s, player: owner }, r, owner, {
    type: 'openMiddleman',
    seller,
    buyer,
    good,
  } as Command)
  if (!result.ok) throw new Error(result.refusal.reason)
  const trade = result.state.trade
  const routes = trade.routes.map((x) => ({ ...x, relationship: fixed(100) }))
  return { ...result.state, player: s.player, trade: { ...trade, routes } }
}
const month = (s: GameState, r: GameRules = between) => {
  let g = s
  for (let i = 0; i < 31; i++) g = tradeDay(g, r)
  return g
}
const gold = (s: GameState, id: string) => s.countries[id]!.month.gold

test('a middleman route earns the difference in price, and a tariff at both ends', () => {
  const s = carrying(middlemanWorld(between))
  const g = month(s)
  // 30 gold of minerals at their value: 300, bought at 0.05 and sold at 0.2.
  const { moved, gold: profit, tariff } = route(g).month
  expect(moved / ONE).toBeCloseTo(300, 2)
  expect(profit / ONE).toBeCloseTo(45, 2)
  expect(tariff / ONE).toBeCloseTo(7.5, 2)
  const earned = (id: string) => [
    (gold(g, id).trade - gold(s, id).trade) / ONE,
    gold(g, id).tariffs / ONE,
  ]
  expect(earned('north')[0]).toBeCloseTo(15, 2)
  expect(earned('north')[1]).toBeCloseTo(1.5, 2)
  expect(earned('east')[0]).toBeCloseTo(-60, 2)
  expect(earned('east')[1]).toBeCloseTo(6, 2)
  expect(earned('south')).toEqual([profit / ONE, tariff / ONE])
  // Every coin paid is received, and the goods never pass through south.
  const total = (x: GameState) =>
    Object.values(x.countries).reduce((sum, c) => sum + c.stock.gold - c.month.gold.tariffs, 0)
  expect(total(g)).toBe(total(s))
  expect(g.countries.south!.stock.minerals).toBe(s.countries.south!.stock.minerals)
  expect(g.countries.north!.stock.minerals).toBe(1e12 - moved)
  expect(g.countries.east!.stock.minerals).toBe(moved)
})

test('it moves no more than the seller spares, the buyer wants and the buyer can pay', () => {
  const s = carrying(middlemanWorld(between))
  const day = (x: GameState) => {
    const { month: m, limit } = route(tradeDay(x, between))
    return [m.moved, limit]
  }
  expect(day(setStock(s, 'north', 'minerals', fixed(1)))).toEqual([fixed(1), 'spare'])
  const east = withMarket(s, between, 'east', { minerals: [0, 1] }, { minerals: 2 })
  const { want } = stockLevels(east, between, 'east', 'minerals')
  expect(day(setStock(east, 'east', 'minerals', want - fixed(0.5)))).toEqual([fixed(0.5), 'wants'])
  const reserve = monthOfTax(s, between, 'east') * between.trade.reserveMonthsOfTax
  // 0.2 gold buys one.
  expect(day(setStock(s, 'east', 'gold', reserve + fixed(0.2)))).toEqual([fixed(1), 'gold'])
})

test('it moves nothing while the buyer pays no more than the seller asks', () => {
  const s = carrying(middlemanWorld(between))
  for (const factor of [0.5, 0.4]) {
    const flat = withMarket(s, between, 'east', { minerals: [0, 100] }, { minerals: factor })
    const after = tradeDay(flat, between)
    expect([route(after).month.moved, route(after).limit]).toEqual([0, 'price'])
    expect(after.countries.south!.stock.gold).toBe(flat.countries.south!.stock.gold)
  }
})

test('it moves with an empty treasury', () => {
  const s = carrying(middlemanWorld(between))
  const moved = route(tradeDay(s, between)).month.moved
  expect(moved).toBeGreaterThan(0)
  expect(route(tradeDay(setStock(s, 'south', 'gold', 0), between)).month.moved).toBe(moved)
})

test('luxuries count as sold by the seller and bought by the buyer, never the owner', () => {
  let s = middlemanWorld(between)
  s = withLuxuriesToday(s, 'north', { made: 100, kinds: { spices: 100 } })
  s = withLuxuriesToday(withLuxuriesToday(s, 'south', { wanted: 50 }), 'east', { wanted: 100 })
  s = withMarket(s, between, 'east', {}, { luxuries: 2 })
  const g = tradeDay(carrying(s, 'luxuries'), between)
  const { moved } = route(g).month
  expect(moved).toBeGreaterThan(0)
  const { north, south, east } = g.countries
  expect(north!.luxuriesToday.sold).toBe(moved)
  expect(north!.month.luxuriesSold).toBe(moved)
  expect(east!.luxuriesToday.bought).toBe(moved)
  expect(east!.month.luxuriesWorth).toBe(mul(moved, fixed(1.5)))
  expect(east!.month.luxuryKinds).toEqual(['spices'])
  expect([south!.luxuriesToday.bought, south!.luxuriesToday.sold]).toEqual([0, 0])
  expect(south!.month.luxuryKinds).toEqual([])
})

test('an end by sea cuts it to the cargo ships there are, and earns the sea tariff', () => {
  const sea = seaMiddlemanRules()
  // North, between south by land and east by sea.
  let s = middlemanWorld(sea, 'north')
  s = setStock(withMarket(s, sea, 'south', {}, { minerals: 0.5 }), 'south', 'minerals', 1e12)
  const g = carrying(s, 'minerals', sea, ['north', 'south', 'east'])
  const fleet = (caravel: number) => ({
    ...g,
    navy: {
      ...g.navy,
      merchant: { ...g.navy.merchant, north: { caravel, carrack: 0, galleon: 0 } },
    },
  })
  // 30 gold a month at 5 a ship: 6 ships for its one sea end.
  const full = route(tradeDay(fleet(6), sea)).month
  const half = route(tradeDay(fleet(3), sea))
  expect(full.moved / ONE).toBeCloseTo(300 / 31, 4)
  expect(half.month.moved / full.moved).toBeCloseTo(0.5, 4)
  expect(half.limit).toBe('cargo')
  const studied = withResearchBonuses(fleet(6), 'north', { 'seaTrade.tariffs': percent(50) })
  const better = route(tradeDay(studied, sea)).month
  // Half as much again, only on what east pays.
  expect((better.tariff - full.tariff) / full.moved).toBeCloseTo(0.2 * 0.1 * 0.5, 5)
})
