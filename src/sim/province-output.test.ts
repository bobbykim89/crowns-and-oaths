import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { newGame } from './game'
import { provinceOutput } from './province-output'
import { normal, testRules, withBuildings, withHarvest, withRules } from './test-rules'

const start = () => normal(newGame(testRules(), 1))

test('tax and corruption in a plain hill province', () => {
  const o = provinceOutput(start(), testRules(), 'b')
  expect([o.tax, o.corruption, o.corruptionRate]).toEqual([66_667, -13_333, 200_000])
})

test('a capital at infrastructure 5 with a palace: +20% tax, corruption 20% x 0.5 x 0.6', () => {
  const o = provinceOutput(start(), testRules(), 'a')
  expect([o.tax, o.corruptionRate, o.corruption]).toEqual([120_000, 60_000, -7_200])
})

test('a tax office adds 20% and cuts corruption by a tenth', () => {
  const o = provinceOutput(withBuildings(start(), 'b', ['tax_office']), testRules(), 'b')
  expect([o.tax, o.corruptionRate, o.corruption]).toEqual([80_000, 180_000, -14_400])
})

test('farming adds terrain and features, capped at -100%', () => {
  const g = start()
  expect(provinceOutput(g, testRules(), 'a').farming).toBe(fixed(7))
  expect(provinceOutput(g, testRules(), 'b').farming).toBe(fixed(2.55))
  expect(provinceOutput(g, testRules(), 'e').farming).toBe(fixed(1.2)) // shore + cold: -60%
  expect(provinceOutput(g, testRules(), 'c').farming).toBe(0) // desert
  const frozen = withRules((r) => {
    r.provinces[3]!.features = ['cold']
  })
  expect(provinceOutput(newGame(frozen, 1), frozen, 'c').farming).toBe(0) // -130% caps at -100%
})

test('a poor harvest takes 20% of farming but not the flat +5 of a fishing port', () => {
  const g = withBuildings(withHarvest(newGame(testRules(), 1), 'north', 'poor'), 'e', [
    'fishing_port',
  ])
  // 3 x 0.4 x 1.3 x 0.8 + 5
  expect(provinceOutput(g, testRules(), 'e').farming).toBe(fixed(1.248) + fixed(5))
})

test('a bountiful harvest adds 20%', () => {
  const g = withHarvest(newGame(testRules(), 1), 'north', 'bountiful')
  expect(provinceOutput(g, testRules(), 'a').farming).toBe(fixed(8.4))
})

test('a farm in mountains gives +30%, not +50%', () => {
  const rules = withRules((r) => {
    r.provinces[1]!.terrain = 'mountains'
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'b', ['farm'])
  expect(provinceOutput(g, rules, 'b').farming).toBe(fixed(2.73)) // 3 x 0.7 x 1.3
})

test('mines: the +5 is added after the percentage', () => {
  const one = withBuildings(start(), 'b', ['mine'])
  expect(provinceOutput(one, testRules(), 'b').minerals).toBe(fixed(1.5) + fixed(5))
  const two = withBuildings(start(), 'b', ['mine', 'mine'])
  expect(provinceOutput(two, testRules(), 'b').minerals).toBe(fixed(2) + fixed(10))
})

test('a mine in mountains gives +70%', () => {
  const rules = withRules((r) => {
    r.provinces[1]!.terrain = 'mountains'
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'b', ['mine'])
  expect(provinceOutput(g, rules, 'b').minerals).toBe(fixed(1.7) + fixed(5))
})

test('no minerals feature, no minerals', () => {
  expect(provinceOutput(start(), testRules(), 'a').minerals).toBe(0)
  expect(provinceOutput(start(), testRules(), 'b').minerals).toBe(fixed(1))
})

test('eating, goods and luxury demand scale with population and infrastructure', () => {
  const o = provinceOutput(start(), testRules(), 'a')
  expect([o.eaten, o.goods, o.luxuriesWanted]).toEqual([fixed(3), fixed(5), fixed(1.5)])
  expect([o.luxuries, o.workshops]).toEqual([0, 0])
})

test('artisan guilds make luxuries and workshops are counted', () => {
  const g = withBuildings(start(), 'b', ['artisan_guild', 'workshop', 'workshop'])
  const o = provinceOutput(g, testRules(), 'b')
  expect([o.luxuries, o.workshops]).toEqual([fixed(5), 2])
})

test('farming parts add up to farming', () => {
  const g = withBuildings(withHarvest(start(), 'north', 'poor'), 'e', ['fishing_port'])
  for (const key of ['a', 'b', 'e', 'c', 'd']) {
    const { farming, farmingParts: p } = provinceOutput(g, testRules(), key)
    expect(p.base + p.terrain + p.buildings + p.harvest + p.flat, key).toBe(farming)
  }
})

test('unowned land farms at a normal harvest', () => {
  const g = withHarvest(start(), 'north', 'poor')
  expect(provinceOutput(g, testRules(), 'd').farming).toBe(fixed(3))
})
