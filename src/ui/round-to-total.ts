// A tooltip's lines and its total are each rounded for display; rounded alone, the lines could add up to
// something other than the total shown. These round so they always do.

/** Rounds each value to `decimals` so the rounded values add up to the rounded total (largest remainder). */
export function roundToTotal(values: readonly number[], decimals: number): number[] {
  const scale = 10 ** decimals
  // In whole display units, trimmed of float noise such as 0.29 * 100 = 28.999999999999996.
  const units = values.map((v) => Math.round(v * scale * 1e6) / 1e6)
  const sum = units.reduce((a, b) => a + b, 0)
  const total = Math.sign(sum) * Math.round(Math.abs(sum))
  const floors = units.map(Math.floor)
  let left = total - floors.reduce((a, b) => a + b, 0)
  const order = units
    .map((_, i) => i)
    .sort((a, b) => units[b]! - floors[b]! - (units[a]! - floors[a]!) || a - b)
  for (const i of order) {
    if (left <= 0) break
    floors[i]!++
    left--
  }
  return floors.map((f) => f / scale + 0)
}
