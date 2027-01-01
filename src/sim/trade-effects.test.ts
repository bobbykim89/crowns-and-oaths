import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { constructionSpeed } from './construction'
import { emptyLedger, type Ledger } from './economy-state'
import { fixed, percent, ratio } from './fixed'
import { newGame, type GameState } from './game'
import { provinceOutput } from './province-output'
import { luxuriesShare, luxuryVariety, stabilityTarget, varietyTaxBonus } from './stability'
import { testRules, withBuildings } from './test-rules'
import { dailyCapacity, domesticGoods, tradeDay } from './trade-day'

const rules = testRules()
const guilded = () =>
  withBuildings(newGame(rules, 1, 'north'), 'a', ['royal_palace', 'merchant_guild'])
const open = (state: GameState, command: Command) => {
  const result = applyCommand(state, rules, 'north', command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}
const domestic = (state: GameState) => open(state, { type: 'openDomesticRoute', province: 'b' })
const stop = (state: GameState) =>
  open(state, { type: 'routeAction', route: state.trade.routes[0]!.id, action: 'stop' })
const ledger = (edit: Partial<Ledger>): Ledger => ({ ...emptyLedger(), ...edit })

test('a domestic route gives its province +5% tax while active', () => {
  const g = guilded()
  const route = domestic(g)
  expect(provinceOutput(g, rules, 'b').domesticTax).toBe(0)
  expect(provinceOutput(route, rules, 'b').domesticTax).toBe(percent(5))
  expect(provinceOutput(route, rules, 'b').tax).toBeGreaterThan(provinceOutput(g, rules, 'b').tax)
  expect(provinceOutput(route, rules, 'a').domesticTax).toBe(0)
  expect(provinceOutput(stop(route), rules, 'b').domesticTax).toBe(0)
})

test("a domestic route speeds its province's construction, adding no goods", () => {
  const g = guilded()
  const route = domestic(g)
  const goods = domesticGoods(route, rules, 'b')
  expect(goods).toBe(ratio(dailyCapacity(route, rules, route.trade.routes[0]!), fixed(1)))
  expect(goods).toBeGreaterThan(0)
  expect(constructionSpeed(route, rules, 'b')).toBe(
    constructionSpeed(g, rules, 'b') + ratio(goods, rules.construction.goodsPerSpeed),
  )
  expect(domesticGoods(stop(route), rules, 'b')).toBe(0)
  expect(domesticGoods(route, rules, 'a')).toBe(0)
  // Its day moves nothing.
  const day = tradeDay(route, rules)
  expect(day.countries.north!.stock).toEqual(route.countries.north!.stock)
})

test('foreign luxuries count for their worth toward demand', () => {
  expect(
    luxuriesShare(
      ledger({ luxuriesMade: fixed(10), luxuriesWorth: fixed(15), luxuriesWanted: fixed(50) }),
    ),
  ).toBe(percent(50))
  expect(luxuriesShare(ledger({ luxuriesWorth: fixed(100), luxuriesWanted: fixed(50) }))).toBe(
    percent(100),
  )
})

test("luxuries sold leave the seller's supply; a partner buys only what it lacks", () => {
  expect(
    luxuriesShare(
      ledger({ luxuriesMade: fixed(10), luxuriesSold: fixed(4), luxuriesWanted: fixed(10) }),
    ),
  ).toBe(percent(60))
  const g = open(guilded(), {
    type: 'openRoute',
    partner: 'south',
    good: 'luxuries',
    direction: 'sell',
  })
  const today = (made: number, wanted: number) => ({
    made: fixed(made),
    wanted: fixed(wanted),
    sold: 0,
    bought: 0,
    worth: 0,
    kinds: {},
  })
  const at = (south: { made: number; wanted: number }) => ({
    ...g,
    countries: {
      ...g.countries,
      north: { ...g.countries.north!, luxuriesToday: today(5, 0) },
      south: { ...g.countries.south!, luxuriesToday: today(south.made, south.wanted) },
    },
  })
  const met = tradeDay(at({ made: 2, wanted: 2 }), rules)
  expect(met.trade.routes[0]!.month.moved).toBe(0)
  expect(met.trade.routes[0]!.limit).toBe('wants')
  // Half a luxury short: it buys half of one, plain, which counts once.
  const short = tradeDay(at({ made: 2, wanted: 2.5 }), rules)
  expect(short.trade.routes[0]!.month.moved).toBe(fixed(0.5))
  expect(short.countries.north!.month.luxuriesSold).toBe(fixed(0.5))
  expect(short.countries.south!.month.luxuriesBought).toBe(fixed(0.5))
  expect(short.countries.south!.month.luxuryKinds).toEqual([])
  expect(short.countries.north!.luxuriesToday.sold).toBe(fixed(0.5))
})

test('each rare kind bought adds +1 to the target and +1% to the tax bonus, scaled by the share', () => {
  const g = newGame(rules, 1, 'north')
  const half = ledger({
    luxuriesWorth: fixed(15),
    luxuriesWanted: fixed(30),
    luxuryKinds: ['spices', 'furs'],
  })
  expect(luxuriesShare(half)).toBe(percent(50))
  expect(luxuryVariety(half)).toBe(2)
  const { causes } = stabilityTarget(g, rules, 'north', half)
  // Half the luxuries met: half its nobles happy.
  expect(causes.happy).toBe(fixed(5))
  expect(causes.variety).toBe(fixed(1))
  // 2 × 1% × 50%; happy classes pay their own bonus.
  expect(varietyTaxBonus(rules, half)).toBe(percent(1))
  // The happy cause stays at its cap; variety comes on top.
  const full = ledger({
    luxuriesWorth: fixed(100),
    luxuriesWanted: fixed(30),
    luxuryKinds: ['spices', 'furs', 'dyes'],
  })
  const capped = stabilityTarget(g, rules, 'north', full).causes
  expect(capped.happy).toBe(fixed(10))
  expect(capped.variety).toBe(fixed(3))
  expect(varietyTaxBonus(rules, full)).toBe(percent(3))
  // Domestic luxuries add no variety.
  const home = ledger({ luxuriesMade: fixed(30), luxuriesWanted: fixed(30) })
  expect(luxuryVariety(home)).toBe(0)
  expect(stabilityTarget(g, rules, 'north', home).causes.variety).toBe(0)
  expect(varietyTaxBonus(rules, home)).toBe(0)
})
