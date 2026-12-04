// Game quantities are whole numbers of millionths, so every result is exact and the same on every machine
// (and in a later Rust port). Ratios use the same scale: 20% is 200_000. Each step that divides rounds to the
// nearest millionth, halves away from zero.

/** A quantity in whole millionths: 1.5 gold is 1_500_000. Ratios use the same scale: 20% is 200_000. */
export type Fixed = number

export const ONE: Fixed = 1_000_000

/** For data and tests only: a decimal to the nearest millionth. */
export function fixed(value: number): Fixed {
  return Math.round(value * ONE)
}

/** A percentage as a ratio: percent(20) is 200_000, percent(0.5) is 5_000. */
export function percent(p: number): Fixed {
  return Math.round(p * (ONE / 100))
}

/** numerator / divisor rounded to the nearest whole number, halves away from zero. */
export function roundDiv(numerator: number, divisor: number): number {
  if (!Number.isSafeInteger(divisor) || divisor <= 0) {
    throw new RangeError(`roundDiv: divisor ${divisor} must be a positive whole number`)
  }
  const doubled = 2 * Math.abs(numerator) + divisor
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(doubled)) {
    throw new RangeError(`roundDiv: ${numerator} is too large to divide exactly`)
  }
  // Both operands are exact below 2^53, so the floating-point quotient floors to the true whole quotient.
  const magnitude = Math.floor(doubled / (2 * divisor))
  return numerator < 0 ? -magnitude : magnitude
}

/** a × b, both Fixed, rounded: mul(fixed(1.5), percent(20)) is 300_000. */
export function mul(a: Fixed, b: Fixed): Fixed {
  const product = a * b
  if (!Number.isSafeInteger(product)) {
    throw new RangeError(`mul: ${a} × ${b} is too large to multiply exactly`)
  }
  return roundDiv(product, ONE)
}

/** For display only. */
export function toNumber(f: Fixed): number {
  return f / ONE
}
