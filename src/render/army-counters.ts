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

/** A battle's marker: as high as a counter, square-ish, between the two sides' counters. */
export const BATTLE_MARK_WIDTH = 22
/** A fleet's counter: "⚓ 12" needs less room than an army's soldiers. */
export const FLEET_COUNTER_WIDTH = 44

/** An army at sea: room for the ship drawn after its soldiers. */
export const AT_SEA_COUNTER_WIDTH = 78

/** The width each kind of counter takes in its place's row. */
export function counterWidth<
  C extends { kind: 'army' | 'battle' | 'fleet' | 'navalBattle'; atSea?: boolean },
>(c: C): number {
  if (c.kind === 'army') return c.atSea ? AT_SEA_COUNTER_WIDTH : COUNTER_WIDTH
  if (c.kind === 'fleet') return FLEET_COUNTER_WIDTH
  return BATTLE_MARK_WIDTH
}

export interface CounterBox {
  /** The army's or the battle's ID. */
  id: string
  x: number
  y: number
  width: number
  height: number
}

/**
 * Each item's screen rectangle (in map-view pixels): items at one point (one province's centre) side by
 * side, in the order given, the row centred on that point by the sum of their widths and the gaps.
 */
export function counterLayout(
  items: readonly { id: string; at: Point; width: number }[],
  camera: Camera,
): CounterBox[] {
  const rows = new Map<string, number>()
  for (const c of items) {
    const key = `${c.at.x},${c.at.y}`
    const width = rows.get(key)
    rows.set(key, width === undefined ? c.width : width + COUNTER_GAP + c.width)
  }
  const placed = new Map<string, number>()
  return items.map((c) => {
    const key = `${c.at.x},${c.at.y}`
    const offset = placed.get(key) ?? 0
    placed.set(key, offset + c.width + COUNTER_GAP)
    const centre = worldToScreen(camera, c.at.x, c.at.y)
    return {
      id: c.id,
      x: centre.x - rows.get(key)! / 2 + offset,
      y: centre.y - COUNTER_HEIGHT / 2,
      width: c.width,
      height: COUNTER_HEIGHT,
    }
  })
}

/** The army or battle whose box covers (x, y), in map-view pixels; the last drawn wins. Null for none. */
export function counterAt(layout: readonly CounterBox[], x: number, y: number): string | null {
  for (let i = layout.length - 1; i >= 0; i--) {
    const c = layout[i]!
    if (x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height) return c.id
  }
  return null
}
