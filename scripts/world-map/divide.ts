// Divides the traced world into provinces, from the seed file world.ts, and writes the pack's map, scenario
// and localization files into a folder, plus the review picture and list in docs/design/map-sketch/.
// Run: pnpm exec tsx scripts/world-map/divide.ts <out-dir> [--draft]
// <out-dir> is content/base for real, or a scratch folder (a copy of content/base is made there first).
// --draft names free provinces after their area instead of stopping when a name list runs out.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { encode } from 'fast-png'
import { readPackFiles } from '../../src/app/main/pack-reader'
import { loadContent } from '../../src/data/content/load-content'
import { pointInRing } from '../../src/data/map/geometry'
import { MIN_PIECE_PIXELS } from '../../src/data/map/trace'
import { composeWorld } from './compose'
import { writeReview, type ReviewProvince } from './review'
import { AREAS } from './sheets'
import {
  AREA_PLANS,
  COUNTRIES,
  EASTERN_MUBERK,
  OWNER_ZONES,
  KINGDOMS,
  KUSH_AREAS,
  NOT_RIVERS,
  PINS,
  REGIONS,
  SEA,
  SEALS,
  TERRAIN_ZONES,
  WASTELAND_TERRAIN,
  type Pt,
} from './world'

const outDir = process.argv[2]
if (!outDir) throw new Error('Usage: divide.ts <out-dir> [--draft]')
const draft = process.argv.includes('--draft')
/** A seeded random number generator (mulberry32), so every run divides the world the same way. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const random = createRandom(149)

// ---------------------------------------------------------------------------------------------------------
// The world's areas

const { labels: area, strokes, width: W, height: H } = composeWorld()
const N = W * H
const areaNumber = (id: string) => {
  const n = AREAS.findIndex((a) => a.id === id) + 1
  if (!n) throw new Error(`Unknown area "${id}"`)
  return n
}
const areaOf = (i: number) => AREAS[area[i]! - 1]!
const SEA_AREA = areaNumber('sea')
const WASTE_AREA = areaNumber('wasteland')

function polygonPixels(polygon: readonly Pt[]): number[] {
  const xs = polygon.map((p) => p[0])
  const ys = polygon.map((p) => p[1])
  const pixels: number[] = []
  for (
    let y = Math.max(0, Math.floor(Math.min(...ys)));
    y <= Math.min(H - 1, Math.max(...ys));
    y++
  ) {
    for (
      let x = Math.max(0, Math.floor(Math.min(...xs)));
      x <= Math.min(W - 1, Math.max(...xs));
      x++
    ) {
      if (pointInRing(x + 0.5, y + 0.5, polygon)) pixels.push(y * W + x)
    }
  }
  return pixels
}

for (const seal of SEALS) for (const i of polygonPixels(seal)) area[i] = WASTE_AREA

const around = (i: number): number[] => {
  const x = i % W
  return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i + W < N ? i + W : -1]
}

// Rivers: long strokes inside a land area, at least 6 pixels from its edge, outside the terrain zones
// (their strokes are mountain and tree symbols) and NOT_RIVERS.
const nearEdge = new Uint8Array(N)
{
  let ring: number[] = []
  for (let i = 0; i < N; i++) {
    if (around(i).some((j) => j >= 0 && area[j] !== area[i])) {
      nearEdge[i] = 1
      ring.push(i)
    }
  }
  for (let step = 1; step < 6; step++) {
    const next: number[] = []
    for (const i of ring) {
      for (const j of around(i)) {
        if (j >= 0 && !nearEdge[j]) {
          nearEdge[j] = 1
          next.push(j)
        }
      }
    }
    ring = next
  }
}
const river = new Uint8Array(N)
for (let i = 0; i < N; i++) {
  if (strokes[i] && !nearEdge[i] && areaOf(i).kind === 'land') river[i] = 1
}
for (const zone of TERRAIN_ZONES) for (const i of polygonPixels(zone.polygon)) river[i] = 0
for (const [x0, y0, x1, y1] of NOT_RIVERS) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) river[y * W + x] = 0
}

// ---------------------------------------------------------------------------------------------------------
// Provinces

interface Draft {
  name: string | null
  kind: 'land' | 'sea' | 'wasteland'
  /** The trace area, or "sea". */
  area: string
  seed: Pt
}

const province = new Uint16Array(N)
const drafts: Draft[] = []
const pinAt = (p: Pt) => Math.round(p[1]) * W + Math.round(p[0])
const pinsIn = (pixels: Uint8Array) =>
  PINS.filter((p) => pixels[pinAt(p.at)]).map((p) => ({ name: p.name, i: pinAt(p.at) }))

// Scratch arrays, reset after each use.
const inside = new Uint8Array(N)
const component = new Int32Array(N)
const dist = new Int32Array(N).fill(-1)

/** The 4-connected pieces of the marked pixels. */
function pieces(indices: Int32Array | number[]): number[][] {
  const result: number[][] = []
  for (const start of indices) {
    if (component[start]) continue
    const piece = [start]
    component[start] = result.length + 1
    for (let k = 0; k < piece.length; k++) {
      for (const j of around(piece[k]!)) {
        if (j >= 0 && inside[j] && !component[j]) {
          component[j] = result.length + 1
          piece.push(j)
        }
      }
    }
    result.push(piece)
  }
  return result
}

/**
 * Divides one area's pixels into `count` provinces: the pins are fixed seeds, free seeds are spread evenly
 * (Lloyd's method) over the area's pieces in proportion to their size, and provinces grow from the seeds
 * around walls (rivers), then over them. Pieces too small for a seed join the nearest province.
 */
function divide(
  indices: number[],
  count: number,
  kind: Draft['kind'],
  areaId: string,
  wall: Uint8Array | null,
) {
  for (const i of indices) inside[i] = 1
  const pins = pinsIn(inside)
  if (pins.length > count)
    throw new Error(`${areaId}: ${pins.length} pins but only ${count} provinces`)
  const parts = pieces(indices)
  const seeds: { x: number; y: number; name: string | null; part: number }[] = pins.map((p) => ({
    x: p.i % W,
    y: Math.floor(p.i / W),
    name: p.name,
    part: component[p.i]! - 1,
  }))
  // Seats per piece: one for every piece big enough, then the rest in proportion to size (D'Hondt).
  const seats = parts.map((_, k) => seeds.filter((s) => s.part === k).length)
  let free = count - pins.length
  const big = parts.map((p) => p.length >= 1500)
  for (let k = 0; k < parts.length; k++) {
    if (big[k] && seats[k] === 0) {
      if (free === 0) throw new Error(`${areaId}: not enough provinces for every piece`)
      seats[k] = seats[k]! + 1
      free--
    }
  }
  for (; free > 0; free--) {
    let best = -1
    for (let k = 0; k < parts.length; k++) {
      if (
        big[k] &&
        (best < 0 || parts[k]!.length / (seats[k]! + 1) > parts[best]!.length / (seats[best]! + 1))
      )
        best = k
    }
    if (best < 0) throw new Error(`${areaId}: no piece big enough for a province`)
    seats[best] = seats[best]! + 1
  }
  parts.forEach((part, k) => {
    const have = seeds.filter((s) => s.part === k).length
    for (let n = have; n < seats[k]!; n++) {
      const i = part[Math.floor(random() * part.length)]!
      seeds.push({ x: i % W, y: Math.floor(i / W), name: null, part: k })
    }
  })

  // Lloyd: move each free seed to the middle of the pixels nearest to it, on a sample of the piece.
  parts.forEach((part, k) => {
    const mine = seeds.filter((s) => s.part === k)
    if (mine.length < 2) return
    const sample =
      part.length > 20_000
        ? part.filter((i) => (i % W) % 3 === 0 && Math.floor(i / W) % 3 === 0)
        : part
    const owner = new Int32Array(sample.length)
    for (let round = 0; round < 8; round++) {
      const sx = new Float64Array(mine.length)
      const sy = new Float64Array(mine.length)
      const n = new Float64Array(mine.length)
      sample.forEach((i, k2) => {
        const x = i % W
        const y = (i - x) / W
        let best = 0
        let bestD = Infinity
        mine.forEach((s, m) => {
          const d = (s.x - x) ** 2 + (s.y - y) ** 2
          if (d < bestD) {
            bestD = d
            best = m
          }
        })
        owner[k2] = best
        sx[best] = sx[best]! + x
        sy[best] = sy[best]! + y
        n[best] = n[best]! + 1
      })
      mine.forEach((s, m) => {
        if (s.name !== null || n[m] === 0) return
        const cx = Math.round(sx[m]! / n[m]!)
        const cy = Math.round(sy[m]! / n[m]!)
        let at = cy * W + cx
        if (!inside[at] || component[at] !== k + 1) {
          // The middle falls outside the piece: take the seed's own pixel nearest to it.
          let bestD = Infinity
          sample.forEach((i, k2) => {
            if (owner[k2] !== m) return
            const d = ((i % W) - cx) ** 2 + (Math.floor(i / W) - cy) ** 2
            if (d < bestD) {
              bestD = d
              at = i
            }
          })
        }
        s.x = at % W
        s.y = Math.floor(at / W)
      })
    }
  })

  // Seeds on a wall step off it.
  for (const s of seeds) {
    if (!wall?.[s.y * W + s.x]) continue
    let moved = false
    for (let r = 1; r <= 25 && !moved; r++) {
      for (let dy = -r; dy <= r && !moved; dy++) {
        for (let dx = -r; dx <= r && !moved; dx++) {
          const i = (s.y + dy) * W + s.x + dx
          if (i >= 0 && i < N && inside[i] && component[i] === s.part + 1 && !wall[i]) {
            s.x += dx
            s.y += dy
            moved = true
          }
        }
      }
    }
  }

  const first = drafts.length + 1
  seeds.forEach((s) => drafts.push({ name: s.name, kind, area: areaId, seed: [s.x, s.y] }))
  // Grow: chamfer distances (2 straight, 3 diagonal) around the walls, so cells are round, not diamonds.
  const buckets: number[][] = []
  seeds.forEach((s, k) => {
    const i = s.y * W + s.x
    if (province[i] && province[i] !== first + k)
      throw new Error(`${areaId}: two seeds on one pixel`)
    province[i] = first + k
    dist[i] = 0
    ;(buckets[0] ??= []).push(i)
  })
  for (let d = 0; d < buckets.length; d++) {
    const bucket = buckets[d]
    if (!bucket) continue
    for (const i of bucket) {
      if (dist[i] !== d) continue
      const x = i % W
      for (const [dx, dy, cost] of STEPS) {
        const nx = x + dx
        if (nx < 0 || nx >= W) continue
        const j = i + dy * W + dx
        if (j < 0 || j >= N || !inside[j] || wall?.[j]) continue
        if (dist[j]! >= 0 && dist[j]! <= d + cost) continue
        dist[j] = d + cost
        province[j] = province[i]!
        ;(buckets[d + cost] ??= []).push(j)
      }
    }
  }
  // Then over the walls, and into pieces no seed reached.
  let queue = indices.filter((i) => province[i])
  while (queue.length) {
    const next: number[] = []
    for (const i of queue) {
      for (const j of around(i)) {
        if (j >= 0 && inside[j] && !province[j]) {
          province[j] = province[i]!
          next.push(j)
        }
      }
    }
    queue = next
  }
  for (const part of parts) {
    if (province[part[0]!]) continue
    let cx = 0
    let cy = 0
    for (const i of part) {
      cx += i % W
      cy += Math.floor(i / W)
    }
    cx /= part.length
    cy /= part.length
    let best = 0
    seeds.forEach((s, k) => {
      if (
        (s.x - cx) ** 2 + (s.y - cy) ** 2 <
        (seeds[best]!.x - cx) ** 2 + (seeds[best]!.y - cy) ** 2
      )
        best = k
    })
    for (const i of part) province[i] = first + best
  }
  for (const i of indices) {
    inside[i] = 0
    component[i] = 0
    dist[i] = -1
  }
}

const STEPS: readonly (readonly [number, number, number])[] = [
  [1, 0, 2],
  [-1, 0, 2],
  [0, 1, 2],
  [0, -1, 2],
  [1, 1, 3],
  [1, -1, 3],
  [-1, 1, 3],
  [-1, -1, 3],
]

const byArea = new Map<number, number[]>()
for (let i = 0; i < N; i++) {
  let list = byArea.get(area[i]!)
  if (!list) byArea.set(area[i]!, (list = []))
  list.push(i)
}

// Wasteland: one province per piece, named by the pin inside it.
{
  const indices = byArea.get(WASTE_AREA) ?? []
  for (const i of indices) inside[i] = 1
  const pins = pinsIn(inside)
  for (const piece of pieces(indices)) {
    const named = pins.filter((p) => component[p.i] === component[piece[0]!])
    if (named.length !== 1) {
      const [x, y] = [piece[0]! % W, Math.floor(piece[0]! / W)]
      throw new Error(
        `Wasteland piece at (${x}, ${y}), ${piece.length} px, has ${named.length} pins`,
      )
    }
    drafts.push({
      name: named[0]!.name,
      kind: 'wasteland',
      area: 'wasteland',
      seed: [named[0]!.i % W, Math.floor(named[0]!.i / W)],
    })
    for (const i of piece) province[i] = drafts.length
  }
  for (const i of indices) {
    inside[i] = 0
    component[i] = 0
  }
}

// Land.
for (const plan of AREA_PLANS) {
  divide(byArea.get(areaNumber(plan.area)) ?? [], plan.count, 'land', plan.area, river)
}
for (const a of AREAS) {
  if (
    a.kind === 'land' &&
    !AREA_PLANS.some((p) => p.area === a.id) &&
    byArea.has(areaNumber(a.id))
  ) {
    throw new Error(`Area "${a.id}" has no plan`)
  }
}

// Sea: a coastal band and the open sea, divided separately so coastal zones are smaller.
{
  const seaPixels = byArea.get(SEA_AREA)!
  const coast = new Int32Array(N).fill(-1)
  let ring = seaPixels.filter((i) => around(i).some((j) => j >= 0 && area[j] !== SEA_AREA))
  for (const i of ring) coast[i] = 0
  for (let d = 1; d <= SEA.band && ring.length; d++) {
    const next: number[] = []
    for (const i of ring) {
      for (const j of around(i)) {
        if (j >= 0 && area[j] === SEA_AREA && coast[j]! < 0) {
          coast[j] = d
          next.push(j)
        }
      }
    }
    ring = next
  }
  divide(
    seaPixels.filter((i) => coast[i]! >= 0),
    SEA.coastal,
    'sea',
    'sea',
    null,
  )
  divide(
    seaPixels.filter((i) => coast[i]! < 0),
    SEA.open,
    'sea',
    'sea',
    null,
  )
}

for (const pin of PINS) {
  const n = drafts.filter((d) => d.name === pin.name).length
  if (n !== 1)
    throw new Error(`The pin "${pin.name}" at (${pin.at.join(', ')}) seeded ${n} provinces`)
}

// A small landlocked piece apart from the rest of its province (a scrap of an area inside another) joins
// the province it shares the most border with. Islands stay.
{
  const seen = new Uint8Array(N)
  const all: { label: number; piece: number[] }[] = []
  for (let start = 0; start < N; start++) {
    if (seen[start]) continue
    const label = province[start]!
    const piece = [start]
    seen[start] = 1
    for (let k = 0; k < piece.length; k++) {
      for (const j of around(piece[k]!)) {
        if (j >= 0 && !seen[j] && province[j] === label) {
          seen[j] = 1
          piece.push(j)
        }
      }
    }
    all.push({ label, piece })
  }
  const largest = new Map<number, number>()
  for (const { label, piece } of all)
    largest.set(label, Math.max(largest.get(label) ?? 0, piece.length))
  for (const { label, piece } of all) {
    if (
      drafts[label - 1]!.kind !== 'land' ||
      piece.length >= 2000 ||
      piece.length === largest.get(label)
    )
      continue
    const border = new Map<number, number>()
    let coastal = false
    for (const i of piece) {
      for (const j of around(i)) {
        if (j < 0 || province[j] === label) continue
        if (area[j] === SEA_AREA) coastal = true
        border.set(province[j]!, (border.get(province[j]!) ?? 0) + 1)
      }
    }
    if (coastal || border.size === 0) continue
    const into = [...border].sort((a, b) => b[1] - a[1])[0]![0]
    for (const i of piece) province[i] = into
  }
}

// Pieces too small for the map loader join the province next to them.
{
  const seen = new Uint8Array(N)
  for (let start = 0; start < N; start++) {
    if (seen[start]) continue
    const label = province[start]!
    const piece = [start]
    seen[start] = 1
    let other = 0
    for (let k = 0; k < piece.length; k++) {
      for (const j of around(piece[k]!)) {
        if (j < 0) continue
        if (province[j] !== label) other ||= province[j]!
        else if (!seen[j]) {
          seen[j] = 1
          piece.push(j)
        }
      }
    }
    if (piece.length < MIN_PIECE_PIXELS && other) for (const i of piece) province[i] = other
  }
}

// ---------------------------------------------------------------------------------------------------------
// What each province is

const P = drafts.length
const pixelCount = new Float64Array(P + 1)
const sumX = new Float64Array(P + 1)
const sumY = new Float64Array(P + 1)
const riverPixels = new Float64Array(P + 1)
const neighbors = Array.from({ length: P + 1 }, () => new Set<number>())
for (let i = 0; i < N; i++) {
  const p = province[i]!
  if (!p) throw new Error(`Pixel (${i % W}, ${Math.floor(i / W)}) has no province`)
  pixelCount[p] = pixelCount[p]! + 1
  sumX[p] = sumX[p]! + (i % W)
  sumY[p] = sumY[p]! + Math.floor(i / W)
  if (river[i]) riverPixels[p] = riverPixels[p]! + 1
  const x = i % W
  if (x + 1 < W && province[i + 1] !== p) {
    neighbors[p]!.add(province[i + 1]!)
    neighbors[province[i + 1]!]!.add(p)
  }
  if (i + W < N && province[i + W] !== p) {
    neighbors[p]!.add(province[i + W]!)
    neighbors[province[i + W]!]!.add(p)
  }
}
for (let p = 1; p <= P; p++)
  if (!pixelCount[p]) throw new Error(`Province ${p} (${drafts[p - 1]!.area}) has no pixels`)
const center = (p: number): Pt => [sumX[p]! / pixelCount[p]!, sumY[p]! / pixelCount[p]!]

const planOf = (areaId: string) => AREA_PLANS.find((a) => a.area === areaId)

// Regions and owners.
const region: (string | null)[] = [null]
const owner: (string | null)[] = [null]
for (let p = 1; p <= P; p++) {
  const d = drafts[p - 1]!
  const plan = d.kind === 'land' ? planOf(d.area)! : null
  let r = plan?.region ?? null
  if (r === 'western_muberk' && pointInRing(...center(p), EASTERN_MUBERK)) r = 'eastern_muberk'
  region.push(r)
  const zone = OWNER_ZONES.find((z) => z.area === d.area && pointInRing(...center(p), z.polygon))
  owner.push(plan && !KUSH_AREAS.has(d.area) ? (zone?.owner ?? plan.owner) : null)
}
const provinceNamed = (name: string) => {
  const p = drafts.findIndex((d) => d.name === name) + 1
  if (!p) throw new Error(`No province grew from the pin "${name}"`)
  return p
}
// Kush kingdoms grow over the neighbor graph from their capitals, inside their region.
for (const regionId of new Set(KINGDOMS.map((k) => k.region))) {
  const kingdoms = KINGDOMS.filter((k) => k.region === regionId)
  let frontier = kingdoms.map((k) => {
    const p = provinceNamed(k.capital)
    if (region[p] !== regionId) throw new Error(`${k.capital} is not in ${regionId}`)
    owner[p] = k.country
    return p
  })
  while (frontier.length) {
    const next: number[] = []
    for (const p of frontier) {
      for (const q of [...neighbors[p]!].sort((a, b) => a - b)) {
        if (region[q] === regionId && owner[q] === null) {
          owner[q] = owner[p]!
          next.push(q)
        }
      }
    }
    frontier = next
  }
  for (let p = 1; p <= P; p++) {
    if (region[p] !== regionId || owner[p] !== null) continue
    const [x, y] = center(p)
    const nearest = kingdoms
      .map((k) => ({ k, c: center(provinceNamed(k.capital)) }))
      .sort((a, b) => Math.hypot(a.c[0] - x, a.c[1] - y) - Math.hypot(b.c[0] - x, b.c[1] - y))[0]!
    owner[p] = nearest.k.country
  }
  for (const k of kingdoms) {
    const n = owner.filter((o) => o === k.country).length
    console.log(`${k.country}: ${n}`)
    if (n >= 3) continue
    if (draft) console.warn(`${k.country} has only ${n} provinces`)
    else throw new Error(`${k.country} has only ${n} provinces`)
  }
}

// Terrain and features.
const zoneCover = { mountains: new Float64Array(P + 1), forest: new Float64Array(P + 1) }
for (const zone of TERRAIN_ZONES) {
  for (const i of polygonPixels(zone.polygon)) {
    const cover = zoneCover[zone.terrain]
    cover[province[i]!] = cover[province[i]!]! + 1
  }
}
const terrain: string[] = ['']
const features: string[][] = [[]]
for (let p = 1; p <= P; p++) {
  const d = drafts[p - 1]!
  if (d.kind !== 'land') {
    terrain.push(d.kind === 'sea' ? 'sea' : (WASTELAND_TERRAIN[d.name!] ?? 'mountains'))
    features.push([])
    continue
  }
  const plan = planOf(d.area)!
  const mountains = zoneCover.mountains[p]! / pixelCount[p]!
  const forest = zoneCover.forest[p]! / pixelCount[p]!
  terrain.push(
    mountains >= 0.5
      ? 'mountains'
      : forest >= 0.5
        ? 'forest'
        : mountains >= 0.2
          ? 'hills'
          : plan.terrain,
  )
  const f: string[] = []
  if (riverPixels[p]! >= 120) f.push('river')
  if (plan.climate) f.push(plan.climate)
  features.push(f)
}

// Names: pins first, then each area's list in reading order.
const names: string[] = ['']
{
  const used = new Map<string, number>()
  const order = Array.from({ length: P }, (_, k) => k + 1).sort((a, b) => {
    const [ax, ay] = center(a)
    const [bx, by] = center(b)
    return ay - by || ax - bx
  })
  const next = new Map<string, number>()
  const given: string[] = Array(P + 1).fill('')
  for (const p of order) {
    const d = drafts[p - 1]!
    if (d.name !== null) {
      given[p] = d.name
      continue
    }
    const list = d.kind === 'sea' ? SEA.names : planOf(d.area)!.names
    const k = next.get(d.area) ?? 0
    next.set(d.area, k + 1)
    if (k < list.length) given[p] = list[k]!
    else if (draft) given[p] = `${d.area} ${k + 1}`
    else throw new Error(`The names for "${d.area}" ran out (needs more than ${list.length})`)
  }
  for (let p = 1; p <= P; p++) {
    names.push(given[p]!)
    const key = slug(given[p]!)
    if (used.has(key)) throw new Error(`Two provinces named "${given[p]}" (${key})`)
    used.set(key, p)
  }
}
function slug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

// Colors: one exact color per province.
const colors: number[] = [0]
{
  const taken = new Set([0x000000, 0xffffff])
  for (let p = 1; p <= P; p++) {
    let c: number
    do c = Math.floor(random() * 0x1000000)
    while (taken.has(c))
    taken.add(c)
    colors.push(c)
  }
}

// Countries whose colors are too alike for neighbors.
{
  const color = new Map(COUNTRIES.map((c) => [c.id, Number.parseInt(c.color.slice(1), 16)]))
  const close = new Set<string>()
  for (let p = 1; p <= P; p++) {
    for (const q of neighbors[p]!) {
      const a = owner[p]
      const b = owner[q]
      if (!a || !b || a === b) continue
      const ca = color.get(a)!
      const cb = color.get(b)!
      const d = Math.hypot(
        (ca >> 16) - (cb >> 16),
        ((ca >> 8) & 255) - ((cb >> 8) & 255),
        (ca & 255) - (cb & 255),
      )
      if (d < 60) close.add([a, b].sort().join(' / '))
    }
  }
  for (const pair of close) console.warn(`Neighbor colors too alike: ${pair}`)
}

// ---------------------------------------------------------------------------------------------------------
// Files

const keys = names.map(slug)
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
const lines = (items: readonly string[]) => items.map((item) => `    ${item}`).join(',\n')
const list = (name: string, items: readonly string[]) =>
  ['{', `  "${name}": [`, lines(items), '  ]', '}', ''].join('\n')
const yaml = (top: string, entries: readonly [string, string][]) =>
  [
    `${top}:`,
    ...entries.flatMap(([id, name]) => [`  ${id}:`, `    name: ${JSON.stringify(name)}`]),
    '',
  ].join('\n')

const capitals = COUNTRIES.map((c) => {
  const p = provinceNamed(c.capital)
  if (owner[p] !== c.id) throw new Error(`${c.capital}, capital of ${c.id}, belongs to ${owner[p]}`)
  return `${JSON.stringify(c.id)}: ${JSON.stringify(keys[p])}`
})
const owners: string[] = []
for (let p = 1; p <= P; p++) {
  if (owner[p]) owners.push(`${JSON.stringify(keys[p])}: ${JSON.stringify(owner[p])}`)
}
const rgb = new Uint8Array(N * 3)
for (let i = 0; i < N; i++) {
  const c = colors[province[i]!]!
  rgb[i * 3] = c >> 16
  rgb[i * 3 + 1] = (c >> 8) & 0xff
  rgb[i * 3 + 2] = c & 0xff
}
const files: Record<string, string | Uint8Array> = {
  'map/provinces.png': encode({ width: W, height: H, data: rgb, channels: 3, depth: 8 }),
  'map/provinces.json': list(
    'provinces',
    Array.from({ length: P }, (_, k) =>
      JSON.stringify({
        id: keys[k + 1],
        color: hex(colors[k + 1]!),
        kind: drafts[k]!.kind,
        terrain: terrain[k + 1],
        features: features[k + 1],
        region: region[k + 1],
      }),
    ),
  ),
  'map/regions.json': list(
    'regions',
    REGIONS.map((r) => JSON.stringify({ id: r.id })),
  ),
  'common/countries.json': list(
    'countries',
    COUNTRIES.map((c) => JSON.stringify({ id: c.id, color: c.color, playable: c.playable })),
  ),
  'scenarios/149/scenario.json': [
    '{',
    '  "startDate": {"year":149,"month":1,"day":1},',
    '  "defaultCountry": "seirone",',
    '  "owners": {',
    lines(owners),
    '  },',
    '  "capitals": {',
    lines(capitals),
    '  }',
    '}',
    '',
  ].join('\n'),
  'localization/en/countries.yaml': yaml(
    'country',
    COUNTRIES.map((c) => [c.id, c.name]),
  ),
  'localization/en/regions.yaml': yaml(
    'region',
    REGIONS.map((r) => [r.id, r.name]),
  ),
  'localization/en/provinces.yaml': yaml(
    'province',
    Array.from({ length: P }, (_, k) => [keys[k + 1]!, names[k + 1]!]),
  ),
}

const out = resolve(outDir)
if (out !== resolve('content/base')) {
  rmSync(out, { recursive: true, force: true })
  cpSync('content/base', out, { recursive: true })
}
rmSync(join(out, 'localization/en/placeholder-map.yaml'), { force: true })
for (const [path, content] of Object.entries(files)) {
  mkdirSync(dirname(join(out, path)), { recursive: true })
  writeFileSync(join(out, path), content)
}
execFileSync('node_modules/.bin/prettier', [
  '--write',
  ...['countries', 'regions', 'provinces'].map((f) => join(out, `localization/en/${f}.yaml`)),
])

const result = loadContent(await readPackFiles(out))
if (!result.ok) {
  console.error(result.problems.slice(0, 40).join('\n'))
} else {
  const kinds = (k: string) => result.content.map.provinces.filter((p) => p.kind === k).length
  console.log(`Loaded: ${kinds('land')} land, ${kinds('sea')} sea, ${kinds('wasteland')} wasteland`)
}

const review: ReviewProvince[] = Array.from({ length: P }, (_, k) => ({
  key: keys[k + 1]!,
  name: names[k + 1]!,
  kind: drafts[k]!.kind,
  region: region[k + 1] ?? null,
  owner: owner[k + 1] ?? null,
  terrain: terrain[k + 1]!,
  features: features[k + 1]!,
  center: center(k + 1),
  pixels: pixelCount[k + 1]!,
}))
writeReview({ province, width: W, height: H, provinces: review, river })
