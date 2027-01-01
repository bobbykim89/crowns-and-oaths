import { expect, test } from 'vitest'
import { emptyLedger, foodDemand, type CountryState, type DayFlows } from './economy-state'
import { fixed, mul } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { dayFlows } from './first-day'
import {
  shortOfEquipment,
  spareOf,
  stockLevels,
  wantOf,
  equipmentInSurplus,
  monthPrices,
  priceFactor,
  priceOf,
} from './market'
import {
  addArmy,
  addFleet,
  seironeRules,
  setStock,
  testRules,
  withHarbour,
  withLuxuriesToday,
  withProvince,
  withWorkingBuildings,
} from './test-rules'

const rules = testRules()
const none = { made: 0, used: 0 }
const NO_FLOWS: DayFlows = {
  food: none,
  goods: none,
  minerals: none,
  equipment: none,
  coal: none,
}

const edit = (s: GameState, country: string, change: Partial<CountryState>): GameState => ({
  ...s,
  countries: { ...s.countries, [country]: { ...s.countries[country]!, ...change } },
})
/** The test world with no armies, north using `used` units of each good a day. */
const game = (used: Partial<Record<keyof DayFlows, number>> = {}): GameState => {
  const s = newGame(rules, 1, 'north')
  const flows: Record<string, { made: number; used: number }> = { ...NO_FLOWS }
  for (const [good, n] of Object.entries(used)) flows[good] = { made: 0, used: fixed(n) }
  return edit({ ...s, military: { ...s.military, armies: {} } }, 'north', {
    flows: flows as unknown as DayFlows,
  })
}

test('minerals are wanted up to 90 days of full use and spared above 180', () => {
  const s = game({ minerals: 10 })
  const low = setStock(s, 'north', 'minerals', fixed(100))
  expect(wantOf(low, rules, 'north', 'minerals')).toBe(fixed(800))
  expect(spareOf(low, rules, 'north', 'minerals')).toBe(0)
  const high = setStock(s, 'north', 'minerals', fixed(2000))
  expect(wantOf(high, rules, 'north', 'minerals')).toBe(0)
  expect(spareOf(high, rules, 'north', 'minerals')).toBe(fixed(200))
})

test('goods add 200 to the want and 1,000 to the reserve', () => {
  expect(stockLevels(game({ goods: 1 }), rules, 'north', 'goods')).toEqual({
    want: fixed(290),
    spare: fixed(1180),
  })
})

test('equipment is wanted up to 12 months of upkeep and 500 more, and spared above 36 months and 500', () => {
  // Two knights at full strength, 15 equipment a month each.
  const s = addArmy(game(), rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  expect(stockLevels(s, rules, 'north', 'equipment')).toEqual({
    want: fixed(860),
    spare: fixed(1580),
  })
  const at = (stock: number) => setStock(s, 'north', 'equipment', stock)
  expect(equipmentInSurplus(at(fixed(1580)), rules, 'north')).toBe(false)
  expect(equipmentInSurplus(at(fixed(1580) + 1), rules, 'north')).toBe(true)
  // What waits on repairs and refills adds to the want: a knight at half strength lacks 7.5.
  const army = s.military.armies['army-1']!
  const half = rules.military.regimentSize / 2
  const halved: GameState = {
    ...s,
    military: {
      ...s.military,
      armies: {
        'army-1': {
          ...army,
          regiments: [{ ...army.regiments[0]!, soldiers: half }, army.regiments[1]!],
        },
      },
    },
  }
  expect(stockLevels(halved, rules, 'north', 'equipment').want).toBe(fixed(867.5))
})

test('a country with no army wants 500 equipment but is not short of it', () => {
  const s = setStock(game(), 'north', 'equipment', 0)
  expect(wantOf(s, rules, 'north', 'equipment')).toBe(fixed(500))
  expect(shortOfEquipment(s, rules, 'north')).toBe(false)
})

test('a country with no use for minerals or coal wants none and spares all of it', () => {
  for (const good of ['minerals', 'coal'] as const) {
    const s = setStock(game(), 'north', good, fixed(70))
    expect(wantOf(s, rules, 'north', good)).toBe(0)
    expect(spareOf(s, rules, 'north', good)).toBe(fixed(70))
  }
})

test("coal is wanted for 90 days of the armies' burning", () => {
  const seirone = seironeRules()
  const s = newGame(seirone, 1, 'north')
  const bare = { ...s, military: { ...s.military, armies: {} } }
  // A regiment burns 0.05 a day, Battle Engines 0.5.
  const army = addArmy(bare, seirone, 'army-1', 'north', 'a', ['spear', 'engineer'])
  const used = fixed(0.05) + fixed(0.5)
  expect(stockLevels(army, seirone, 'north', 'coal')).toEqual({
    want: 90 * used,
    spare: 180 * used,
  })
})

test('food and luxuries keep their rules', () => {
  const s = game()
  const demand = foodDemand(s, rules, 'north')
  const fed = setStock(s, 'north', 'food', 70 * demand)
  expect(wantOf(fed, rules, 'north', 'food')).toBe(20 * demand)
  expect(spareOf(fed, rules, 'north', 'food')).toBe(10 * demand)
  // 15 wanted, 4 bought abroad count as 6: 9 more.
  const day = (made: number, sold: number) =>
    edit(s, 'north', {
      luxuriesToday: {
        made: fixed(made),
        wanted: fixed(15),
        sold: fixed(sold),
        bought: fixed(4),
        worth: fixed(6),
        kinds: {},
      },
    })
  expect(wantOf(day(0, 0), rules, 'north', 'luxuries')).toBe(fixed(9))
  // All of what south makes is rare here: 6 of them do.
  const spiced = withLuxuriesToday(day(0, 0), 'south', { made: 1, kinds: { spices: 1 } })
  expect(wantOf(spiced, rules, 'north', 'luxuries', undefined, 'south')).toBe(fixed(6))
  expect(spareOf(day(0, 0), rules, 'north', 'luxuries')).toBe(0)
  expect(spareOf(day(20, 5), rules, 'north', 'luxuries')).toBe(fixed(15))
})

test("a day's earlier trade counts when the country is given as it left it", () => {
  const s = setStock(game({ minerals: 10 }), 'north', 'minerals', 0)
  const here = s.countries.north!
  const later = { ...here, stock: { ...here.stock, minerals: fixed(890) } }
  expect(wantOf(s, rules, 'north', 'minerals', later)).toBe(fixed(10))
  expect(wantOf(s, rules, 'north', 'minerals')).toBe(fixed(900))
})

test('a day of the economy records what each country makes and would use at full work', () => {
  // A workshop with no minerals to work: the day uses none, and it still wants its recipe.
  const bare = setStock(newGame(rules, 1, 'north'), 'south', 'minerals', 0)
  expect(bare.countries.south!.flows).toBeNull()
  const staffed = withWorkingBuildings(bare, rules, 'c', ['workshop'])
  const next = advanceDay(staffed, rules)
  const flows = next.countries.south!.flows!
  expect(flows).toEqual(dayFlows(staffed, rules, 'south'))
  expect(flows.minerals.used).toBeGreaterThan(0)
  expect(flows.goods.used).toBe(next.countries.south!.month.needs.goodsWanted)
})

test("the food a day uses is every meal its store pays for: the people's, the soldiers' and the sailors'", () => {
  const r = withHarbour()
  let s = newGame(r, 1, 'north')
  s = addArmy(s, r, 'army-9', 'north', 'a', Array<string>(20).fill('spear'))
  s = addFleet(s, r, 'fleet-9', 'north', 'e', ['carrack', 'carrack'])
  const eaten = (state: GameState) => {
    const day = advanceDay(state, r).countries.north!
    const { eaten, armies, navy } = day.month.food
    expect([armies < 0, navy < 0]).toEqual([true, true])
    expect(day.month.foodUnmet).toBe(0)
    expect(day.flows!.food.used).toBe(0 - eaten - armies - navy)
    // Before the first day, the same is worked out from the provinces.
    expect(dayFlows(state, r, 'north').food).toEqual(day.flows!.food)
    return day.flows!.food.used
  }
  // A province in revolt neither feeds the store nor eats from it.
  expect(eaten(withProvince(s, 'b', { revolt: true }))).toBeLessThan(eaten(s))
})

test('the price factor runs from 2 with none to 1 at the want, 0.75 at the spare and 0.5 at twice that', () => {
  const at = (stock: number) => priceFactor(rules, fixed(stock), fixed(90), fixed(180))
  const line = [
    [-5, 2],
    [0, 2],
    [45, 1.5],
    [90, 1],
    [135, 0.875],
    [180, 0.75],
    [270, 0.625],
    [360, 0.5],
    [9999, 0.5],
  ] as const
  for (const [stock, factor] of line) expect([stock, at(stock)]).toEqual([stock, fixed(factor)])
})

test('a good with no use costs half its base price', () => {
  expect(priceFactor(rules, 0, 0, 0)).toBe(fixed(0.5))
  // North has no workshops and no burners.
  const prices = monthPrices(game(), rules, 'north')
  expect(prices.minerals).toBe(fixed(0.05))
  expect(prices.coal).toBe(fixed(0.1))
})

test('want and spare at one level leave no gap to divide by', () => {
  const at = (stock: number) => priceFactor(rules, stock, fixed(500), fixed(500))
  expect(at(fixed(500) - 1)).toBe(fixed(1))
  expect(at(fixed(499))).toBe(fixed(1.002))
  expect(at(fixed(500))).toBe(fixed(0.75))
})

test('luxuries are dear when none of the want was met and cheap when twice it was made', () => {
  const month = (made: number, sold: number, worth: number, wanted = 100) => {
    const l = emptyLedger()
    const lastMonth = {
      ...l,
      luxuriesMade: fixed(made),
      luxuriesSold: fixed(sold),
      luxuriesBought: fixed(worth),
      luxuriesWorth: fixed(worth),
      luxuriesWanted: fixed(wanted),
    }
    return monthPrices(edit(game(), 'north', { lastMonth }), rules, 'north').luxuries
  }
  expect(month(0, 0, 0)).toBe(fixed(0.2))
  expect(month(50, 0, 0)).toBe(fixed(0.15))
  // Foreign ones that count as 60.
  expect(month(0, 0, 60)).toBe(fixed(0.14))
  expect(month(100, 0, 0)).toBe(fixed(0.1))
  // Imports past the want make nothing cheaper: only what is made at home does.
  expect(month(100, 0, 100)).toBe(fixed(0.1))
  expect(month(150, 0, 0)).toBe(fixed(0.075))
  expect(month(200, 100, 0)).toBe(fixed(0.05))
  expect(month(900, 0, 0)).toBe(fixed(0.05))
  expect(month(0, 0, 0, 0)).toBe(fixed(0.05))
  expect(monthPrices(game(), rules, 'north').luxuries).toBe(fixed(0.1))
})

test('food is priced by its own days, and equipment by its want and spare', () => {
  const s = game()
  const demand = foodDemand(s, rules, 'north')
  const food = (days: number) =>
    monthPrices(setStock(s, 'north', 'food', days * demand), rules, 'north').food
  expect([food(0), food(90), food(180), food(360)]).toEqual(
    [0.1, 0.05, 0.0375, 0.025].map((v) => fixed(v)),
  )
  const knights = addArmy(s, rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  const equipment = (stock: number) =>
    monthPrices(setStock(knights, 'north', 'equipment', fixed(stock)), rules, 'north').equipment
  expect([equipment(0), equipment(860), equipment(1580)]).toEqual(
    [0.4, 0.2, 0.15].map((v) => fixed(v)),
  )
})

test('a new game, paused before its first day, has a price for every good', () => {
  const s = newGame(rules, 1, 'north')
  for (const good of ['food', 'goods', 'minerals', 'equipment', 'luxuries', 'coal'] as const) {
    const price = priceOf(s, rules, 'south', good)
    expect(price).toBeGreaterThanOrEqual(mul(rules.trade.values[good], fixed(0.5)))
    expect(price).toBeLessThanOrEqual(2 * rules.trade.values[good])
  }
})
