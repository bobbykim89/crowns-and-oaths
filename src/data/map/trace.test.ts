import { expect, test } from 'vitest'
import { ringArea } from './geometry'
import { traceProvinces, type Traced } from './trace'

/** A label grid from rows of digits, e.g. ['1122', '1122']. */
function grid(rows: readonly string[]) {
  const height = rows.length
  const width = rows[0]!.length
  const labels = new Uint16Array(width * height)
  let count = 0
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      labels[y * width + x] = Number(c)
      count = Math.max(count, Number(c))
    }),
  )
  return { labels, width, height, count }
}

const trace = (rows: readonly string[]): Traced => {
  const g = grid(rows)
  return traceProvinces(g.labels, g.width, g.height, g.count)
}

/** The area each label covers: its outer rings minus its holes. */
const area = (t: Traced, label: number) =>
  t.provinces[label - 1]!.pieces.reduce(
    (sum, p) => sum + ringArea(p.outer) + p.holes.reduce((h, r) => h + ringArea(r), 0),
    0,
  )

test('two provinces share one identical border', () => {
  const t = trace(['1122', '1122'])
  const onSeam = (label: number) =>
    t.provinces[label - 1]!.pieces[0]!.outer.filter(([x]) => x === 2).map((p) => p.join(','))
  expect(onSeam(1).sort()).toEqual(onSeam(2).sort())
  expect(onSeam(1).sort()).toEqual(['2,0', '2,2'])
  const seams = t.borders.filter((line) => line.every(([x]) => x === 2))
  expect(seams).toHaveLength(1)
  expect(area(t, 1)).toBe(4)
  expect(area(t, 2)).toBe(4)
})

test('an island is a second piece', () => {
  const t = trace(['1112222111', '1112222111', '1112222111'])
  expect(t.provinces[0]!.pieces).toHaveLength(2)
  expect(t.provinces[1]!.pieces).toHaveLength(1)
  expect(area(t, 1)).toBe(18)
})

test('a lake is a hole', () => {
  const t = trace(['111111', '111111', '112211', '112211', '111111', '111111'])
  const land = t.provinces[0]!
  expect(land.pieces).toHaveLength(1)
  expect(land.pieces[0]!.holes).toHaveLength(1)
  expect(ringArea(land.pieces[0]!.holes[0]!)).toBe(-4)
  expect(area(t, 1)).toBe(32)
  expect(t.provinces[1]!.pieces[0]!.holes).toHaveLength(0)
  expect(land.neighbors).toEqual([2])
  expect(t.provinces[1]!.neighbors).toEqual([1])
})

test('an island inside its own lake is its own piece', () => {
  const rows = [
    '111111111111',
    '111111111111',
    '112222222211',
    '112222222211',
    '112211112211',
    '112211112211',
    '112211112211',
    '112211112211',
    '112222222211',
    '112222222211',
    '111111111111',
    '111111111111',
  ]
  const t = trace(rows)
  const pieces = t.provinces[0]!.pieces
  expect(pieces).toHaveLength(2)
  expect(pieces.map((p) => p.holes.length).sort()).toEqual([0, 1])
  expect(area(t, 1)).toBe(144 - 48)
  expect(t.provinces[1]!.pieces[0]!.holes).toHaveLength(1)
})

test('provinces touching the image edge close along it', () => {
  const t = trace(['1122', '1133', '4433'])
  const total = [1, 2, 3, 4].reduce((sum, label) => sum + area(t, label), 0)
  expect(total).toBe(12)
  for (const p of t.provinces) {
    for (const piece of p.pieces) expect(ringArea(piece.outer)).toBeGreaterThan(0)
  }
})

test('diagonal contact is not a neighbor and breaks no ring', () => {
  const t = trace(['12', '23'])
  expect(t.provinces[0]!.neighbors).toEqual([2])
  expect(t.provinces[2]!.neighbors).toEqual([2])
  expect(t.provinces[1]!.pieces).toHaveLength(2)
  expect([1, 2, 3].map((label) => area(t, label))).toEqual([1, 2, 1])
})

test('a checkerboard splits each label into its separate pixels', () => {
  const t = trace(['12', '21'])
  expect(t.provinces[0]!.pieces).toHaveLength(2)
  expect(t.provinces[1]!.pieces).toHaveLength(2)
  expect(area(t, 1)).toBe(2)
})

test('pixel counts and stray pieces', () => {
  const t = trace(['111111', '112221', '111111', '111111'])
  expect(t.provinces.map((p) => p.pixelCount)).toEqual([21, 3])
  expect(t.stray).toEqual([{ label: 2, x: 2, y: 1, pixels: 3 }])
})

/** A 4096 x 2048 grid of about 350 irregular provinces: each pixel takes its nearest jittered grid site. */
function bigGrid() {
  const width = 4096
  const height = 2048
  const cols = 25
  const rows = 14
  const cellW = width / cols
  const cellH = height / rows
  let seed = 7
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
  const sites = Array.from({ length: cols * rows }, (_, i) => ({
    x: ((i % cols) + 0.15 + 0.7 * random()) * cellW,
    y: (Math.floor(i / cols) + 0.15 + 0.7 * random()) * cellH,
  }))
  const labels = new Uint16Array(width * height)
  for (let y = 0; y < height; y++) {
    const r = Math.floor(y / cellH)
    for (let x = 0; x < width; x++) {
      const c = Math.floor(x / cellW)
      let best = 0
      let bestD = Infinity
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr
          const cc = c + dc
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue
          const s = sites[rr * cols + cc]!
          const d = (s.x - x - 0.5) ** 2 + (s.y - y - 0.5) ** 2
          if (d < bestD) {
            bestD = d
            best = rr * cols + cc + 1
          }
        }
      }
      labels[y * width + x] = best
    }
  }
  return { labels, width, height, count: cols * rows }
}

test('a 4096 x 2048 image of about 350 provinces traces within 5 s', () => {
  const g = bigGrid()
  const started = performance.now()
  const t = traceProvinces(g.labels, g.width, g.height, g.count)
  const seconds = (performance.now() - started) / 1000
  expect(t.provinces).toHaveLength(350)
  expect(t.provinces.every((p) => p.pieces.length === 1)).toBe(true)
  expect(seconds).toBeLessThan(5)
}, 30_000)

test('a lake 1 pixel wide keeps a drawable outline', () => {
  const t = trace(['11111111111111', '11111111111111', '11222222222211', '11111111111111'])
  const lake = t.provinces[1]!
  expect(lake.pieces).toHaveLength(1)
  expect(ringArea(lake.pieces[0]!.outer)).toBeGreaterThan(0)
  expect(t.provinces[0]!.pieces[0]!.holes).toHaveLength(1)
})

test('a strip 1 pixel wide between two provinces keeps a drawable outline', () => {
  const t = trace(['1111111111111', '1122222222211', '3333333333333'])
  const strip = t.provinces[1]!
  expect(strip.pieces).toHaveLength(1)
  expect(ringArea(strip.pieces[0]!.outer)).toBeGreaterThan(0)
})

/** Pairs of border segments that cross or overlap anywhere except at a point both segments end on. */
function crossings(borders: Traced['borders']): string[] {
  type Seg = {
    a: readonly [number, number]
    b: readonly [number, number]
    line: number
    at: number
  }
  const segs: Seg[] = []
  borders.forEach((line, n) => {
    for (let i = 0; i + 1 < line.length; i++)
      segs.push({ a: line[i]!, b: line[i + 1]!, line: n, at: i })
  })
  const same = (p: readonly number[], q: readonly number[]) => p[0] === q[0] && p[1] === q[1]
  const cross = (o: readonly number[], p: readonly number[], q: readonly number[]) =>
    (p[0]! - o[0]!) * (q[1]! - o[1]!) - (p[1]! - o[1]!) * (q[0]! - o[0]!)
  const onSegment = (p: readonly number[], a: readonly number[], b: readonly number[]) =>
    cross(a, b, p) === 0 &&
    Math.min(a[0]!, b[0]!) <= p[0]! &&
    p[0]! <= Math.max(a[0]!, b[0]!) &&
    Math.min(a[1]!, b[1]!) <= p[1]! &&
    p[1]! <= Math.max(a[1]!, b[1]!)
  const found: string[] = []
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i]!
      const t = segs[j]!
      const shared = [s.a, s.b].filter((p) => same(p, t.a) || same(p, t.b))
      const d1 = cross(t.a, t.b, s.a)
      const d2 = cross(t.a, t.b, s.b)
      const d3 = cross(s.a, s.b, t.a)
      const d4 = cross(s.a, s.b, t.b)
      const proper =
        ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
      // Any endpoint of one lying on the other, other than a point they share as endpoints, is a touch.
      const touches = [
        ...[s.a, s.b].filter((p) => onSegment(p, t.a, t.b) && !shared.some((q) => same(q, p))),
        ...[t.a, t.b].filter((p) => onSegment(p, s.a, s.b) && !shared.some((q) => same(q, p))),
      ]
      const overlap =
        shared.length === 1 &&
        cross(s.a, s.b, t.a) === 0 &&
        cross(s.a, s.b, t.b) === 0 &&
        ((onSegment(s.a, t.a, t.b) && onSegment(s.b, t.a, t.b)) ||
          (onSegment(t.a, s.a, s.b) && onSegment(t.b, s.a, s.b)))
      if (proper || touches.length > 0 || overlap || shared.length === 2) {
        found.push(`${s.line}:${s.at} ${s.a}->${s.b} × ${t.line}:${t.at} ${t.a}->${t.b}`)
      }
    }
  }
  return found
}

test('simplified borders never cross or overlap near a narrow junction', () => {
  const t = trace([
    '11111111111111',
    '12222222221111',
    '12222222221111',
    '12222223323331',
    '12222332333331',
    '11333322211131',
    '13333321211111',
    '11111221111111',
    '11111111111111',
  ])
  expect(crossings(t.borders)).toEqual([])
})

test('borders never cross on random grids', () => {
  let seed = 11
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
  for (let round = 0; round < 150; round++) {
    const width = 8 + Math.floor(random() * 12)
    const height = 6 + Math.floor(random() * 8)
    const sites = Array.from({ length: 3 + Math.floor(random() * 5) }, () => [
      random() * width,
      random() * height,
    ])
    const rows = Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => {
        let best = 0
        sites.forEach(([sx, sy], i) => {
          const [bx, by] = sites[best]!
          if ((sx! - x) ** 2 + (sy! - y) ** 2 + random() * 6 < (bx! - x) ** 2 + (by! - y) ** 2)
            best = i
        })
        return String(best + 1)
      }).join(''),
    )
    expect(crossings(trace(rows).borders), rows.join('/')).toEqual([])
  }
})
