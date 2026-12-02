import { expect, test } from 'vitest'
import { nextFloat, rollDie, seedDice, type DiceState } from './dice'

function roll(dice: DiceState, n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const [v, next] = nextFloat(dice)
    out.push(v)
    dice = next
  }
  return out
}

// The generator's first values for seed 1. A change to the generator changes these on purpose only.
const PINNED = [0.263228221796453, 0.6034020676743239, 0.7019734452478588]

test('the same seed gives the same rolls', () => {
  expect(roll(seedDice(7), 50)).toEqual(roll(seedDice(7), 50))
})

test('different seeds give different rolls', () => {
  expect(roll(seedDice(1), 5)).not.toEqual(roll(seedDice(2), 5))
})

test('the first rolls for seed 1 are pinned', () => {
  expect(roll(seedDice(1), 3)).toEqual(PINNED)
})

test('a d6 gives 1-6 and every face appears', () => {
  let dice = seedDice(3)
  const seen = new Set<number>()
  for (let i = 0; i < 600; i++) {
    const [v, next] = rollDie(dice, 6)
    expect(v).toBeGreaterThanOrEqual(1)
    expect(v).toBeLessThanOrEqual(6)
    seen.add(v)
    dice = next
  }
  expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
})

test('floats stay in [0, 1)', () => {
  for (const v of roll(seedDice(9), 1000)) {
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(1)
  }
})

test('the state survives JSON and continues the same sequence', () => {
  const [, after] = nextFloat(seedDice(5))
  expect(roll(JSON.parse(JSON.stringify(after)) as DiceState, 10)).toEqual(roll(after, 10))
})

test('nextFloat never changes the state it was given', () => {
  const dice = seedDice(4)
  const copy = [...dice]
  nextFloat(dice)
  expect([...dice]).toEqual(copy)
})
