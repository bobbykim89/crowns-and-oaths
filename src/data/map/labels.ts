/** A color in the image that no province uses: its first pixel in row order and how many pixels have it. */
export interface UnknownColor {
  color: number
  x: number
  y: number
  pixels: number
}

/**
 * Gives each pixel its province's number, from a map of colors to numbers (from 1). A pixel whose color no
 * province uses gets 0 and is reported once per color.
 */
export function labelPixels(
  pixels: Uint32Array,
  width: number,
  numbers: ReadonlyMap<number, number>,
): { labels: Uint16Array; unknown: UnknownColor[] } {
  const labels = new Uint16Array(pixels.length)
  const unknown = new Map<number, UnknownColor>()
  let previousColor = -1
  let previousLabel = 0
  for (let i = 0; i < pixels.length; i++) {
    const color = pixels[i]!
    // Neighboring pixels are usually the same province, so remember the last lookup.
    if (color !== previousColor) {
      previousColor = color
      previousLabel = numbers.get(color) ?? 0
    }
    labels[i] = previousLabel
    if (previousLabel === 0) {
      const seen = unknown.get(color)
      if (seen) seen.pixels++
      else unknown.set(color, { color, x: i % width, y: Math.floor(i / width), pixels: 1 })
    }
  }
  return { labels, unknown: [...unknown.values()] }
}
