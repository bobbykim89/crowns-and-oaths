import { worldToScreen, type Camera, type Point } from '../input/camera'

// Army counters on the map: screen-space rectangles that keep their size at every zoom, as the trade lines
// do. The renderer draws them and the map view hit-tests clicks against the same layout.

/** A counter's box in screen pixels: 60 wide for "100,000" soldiers; the plate 18 high, the morale bar under it 4. */
export const COUNTER_WIDTH = 60
export const COUNTER_PLATE = 18
export const COUNTER_BAR = 4
export const COUNTER_HEIGHT = COUNTER_PLATE + COUNTER_BAR
/** Pixels between counters standing in one province. */
export const COUNTER_GAP = 4

export interface CounterBox {
  army: string
  x: number
  y: number
  width: number
  height: number
}

/**
 * Each counter's screen rectangle (in map-view pixels): armies at one point (one province's centre) side by
 * side, in the order given, the row centred on that point.
 */
export function counterLayout(
  counters: readonly { army: string; at: Point }[],
  camera: Camera,
): CounterBox[] {
  const rows = new Map<string, number>()
  for (const c of counters) {
    const key = `${c.at.x},${c.at.y}`
    rows.set(key, (rows.get(key) ?? 0) + 1)
  }
  const placed = new Map<string, number>()
  return counters.map((c) => {
    const key = `${c.at.x},${c.at.y}`
    const count = rows.get(key)!
    const index = placed.get(key) ?? 0
    placed.set(key, index + 1)
    const centre = worldToScreen(camera, c.at.x, c.at.y)
    const rowWidth = count * COUNTER_WIDTH + (count - 1) * COUNTER_GAP
    return {
      army: c.army,
      x: centre.x - rowWidth / 2 + index * (COUNTER_WIDTH + COUNTER_GAP),
      y: centre.y - COUNTER_HEIGHT / 2,
      width: COUNTER_WIDTH,
      height: COUNTER_HEIGHT,
    }
  })
}

/** The army whose counter covers (x, y), in map-view pixels; the last drawn wins. Null for none. */
export function counterAt(layout: readonly CounterBox[], x: number, y: number): string | null {
  for (let i = layout.length - 1; i >= 0; i--) {
    const c = layout[i]!
    if (x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height) return c.army
  }
  return null
}
