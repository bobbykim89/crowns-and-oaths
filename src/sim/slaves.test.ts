import { expect, test } from 'vitest'
import { percent } from './fixed'
import { newGame } from './game'
import { freePeople, slaveShare, taxPeople, withPopulation } from './slaves'
import { normal, testRules } from './test-rules'

const province = (population: number, slaves: number) => ({
  ...normal(newGame(testRules(), 1)).provinces.b!,
  population,
  slaves,
})

test('withPopulation keeps the slave share', () => {
  expect(withPopulation(testRules(), province(100_000, 30_000), 101_000)).toMatchObject({
    population: 101_000,
    slaves: 30_300,
  })
  expect(withPopulation(testRules(), province(100_000, 30_000), 1)).toMatchObject({
    population: 1,
    slaves: 0,
  })
  expect(withPopulation(testRules(), province(100_000, 0), 90_000).slaves).toBe(0)
})

test('freePeople and slaveShare', () => {
  expect(freePeople(province(100_000, 30_000))).toBe(70_000)
  expect(slaveShare(province(100_000, 30_000))).toBe(percent(30))
  expect(slaveShare(province(100_000, 0))).toBe(0)
})

test('taxPeople counts 0.8 of each slave', () => {
  expect(taxPeople(testRules(), province(100_000, 30_000))).toBe(94_000)
  expect(taxPeople(testRules(), province(100_000, 0))).toBe(100_000)
})
