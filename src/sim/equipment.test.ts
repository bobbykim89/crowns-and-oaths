import { expect, test } from 'vitest'
import { runEconomyDay } from './economy-day'
import { emptyLedger, type Ledger } from './economy-state'
import {
  equipmentMetShare,
  equipmentStrength,
  equipmentUpkeepOf,
  equipmentWantedToday,
  regimentEquipmentUpkeep,
} from './equipment'
import { fixed, ONE, percent, roundDiv } from './fixed'
import { newGame, type GameState } from './game'
import { REBELS } from './military'
import { addArmy, normal, setStock, testRules, withBuildings } from './test-rules'

const rules = testRules()
/** North, the player, with no armies but an army of each of `units` in a, and `equipment` in stock. */
const game = (units: readonly (readonly string[])[], equipment = 0): GameState => {
  let g = normal(newGame(rules, 1, 'north'))
  g = { ...g, military: { ...g.military, armies: {}, training: [] } }
  units.forEach((u, i) => (g = addArmy(g, rules, `army-${i + 1}`, 'north', 'a', u)))
  return setStock(g, 'north', 'equipment', equipment)
}
/** North's last month: `taken` of `wanted` equipment upkeep. */
const lastMonth = (g: GameState, taken: number, wanted: number): GameState => {
  const ledger = emptyLedger()
  const month: Ledger = {
    ...ledger,
    equipment: { ...ledger.equipment, upkeep: -fixed(taken) },
    equipmentWanted: fixed(wanted),
  }
  return { ...g, countries: { ...g.countries, north: { ...g.countries.north!, lastMonth: month } } }
}

test('a regiment uses its class equipment upkeep a month, a mercenary none', () => {
  const regiment = (unit: string) => ({ id: 'r', unit, soldiers: fixed(500), mercenary: null })
  expect(regimentEquipmentUpkeep(rules, regiment('knight'))).toBe(fixed(15))
  expect(regimentEquipmentUpkeep(rules, regiment('spear'))).toBe(0)
  expect(
    regimentEquipmentUpkeep(rules, { ...regiment('knight'), mercenary: { ends: 1, totalDays: 1 } }),
  ).toBe(0)
})

test("a country wants its regiments' upkeep ÷ 30 a day, training regiments and rebels not counted", () => {
  let g = game([['knight', 'knight', 'spear']])
  g = addArmy(g, rules, 'army-9', REBELS, 'a', ['knight'])
  g = {
    ...g,
    military: {
      ...g.military,
      training: [{ id: 't', country: 'north', province: 'a', unit: 'knight', daysLeft: 9 }],
    },
  }
  expect(equipmentUpkeepOf(g, rules, 'north')).toBe(fixed(30))
  expect(equipmentWantedToday(g, rules).get('north')).toBe(roundDiv(fixed(30), 30))
  expect(equipmentWantedToday(g, rules).get(REBELS)).toBeUndefined()
})

test('the day takes the want from the stock, as much as there is, and books the want', () => {
  // Two knights want 30 a month: 1 a day. Half of that is in stock.
  const g = game([['knight', 'knight']], fixed(0.5))
  const north = runEconomyDay(g, rules).countries.north!
  expect(north.stock.equipment).toBe(0)
  expect(north.month.equipment.upkeep).toBe(-fixed(0.5))
  expect(north.month.equipmentWanted).toBe(fixed(1))
})

test("the share met is last month's take ÷ want, ONE before a month ends or with no want", () => {
  const g = game([['knight']])
  expect(equipmentMetShare(lastMonth(g, 0.6, 1), 'north')).toBe(percent(60))
  expect(equipmentMetShare(lastMonth(g, 2, 1), 'north')).toBe(ONE)
  expect(equipmentMetShare(g, 'north')).toBe(ONE)
  expect(equipmentMetShare(lastMonth(g, 0, 0), 'north')).toBe(ONE)
})

test("workshops make the day's equipment before the armies take it", () => {
  // A workshop makes 3 equipment a day from 5 minerals; two knights want 1.
  const g = setStock(
    withBuildings(game([['knight', 'knight']]), 'b', ['workshop']),
    'north',
    'minerals',
    fixed(1000),
  )
  const north = runEconomyDay(g, rules).countries.north!
  expect(north.month.equipment.upkeep).toBe(-fixed(1))
  expect(north.stock.equipment).toBe(north.month.equipment.workshops - fixed(1))
})

test('equipped regiments fight at 80% with 60% met, 50% with none, in full when met', () => {
  const g = game([['knight']])
  expect(equipmentStrength(lastMonth(g, 0.6, 1), rules, 'north')).toBe(percent(80))
  expect(equipmentStrength(lastMonth(g, 0, 1), rules, 'north')).toBe(percent(50))
  expect(equipmentStrength(lastMonth(g, 1, 1), rules, 'north')).toBe(ONE)
  expect(equipmentStrength(g, rules, 'north')).toBe(ONE)
})
