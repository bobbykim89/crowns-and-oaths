import { expect, test } from 'vitest'
import { percent } from './fixed'
import { heritageBonus, heritageOf, heritageStatKind } from './heritage-rules'
import { testRules, withHeritage } from './test-rules'

test("a heritage bonus sums its country's effects; a region-scoped one counts only in its regions", () => {
  const rules = withHeritage(testRules(), 'north', [
    { stat: 'ship.cost', amount: percent(-10), regions: null },
    { stat: 'population.growth', amount: percent(5), regions: ['r1'] },
  ])
  expect(heritageOf(rules, 'north')?.effects).toHaveLength(2)
  expect(heritageBonus(rules, 'north', 'ship.cost')).toBe(percent(-10))
  expect(heritageBonus(rules, 'north', 'population.growth', 'r1')).toBe(percent(5))
  expect(heritageBonus(rules, 'north', 'population.growth', 'r2')).toBe(0)
  expect(heritageBonus(rules, 'north', 'population.growth')).toBe(0)
  expect(heritageBonus(rules, 'south', 'ship.cost')).toBe(0)
  expect(heritageBonus(rules, null, 'ship.cost')).toBe(0)
  expect(heritageOf(rules, 'south')).toBeNull()
})

test('heritage stats: the fixed ones, the unit-tag family and the terrain family', () => {
  const known = { tags: ['heavy_cavalry', 'light_cavalry'], terrains: ['plains', 'forest'] }
  expect(heritageStatKind('ship.days', known)).toBe('percent')
  expect(heritageStatKind('slaves.conquestGold', known)).toBe('add')
  expect(heritageStatKind('units.heavy_cavalry.gold', known)).toBe('percent')
  expect(heritageStatKind('army.attack.forest', known)).toBe('percent')
  expect(heritageStatKind('army.defense.plains', known)).toBe('percent')
  expect(heritageStatKind('units.dragons.attack', known)).toBeNull()
  expect(heritageStatKind('army.attack.ocean', known)).toBeNull()
  expect(heritageStatKind('ship.speed', known)).toBeNull()
})
