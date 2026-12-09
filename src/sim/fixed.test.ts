import { expect, test } from 'vitest'
import { fixed, mul, mulWide, percent, ratio, roundDiv, toNumber } from './fixed'

test('fixed and percent convert to millionths', () => {
  expect(fixed(0.1)).toBe(100_000)
  expect(fixed(1.5)).toBe(1_500_000)
  expect(percent(20)).toBe(200_000)
  expect(percent(0.5)).toBe(5_000)
  expect(percent(-20)).toBe(-200_000)
  expect(toNumber(1_500_000)).toBe(1.5)
})

test('roundDiv rounds halves away from zero', () => {
  expect(roundDiv(5, 2)).toBe(3)
  expect(roundDiv(-5, 2)).toBe(-3)
  expect(roundDiv(2_000_000, 30)).toBe(66_667)
  expect(roundDiv(1_137_500_000, 12_000_000)).toBe(95)
  expect(roundDiv(7, 7)).toBe(1)
  expect(roundDiv(0, 7)).toBe(0)
})

test('mul multiplies two Fixed values', () => {
  expect(mul(fixed(1.5), percent(20))).toBe(300_000)
  expect(mul(66_667, percent(20))).toBe(13_333)
  expect(mul(-fixed(2), percent(50))).toBe(-fixed(1))
})

test('a product past 2^53 is a RangeError, not a silent wrong number', () => {
  expect(() => mul(2 ** 40, 2 ** 20)).toThrow(RangeError)
  expect(() => roundDiv(2 ** 54, 3)).toThrow(RangeError)
  expect(() => roundDiv(10, 0)).toThrow(RangeError)
  expect(() => roundDiv(10, 1.5)).toThrow(RangeError)
})

test('ratio divides two amounts into a Fixed share, exactly even when the amounts are huge', () => {
  expect(ratio(fixed(1), fixed(3))).toBe(333_333)
  expect(ratio(fixed(2), fixed(3))).toBe(666_667)
  expect(ratio(-fixed(1), fixed(8))).toBe(-125_000)
  expect(ratio(fixed(6_000), fixed(8_000))).toBe(750_000)
  // Past 2^53 once times ONE: still rounded exactly, halves away from zero.
  expect(ratio(fixed(5_000_000) + 4_999_999, fixed(10_000_000))).toBe(500_000)
  expect(ratio(fixed(5_000_000) + 5_000_000, fixed(10_000_000))).toBe(500_001)
  expect(ratio(-(fixed(5_000_000) + 5_000_000), fixed(10_000_000))).toBe(-500_001)
})

test('mulWide multiplies exactly past 2^53 and throws only when the result itself is too large', () => {
  expect(mulWide(fixed(1.5), percent(20))).toBe(mul(fixed(1.5), percent(20)))
  expect(mulWide(-fixed(1.5), percent(-20))).toBe(mul(-fixed(1.5), percent(-20)))
  expect(mulWide(2 ** 40, 2 ** 20)).toBe(Number((2n ** 60n * 2n + 1_000_000n) / 2_000_000n))
  expect(mulWide(-(2 ** 40), 2 ** 20)).toBe(-Number((2n ** 60n * 2n + 1_000_000n) / 2_000_000n))
  expect(mulWide(fixed(6_000), fixed(1.25))).toBe(fixed(7_500))
  expect(() => mulWide(2 ** 52, 2 ** 52)).toThrow(RangeError)
})
