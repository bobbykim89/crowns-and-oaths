import { expect, test } from 'vitest'
import { roundToTotal } from './round-to-total'

test('rounded lines add up to the rounded total', () => {
  expect(roundToTotal([15.24, -3.03, -4.0], 1)).toEqual([15.2, -3.0, -4.0])
  expect(roundToTotal([0.33, 0.33, 0.34], 1)).toEqual([0.3, 0.3, 0.4])
  const parts = roundToTotal([1.05, 1.05, 1.05], 1)
  expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(3.2, 10)
})

test('an empty list rounds to an empty list', () => {
  expect(roundToTotal([], 1)).toEqual([])
})

test('losses round toward the total too', () => {
  const parts = roundToTotal([-0.33, -0.33, -0.34], 1)
  expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(-1.0, 10)
})
