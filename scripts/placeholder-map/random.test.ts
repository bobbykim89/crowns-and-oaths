import { expect, test } from 'vitest'
import { createRandom } from './random'

test('the same seed gives the same sequence, in [0, 1)', () => {
  const a = createRandom(42)
  const b = createRandom(42)
  const xs = Array.from({ length: 100 }, a)
  expect(xs).toEqual(Array.from({ length: 100 }, b))
  expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
  expect(createRandom(43)()).not.toBe(xs[0])
})

test('values spread over the whole range', () => {
  const next = createRandom(1)
  const xs = Array.from({ length: 1000 }, next)
  expect(Math.min(...xs)).toBeLessThan(0.01)
  expect(Math.max(...xs)).toBeGreaterThan(0.99)
})
