import { expect, test } from 'vitest'
import type { CountryState, DayFlows } from './economy-state'
import { foodDemand } from './economy-state'
import { fixed, ratio } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import {
  dayFlows,
  shortOfEquipment,
  spareOf,
  stockLevels,
  wantOf,
  equipmentInSurplus,
} from './market'
import { addArmy, seironeRules, setStock, testRules, withWorkingBuildings } from './test-rules'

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
  // 15 wanted, 4 bought abroad count as 6: 9 more, which 6 foreign ones meet.
  const day = (made: number, sold: number) =>
    edit(s, 'north', {
      luxuriesToday: { made: fixed(made), wanted: fixed(15), sold: fixed(sold), bought: fixed(4) },
    })
  expect(wantOf(day(0, 0), rules, 'north', 'luxuries')).toBe(ratio(fixed(9), fixed(1.5)))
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
  expect(flows.food.used).toBe(foodDemand(staffed, rules, 'south'))
  expect(flows.goods.used).toBe(next.countries.south!.month.needs.goodsWanted)
})
