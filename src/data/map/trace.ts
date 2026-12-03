import { pointInRing, ringArea } from './geometry'

// Turns a grid of province labels into outlines. Every border between two labels (or a label and the image
// edge) is traced once along the pixel edges, simplified once, and shared by both sides, so neighbors meet
// exactly at any zoom. Outlines are then assembled per label from those shared borders.
//
// Coordinates: pixel (x, y) covers the square [x, x + 1] × [y, y + 1]; outlines run along the lattice of
// pixel corners. Label 0 stands for "outside the image" and is never assembled.

export type Point = readonly [number, number]
/** A closed outline; the first point isn't repeated at the end. */
export type Ring = readonly Point[]
/** One connected part of a province: its outline and the holes in it (lakes, enclaves). */
export interface Piece {
  /** Positive area (see ringArea). */
  outer: Ring
  /** Negative area. */
  holes: readonly Ring[]
}
export interface TracedProvince {
  pieces: readonly Piece[]
  /** Labels this one shares a border with; diagonal contact doesn't count. */
  neighbors: readonly number[]
  pixelCount: number
}
/** A connected piece of a label too small to be meant, usually anti-aliasing. */
export interface StrayPiece {
  label: number
  /** Its first pixel in row order. */
  x: number
  y: number
  pixels: number
}
export interface Traced {
  /** Index = label - 1. */
  provinces: readonly TracedProvince[]
  /** Every border, traced and simplified once, as open polylines (closed loops repeat their first point). */
  borders: readonly Ring[]
  stray: readonly StrayPiece[]
}

/** Connected pieces smaller than this are reported as stray. */
export const MIN_PIECE_PIXELS = 8
/** How far, in pixels, a simplified border may stray from the pixel edges it follows. */
const TOLERANCE = 1

// Directions out of a lattice point, as bits.
const UP = 1
const RIGHT = 2
const DOWN = 4
const LEFT = 8
const DIRECTIONS = [UP, RIGHT, DOWN, LEFT] as const
const OPPOSITE: Record<number, number> = { [UP]: DOWN, [RIGHT]: LEFT, [DOWN]: UP, [LEFT]: RIGHT }
const STEP: Record<number, readonly [number, number]> = {
  [UP]: [0, -1],
  [RIGHT]: [1, 0],
  [DOWN]: [0, 1],
  [LEFT]: [-1, 0],
}

/** A border between two labels, before it's given to either side. */
interface Chain {
  /** Lattice points, flat [x0, y0, x1, y1, …]. */
  points: number[]
  /** The label that walks this chain forwards (it lies on its outline's inside); and the other one. */
  forward: number
  back: number
  /** The pixel beside the first and last edge on each side, to join chains at a corner shared diagonally. */
  forwardFirstPixel: number
  forwardLastPixel: number
  backFirstPixel: number
  backLastPixel: number
}

/** One label's view of a chain, oriented so the label is inside. */
interface Side {
  points: Ring
  startKey: number
  endKey: number
  /** The label's pixel beside the first edge and beside the last edge. */
  startPixel: number
  endPixel: number
  used: boolean
}

export function traceProvinces(
  labels: Uint16Array,
  width: number,
  height: number,
  count: number,
): Traced {
  const W1 = width + 1
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : labels[y * width + x]!
  const pixel = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x

  // The label whose outline this directed edge belongs to (it lies inside, on the outline's positive side),
  // the label on the other side, and their pixels.
  const forwardPixel = (x: number, y: number, dir: number): [number, number] =>
    dir === RIGHT ? [x, y] : dir === LEFT ? [x - 1, y - 1] : dir === DOWN ? [x - 1, y] : [x, y - 1]
  const backPixel = (x: number, y: number, dir: number): [number, number] =>
    dir === RIGHT ? [x, y - 1] : dir === LEFT ? [x - 1, y] : dir === DOWN ? [x, y] : [x - 1, y - 1]
  const forwardLabel = (x: number, y: number, dir: number) => at(...forwardPixel(x, y, dir))
  const backLabel = (x: number, y: number, dir: number) => at(...backPixel(x, y, dir))

  // 1. Boundary edges, as direction bits on each lattice point.
  const mask = new Uint8Array(W1 * (height + 1))
  for (let y = 0; y < height; y++) {
    for (let x = 0; x <= width; x++) {
      if (at(x - 1, y) !== at(x, y)) {
        mask[y * W1 + x]! |= DOWN
        mask[(y + 1) * W1 + x]! |= UP
      }
    }
  }
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x < width; x++) {
      if (at(x, y - 1) !== at(x, y)) {
        mask[y * W1 + x]! |= RIGHT
        mask[y * W1 + x + 1]! |= LEFT
      }
    }
  }

  const pairOf = (x: number, y: number, dir: number) => {
    const a = forwardLabel(x, y, dir)
    const b = backLabel(x, y, dir)
    return a < b ? a * 65536 + b : b * 65536 + a
  }

  // 2. Nodes: where three or more sides meet, where labels touch diagonally, where the pair of labels
  // changes, and at the image corners.
  const isNode = (x: number, y: number) => {
    const m = mask[y * W1 + x]!
    if (m === 0) return false
    // Image corners stay fixed, so simplifying can't cut a corner off the map.
    if ((x === 0 || x === width) && (y === 0 || y === height)) return true
    if (m !== (UP | DOWN) && m !== (LEFT | RIGHT) && bitCount(m) !== 2) return true
    const [d1, d2] = DIRECTIONS.filter((d) => m & d) as [number, number]
    return pairOf(x, y, d1) !== pairOf(x, y, d2)
  }

  // 3. Chains, from node to node; then loops that have no node.
  const hSeen = new Uint8Array(width * (height + 1))
  const vSeen = new Uint8Array(W1 * height)
  const seen = (x: number, y: number, dir: number): [Uint8Array, number] =>
    dir === RIGHT
      ? [hSeen, y * width + x]
      : dir === LEFT
        ? [hSeen, y * width + x - 1]
        : dir === DOWN
          ? [vSeen, y * W1 + x]
          : [vSeen, (y - 1) * W1 + x]

  const chains: Chain[] = []
  const walk = (sx: number, sy: number, firstDir: number) => {
    const points = [sx, sy]
    let x = sx
    let y = sy
    let dir = firstDir
    const [fx, fy] = forwardPixel(sx, sy, firstDir)
    const [bx, by] = backPixel(sx, sy, firstDir)
    const chain: Chain = {
      points,
      forward: forwardLabel(sx, sy, firstDir),
      back: backLabel(sx, sy, firstDir),
      forwardFirstPixel: pixel(fx, fy),
      backLastPixel: pixel(bx, by),
      forwardLastPixel: -1,
      backFirstPixel: -1,
    }
    for (;;) {
      const [arr, i] = seen(x, y, dir)
      arr[i] = 1
      const [lfx, lfy] = forwardPixel(x, y, dir)
      const [lbx, lby] = backPixel(x, y, dir)
      chain.forwardLastPixel = pixel(lfx, lfy)
      chain.backFirstPixel = pixel(lbx, lby)
      x += STEP[dir]![0]
      y += STEP[dir]![1]
      points.push(x, y)
      if ((x === sx && y === sy) || isNode(x, y)) break
      dir = mask[y * W1 + x]! & ~OPPOSITE[dir]!
    }
    chains.push(chain)
  }

  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      if (!isNode(x, y)) continue
      for (const dir of DIRECTIONS) {
        if (!(mask[y * W1 + x]! & dir)) continue
        const [arr, i] = seen(x, y, dir)
        if (!arr[i]) walk(x, y, dir)
      }
    }
  }
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const m = mask[y * W1 + x]!
      for (const dir of DIRECTIONS) {
        if (!(m & dir)) continue
        const [arr, i] = seen(x, y, dir)
        if (!arr[i]) walk(x, y, dir)
      }
    }
  }

  // 4. Simplify each chain once. Where simplified borders would cross, touch or overlap (near a narrow
  // junction), those borders keep their exact pixel-edge paths instead, which never cross.
  const lines = untangle(chains.map((c) => toPoints(c.points)))

  // 5. Give each label its side of every chain.
  const borders: Ring[] = []
  const sides = new Map<number, Side[]>()
  const neighbors = Array.from({ length: count }, () => new Set<number>())
  const addSide = (label: number, side: Omit<Side, 'used'>) => {
    if (label === 0) return
    let list = sides.get(label)
    if (!list) sides.set(label, (list = []))
    list.push({ ...side, used: false })
  }
  chains.forEach((chain, index) => {
    const line = lines[index]!
    borders.push(line)
    const n = chain.points.length
    const startKey = chain.points[1]! * W1 + chain.points[0]!
    const endKey = chain.points[n - 1]! * W1 + chain.points[n - 2]!
    addSide(chain.forward, {
      points: line,
      startKey,
      endKey,
      startPixel: chain.forwardFirstPixel,
      endPixel: chain.forwardLastPixel,
    })
    addSide(chain.back, {
      points: [...line].reverse(),
      startKey: endKey,
      endKey: startKey,
      startPixel: chain.backFirstPixel,
      endPixel: chain.backLastPixel,
    })
    if (chain.forward !== 0 && chain.back !== 0) {
      neighbors[chain.forward - 1]?.add(chain.back)
      neighbors[chain.back - 1]?.add(chain.forward)
    }
  })

  // 6. Pixel counts and stray pieces.
  const { pixelCounts, stray } = countPieces(labels, width, height, count)

  const provinces: TracedProvince[] = []
  for (let label = 1; label <= count; label++) {
    provinces.push({
      pieces: assemble(sides.get(label) ?? []),
      neighbors: [...neighbors[label - 1]!].sort((a, b) => a - b),
      pixelCount: pixelCounts[label]!,
    })
  }
  return { provinces, borders, stray }
}

function bitCount(m: number): number {
  return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1)
}

/** Joins one label's sides into closed rings, then gives each hole to the smallest outer ring holding it. */
function assemble(sides: Side[]): Piece[] {
  const byStart = new Map<number, Side[]>()
  for (const side of sides) {
    let list = byStart.get(side.startKey)
    if (!list) byStart.set(side.startKey, (list = []))
    list.push(side)
  }
  // Where the label touches itself diagonally, two of its sides start at the same corner; the one that
  // continues along the same pixel is the right one.
  const next = (from: Side, first: Side): Side | undefined => {
    const options = (byStart.get(from.endKey) ?? []).filter((s) => !s.used || s === first)
    if (options.length <= 1) return options[0]
    return options.find((s) => s.startPixel === from.endPixel) ?? options[0]
  }

  const rings: Point[][] = []
  for (const first of sides) {
    if (first.used) continue
    first.used = true
    const ring: Point[] = first.points.slice(0, -1)
    let current = first
    for (;;) {
      const following = next(current, first)
      if (!following || following === first) break
      following.used = true
      ring.push(...following.points.slice(0, -1))
      current = following
    }
    rings.push(ring)
  }

  const outers = rings
    .filter((r) => ringArea(r) > 0)
    .sort((a, b) => ringArea(a) - ringArea(b))
    .map((outer) => ({ outer, holes: [] as Ring[] }))
  for (const hole of rings.filter((r) => ringArea(r) < 0)) {
    const [hx, hy] = hole[0]!
    // A hole's corner may sit on its outer ring's edge, so test just inside the hole's first edge too.
    const [nx, ny] = hole[1] ?? hole[0]!
    const px = (hx + nx) / 2
    const py = (hy + ny) / 2
    const holder =
      outers.find((o) => pointInRing(px, py, o.outer)) ??
      outers.find((o) => pointInRing(hx, hy, o.outer))
    holder?.holes.push(hole)
  }
  return outers
}

function toPoints(flat: readonly number[]): Point[] {
  return Array.from(
    { length: flat.length / 2 },
    (_, i) => [flat[2 * i]!, flat[2 * i + 1]!] as const,
  )
}

/**
 * Simplifies every line, then puts back the exact path of any line whose simplified form crosses, touches
 * or overlaps another line or itself, until none do. Exact pixel-edge paths meet only at their end points,
 * so this always ends.
 */
function untangle(exact: readonly Point[][]): Point[][] {
  const lines = exact.map(simplify)
  for (;;) {
    const tangled = tangledLines(lines)
    if (tangled.size === 0) return lines
    for (const i of tangled) lines[i] = [...exact[i]!]
  }
}

interface Segment {
  a: Point
  b: Point
  line: number
  index: number
}

/** The lines with a segment that meets another segment anywhere but at an end point they share. */
function tangledLines(lines: readonly Point[][]): Set<number> {
  const CELL = 32
  const cells = new Map<number, Segment[]>()
  const tangled = new Set<number>()
  lines.forEach((line, n) => {
    for (let i = 0; i + 1 < line.length; i++) {
      const seg: Segment = { a: line[i]!, b: line[i + 1]!, line: n, index: i }
      const x0 = Math.floor(Math.min(seg.a[0], seg.b[0]) / CELL)
      const x1 = Math.floor(Math.max(seg.a[0], seg.b[0]) / CELL)
      const y0 = Math.floor(Math.min(seg.a[1], seg.b[1]) / CELL)
      const y1 = Math.floor(Math.max(seg.a[1], seg.b[1]) / CELL)
      const checked = new Set<Segment>()
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const key = cy * 100_000 + cx
          let list = cells.get(key)
          if (!list) cells.set(key, (list = []))
          for (const other of list) {
            if (checked.has(other)) continue
            checked.add(other)
            if (segmentsTangle(seg, other, lines)) {
              tangled.add(seg.line)
              tangled.add(other.line)
            }
          }
          list.push(seg)
        }
      }
    }
  })
  return tangled
}

const samePoint = (p: Point, q: Point) => p[0] === q[0] && p[1] === q[1]
/** Twice the signed area of the triangle o, p, q: zero when the three points are in line. */
const turn = (o: Point, p: Point, q: Point) =>
  (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
const onSegment = (p: Point, a: Point, b: Point) =>
  turn(a, b, p) === 0 &&
  Math.min(a[0], b[0]) <= p[0] &&
  p[0] <= Math.max(a[0], b[0]) &&
  Math.min(a[1], b[1]) <= p[1] &&
  p[1] <= Math.max(a[1], b[1])

/** Whether two segments meet anywhere other than one end point they share. Points are whole numbers. */
function segmentsTangle(s: Segment, t: Segment, lines: readonly Point[][]): boolean {
  const shared = [s.a, s.b].filter((p) => samePoint(p, t.a) || samePoint(p, t.b))
  if (shared.length === 2) return true
  if (s.line === t.line) {
    // Neighbouring segments of one line share their joint by design, as do a closed line's first and last
    // segments. They still mustn't fold back along each other.
    const line = lines[s.line]!
    const closed = samePoint(line[0]!, line.at(-1)!)
    const gap = Math.abs(s.index - t.index)
    if (gap === 1 || (closed && gap === line.length - 2)) {
      const joint = shared[0]!
      const sFar = samePoint(s.a, joint) ? s.b : s.a
      const tFar = samePoint(t.a, joint) ? t.b : t.a
      const sameWay =
        (sFar[0] - joint[0]) * (tFar[0] - joint[0]) + (sFar[1] - joint[1]) * (tFar[1] - joint[1]) >
        0
      return turn(joint, sFar, tFar) === 0 && sameWay
    }
  }
  const d1 = turn(t.a, t.b, s.a)
  const d2 = turn(t.a, t.b, s.b)
  const d3 = turn(s.a, s.b, t.a)
  const d4 = turn(s.a, s.b, t.b)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true
  }
  // An end point of one lying on the other, other than the shared one, is a touch or an overlap.
  const isShared = (p: Point) => shared.some((q) => samePoint(q, p))
  return (
    [s.a, s.b].some((p) => !isShared(p) && onSegment(p, t.a, t.b)) ||
    [t.a, t.b].some((p) => !isShared(p) && onSegment(p, s.a, s.b))
  )
}

/** Douglas-Peucker on a list of points, keeping both ends. A closed loop is split at its farthest point. */
function simplify(pts: readonly Point[]): Point[] {
  const n = pts.length
  const closed = n > 2 && pts[0]![0] === pts[n - 1]![0] && pts[0]![1] === pts[n - 1]![1]
  if (!closed) return douglasPeucker(pts)
  let far = 1
  let best = -1
  for (let i = 1; i < n - 1; i++) {
    const d = (pts[i]![0] - pts[0]![0]) ** 2 + (pts[i]![1] - pts[0]![1]) ** 2
    if (d > best) {
      best = d
      far = i
    }
  }
  const a = douglasPeucker(pts.slice(0, far + 1))
  const b = douglasPeucker(pts.slice(far))
  return [...a, ...b.slice(1)]
}

function douglasPeucker(pts: readonly Point[]): Point[] {
  if (pts.length <= 2) return [...pts]
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  // The first split always keeps the farthest point, however close, unless the line is exactly straight:
  // otherwise a border one pixel from its chord would flatten to a line, and a province one pixel thick
  // whose outline is made of such borders would collapse to nothing.
  let first = true
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()!
    const [ax, ay] = pts[lo]!
    const [bx, by] = pts[hi]!
    const dx = bx - ax
    const dy = by - ay
    const length = Math.hypot(dx, dy)
    let far = -1
    let farDistance = first ? 0 : TOLERANCE
    first = false
    for (let i = lo + 1; i < hi; i++) {
      const [px, py] = pts[i]!
      const d =
        length === 0
          ? Math.hypot(px - ax, py - ay)
          : Math.abs(dy * px - dx * py + bx * ay - by * ax) / length
      if (d > farDistance) {
        farDistance = d
        far = i
      }
    }
    if (far >= 0) {
      keep[far] = 1
      stack.push([lo, far], [far, hi])
    }
  }
  return pts.filter((_, i) => keep[i])
}

/** Pixels per label, and each label's 4-connected pieces smaller than MIN_PIECE_PIXELS. */
function countPieces(labels: Uint16Array, width: number, height: number, count: number) {
  const pixelCounts = new Uint32Array(count + 1)
  const stray: StrayPiece[] = []
  const seen = new Uint8Array(width * height)
  const stack = new Int32Array(width * height)
  for (let start = 0; start < labels.length; start++) {
    if (seen[start]) continue
    const label = labels[start]!
    let top = 0
    let size = 0
    stack[top++] = start
    seen[start] = 1
    while (top > 0) {
      const i = stack[--top]!
      size++
      const x = i % width
      if (x > 0 && !seen[i - 1] && labels[i - 1] === label) {
        seen[i - 1] = 1
        stack[top++] = i - 1
      }
      if (x < width - 1 && !seen[i + 1] && labels[i + 1] === label) {
        seen[i + 1] = 1
        stack[top++] = i + 1
      }
      if (i >= width && !seen[i - width] && labels[i - width] === label) {
        seen[i - width] = 1
        stack[top++] = i - width
      }
      if (i + width < labels.length && !seen[i + width] && labels[i + width] === label) {
        seen[i + width] = 1
        stack[top++] = i + width
      }
    }
    pixelCounts[label] = pixelCounts[label]! + size
    if (size < MIN_PIECE_PIXELS) {
      stray.push({ label, x: start % width, y: Math.floor(start / width), pixels: size })
    }
  }
  return { pixelCounts, stray }
}
