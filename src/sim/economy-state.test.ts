import { expect, test } from 'vitest'
import { seedDice } from './dice'
import { emptyLedger, foodDemand, ledgerChange } from './economy-state'
import { fixed } from './fixed'
import { newGame } from './game'
import { testRules } from './test-rules'

test('a new game starts each country with its stocks and 90 days of food', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  expect(north.stock.gold).toBe(fixed(100))
  expect(north.stock.goods).toBe(fixed(100))
  expect(north.stock.minerals).toBe(0)
  expect(north.stock.equipment).toBe(0)
  expect(foodDemand(g, testRules(), 'north')).toBe(fixed(3 + 2 + 2.1))
  expect(north.stock.food).toBe(fixed(7.1) * 90)
  expect(north.lastMonth).toBeNull()
  expect(north.month).toEqual(emptyLedger())
  expect(north.workshopShare).toBe(fixed(1))
})

test('provinces start from the scenario; unowned land is in the state too', () => {
  const g = newGame(testRules(), 1)
  expect(g.provinces.a).toMatchObject({
    population: 150_000,
    infrastructure: 5,
    buildings: ['royal_palace'],
    foodMade: 0,
    foodEaten: 0,
    lastChange: null,
  })
  expect(g.provinces.b!.infrastructure).toBe(1)
  expect(g.provinces.b!.buildings).toEqual([])
  expect(g.provinces.d!.population).toBe(150_000)
})

test("the start year's harvest is rolled at once, from the dice", () => {
  const g = newGame(testRules(), 7)
  expect(['bountiful', 'normal', 'poor']).toContain(g.countries.north!.harvest)
  expect(['bountiful', 'normal', 'poor']).toContain(g.countries.south!.harvest)
  expect(g.dice).not.toEqual(seedDice(7))
  expect(newGame(testRules(), 7)).toEqual(g)
})

test('the harvest odds match the data over many seeds', () => {
  const counts: Record<string, number> = { bountiful: 0, normal: 0, poor: 0 }
  for (let seed = 0; seed < 10_000; seed++) {
    counts[newGame(testRules(), seed).countries.north!.harvest]!++
  }
  expect(counts.bountiful! / 10_000).toBeCloseTo(0.2, 1)
  expect(counts.normal! / 10_000).toBeCloseTo(0.65, 1)
  expect(counts.poor! / 10_000).toBeCloseTo(0.15, 1)
})

test("ledgerChange sums a stock's lines", () => {
  const l = {
    ...emptyLedger(),
    food: {
      farming: fixed(10),
      eaten: -fixed(7),
      spoiled: -fixed(1),
      events: fixed(1),
      trade: fixed(2),
      armies: -fixed(1),
      navy: 0,
      raids: 0,
      pirates: 0,
      colonies: -fixed(2),
    },
  }
  expect(ledgerChange(l, 'food')).toBe(fixed(2))
  expect(ledgerChange(emptyLedger(), 'gold')).toBe(0)
})
