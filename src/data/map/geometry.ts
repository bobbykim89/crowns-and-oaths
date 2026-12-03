// Plain geometry on rings: closed outlines given as [x, y] points, the first point not repeated at the end.

type RingLike = readonly (readonly [number, number])[]

/**
 * Even-odd ray casting with half-open edges: a point on an edge shared by two rings is inside exactly one
 * of them. Each edge is evaluated from its lower end, so both rings sharing it compute the same crossing.
 */
export function pointInRing(x: number, y: number, ring: RingLike): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[i]!
    const q = ring[j]!
    const [a, b] = p[1] < q[1] ? [p, q] : [q, p]
    // The edge spans y if y is in [a.y, b.y). Horizontal edges span nothing.
    if (y < a[1] || y >= b[1]) continue
    const crossX = a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])
    if (x < crossX) inside = !inside
  }
  return inside
}

/**
 * The signed area of a ring. With y pointing down the screen, a ring that goes right along its top edge,
 * down its right side and back has positive area; the same ring the other way round has negative area.
 */
export function ringArea(ring: RingLike): number {
  let twice = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    twice += ring[j]![0] * ring[i]![1] - ring[i]![0] * ring[j]![1]
  }
  return twice / 2
}

/** The area-weighted center of a simple ring, in either winding order. */
export function ringCentroid(ring: RingLike): { x: number; y: number } {
  let twiceArea = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j]!
    const [x1, y1] = ring[i]!
    const cross = x0 * y1 - x1 * y0
    twiceArea += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }
  return { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea) }
}
