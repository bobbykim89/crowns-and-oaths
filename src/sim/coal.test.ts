import { expect, test } from 'vitest'
import {
  burnsCoal,
  coalMetShare,
  coalMobility,
  coalProduction,
  coalShort,
  coalWanted,
} from './coal'
import { runEconomyDay } from './economy-day'
import { emptyLedger, type Ledger } from './economy-state'
import { fixed, percent, ONE } from './fixed'
import { newGame, type GameState } from './game'
import { addArmy, seironeRules, testRules } from './test-rules'

const rules = seironeRules()
/** North (Seirone, the player) with an army of each of `units` in a, its stock of coal `stock`. */
const game = (
  units: readonly (readonly string[])[],
  stock = 0,
  player: string | null = 'north',
): GameState => {
  let g = newGame(rules, 1, player)
  g = { ...g, military: { ...g.military, armies: {} } }
  units.forEach((u, i) => (g = addArmy(g, rules, `army-${i + 1}`, 'north', 'a', u)))
  const north = g.countries.north!
  return {
    ...g,
    countries: { ...g.countries, north: { ...north, stock: { ...north.stock, coal: stock } } },
  }
}
/** North's last month: `burned` of `wanted` coal. */
const lastMonth = (g: GameState, burned: number, wanted: number): GameState => {
  const ledger = emptyLedger()
  const month: Ledger = {
    ...ledger,
    coal: { ...ledger.coal, burned: -fixed(burned) },
    coalWanted: fixed(wanted),
  }
  return { ...g, countries: { ...g.countries, north: { ...g.countries.north!, lastMonth: month } } }
}

test('a burner wants 0.05 a regiment and 0.5 a Battle Engines regiment a day', () => {
  const units = [
    ['spear', 'spear', 'engineer'],
    ['levy', 'levy', 'engineer'],
  ]
  const g = game(units)
  expect(burnsCoal(g, rules, 'north')).toBe(true)
  expect(coalWanted(g, rules, 'north')).toBe(fixed(0.05) * 4 + fixed(0.5) * 2)
  // A Seirone the computer plays burns it too; a country whose faction doesn't burn it burns none.
  const computer = game(units, 0, null)
  expect(burnsCoal(computer, rules, 'north')).toBe(true)
  expect(coalWanted(computer, rules, 'north')).toBe(fixed(0.05) * 4 + fixed(0.5) * 2)
  const plain = testRules()
  const other = { ...newGame(plain, 1, 'north') }
  expect(burnsCoal(other, plain, 'north')).toBe(false)
  expect(coalWanted(other, plain, 'north')).toBe(0)
})

test('a day burns what the stock holds, up to what is wanted', () => {
  // 0.2 + 1.0 = 1.2 wanted; 1 held.
  const g = runEconomyDay(
    game([['spear', 'spear', 'spear', 'spear', 'engineer', 'engineer']], fixed(1)),
    rules,
  )
  const north = g.countries.north!
  expect(north.stock.coal).toBe(0)
  expect(north.month.coal.burned).toBe(-fixed(1))
  expect(north.month.coalWanted).toBe(fixed(1.2))
  // Nothing held: nothing burned, the want still booked, the stock never below 0.
  const dry = runEconomyDay(
    game([['spear', 'spear', 'spear', 'spear', 'engineer', 'engineer']]),
    rules,
  )
  expect(dry.countries.north!.stock.coal).toBe(0)
  expect(dry.countries.north!.month.coal.burned).toBe(0)
  expect(dry.countries.north!.month.coalWanted).toBe(fixed(1.2))
})

test('the met share comes from last month', () => {
  const g = game([['spear']])
  expect(coalMetShare(lastMonth(g, 0.6, 1.2), rules, 'north')).toBe(percent(50))
  // The first month, or nothing wanted: met.
  expect(coalMetShare(g, rules, 'north')).toBe(ONE)
  expect(coalMetShare(lastMonth(g, 0, 0), rules, 'north')).toBe(ONE)
  // A Seirone the computer plays burns it as the player's does: none burned of 1 wanted.
  expect(coalMetShare(lastMonth(game([['spear']], 0, null), 0, 1), rules, 'north')).toBe(0)
})

test('fully met: +10% production and mobility; below half: −10% production', () => {
  const at = (share: number) => lastMonth(game([['spear']]), share, 1)
  expect(coalProduction(at(1), rules, 'north')).toBe(percent(10))
  expect(coalMobility(at(1), rules, 'north')).toBe(percent(10))
  expect(coalShort(at(1), rules, 'north')).toBe(false)
  expect(coalProduction(at(0.6), rules, 'north')).toBe(percent(6))
  expect(coalMobility(at(0.6), rules, 'north')).toBe(percent(6))
  expect(coalShort(at(0.5), rules, 'north')).toBe(false)
  expect(coalProduction(at(0.4), rules, 'north')).toBe(percent(-10))
  expect(coalMobility(at(0.4), rules, 'north')).toBe(percent(4))
  expect(coalShort(at(0.4), rules, 'north')).toBe(true)
  // A Seirone the computer plays gains and loses as the player's does.
  const computer = lastMonth(game([['spear']], 0, null), 0, 1)
  expect(coalProduction(computer, rules, 'north')).toBe(percent(-10))
  expect(coalMobility(computer, rules, 'north')).toBe(0)
  expect(coalShort(computer, rules, 'north')).toBe(true)
})

test("a surge of regiments in a month doesn't break the share", () => {
  // Ten days of one regiment, fully supplied; then 40 more and no coal for the rest of the month.
  let g = game([['spear']], fixed(0.5))
  for (let i = 0; i < 10; i++) g = runEconomyDay(g, rules)
  g = addArmy(g, rules, 'army-9', 'north', 'a', Array(40).fill('spear'))
  for (let i = 0; i < 20; i++) g = runEconomyDay(g, rules)
  const month = g.countries.north!.month
  expect(g.countries.north!.stock.coal).toBe(0)
  expect(month.coal.burned).toBe(-fixed(0.5))
  // 10 × 0.05 + 20 × 41 × 0.05 = 41.5 wanted.
  expect(month.coalWanted).toBe(fixed(41.5))
  const share = coalMetShare(lastMonth(g, 0.5, 41.5), rules, 'north')
  expect(share).toBeGreaterThan(0)
  expect(share).toBeLessThan(ONE)
})
