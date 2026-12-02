import {
  validateMap,
  type GameMap,
  type Province,
  type Realm,
  type Terrain,
} from '../../src/data/map-schema'
import type { Point } from '../../src/input/camera'
import { createRandom } from './random'
import { voronoiCells } from './voronoi'

// Builds the placeholder map: Voronoi cells around random sites, land sites inside three ellipses and sea
// sites around them. It's a stand-in for testing the app frame, not a designed map.

export const PLACEHOLDER_MAP_SEED = 1

const WIDTH = 4096
const HEIGHT = 2048

interface Ellipse {
  cx: number
  cy: number
  rx: number
  ry: number
  sites: number
}

// West of the strait: one mass. East of it: one or two, depending on whether the two ellipses' cells meet.
const LAND: readonly Ellipse[] = [
  { cx: 1250, cy: 950, rx: 750, ry: 600, sites: 18 },
  { cx: 3050, cy: 650, rx: 600, ry: 400, sites: 14 },
  { cx: 2950, cy: 1650, rx: 550, ry: 250, sites: 8 },
]
const LAND_SPACING = 160
/**
 * Fixed sea sites down the strait between the west and east land. Each point of the line x = 2225 is nearer
 * one of these (at most 175 away) than any land site (at least about 175 away), so no land cell crosses it.
 */
const STRAIT_SITES: readonly Point[] = [150, 500, 850, 1200, 1550, 1900].map((y) => ({
  x: 2225,
  y,
}))
const SEA_SITES = 12
const SEA_MARGIN = 150
const SEA_SPACING = 500
const MAX_ATTEMPTS = 10_000

const REALMS: readonly Realm[] = [
  { id: 'A', name: 'Test Realm A', color: '#c0504d' },
  { id: 'B', name: 'Test Realm B', color: '#4f81bd' },
  { id: 'C', name: 'Test Realm C', color: '#9bbb59' },
  { id: 'D', name: 'Test Realm D', color: '#8064a2' },
  { id: 'E', name: 'Test Realm E', color: '#f79646' },
]
/** Where each realm starts, in REALMS order. A sits well inland, so Home can center on the capital. */
const REALM_ANCHORS: readonly Point[] = [
  { x: 1450, y: 1000 },
  { x: 850, y: 700 },
  { x: 2700, y: 550 },
  { x: 3200, y: 850 },
  { x: 2700, y: 1600 },
]

const TERRAIN_WEIGHTS: readonly [Terrain, number][] = [
  ['plains', 0.4],
  ['forest', 0.3],
  ['hills', 0.2],
  ['mountains', 0.1],
]

const SYLLABLES = [
  'val', 'mor', 'tes', 'sin', 'or', 'len', 'ka', 'dor', 'bri', 'an', 'vel', 'tor', 'ash', 'mir', 'eth',
  'gal', 'ran', 'sel', 'wyn', 'dun', 'bar', 'lis', 'tam', 'ber', 'gor', 'hal', 'rin', 'co', 'nar', 'ost',
] // prettier-ignore

/** The placeholder map for a seed. Throws if the result breaks a map rule or doesn't have 2-3 land masses. */
export function generatePlaceholderMap(seed: number): GameMap {
  const random = createRandom(seed)
  const landSites = placeLandSites(random)
  const seaSites = placeSeaSites(random)
  const cells = voronoiCells([...landSites, ...seaSites], WIDTH, HEIGHT)

  const usedNames = new Set<string>()
  const provinces: Province[] = cells.map((cell, i) => {
    const land = i < landSites.length
    const terrain = land ? drawTerrain(random) : 'sea'
    const name = drawName(random, usedNames)
    return {
      id: i + 1,
      name: land ? name : `${name} Sea`,
      kind: land ? 'land' : 'sea',
      terrain,
      owner: null,
      polygon: roundPolygon(cell.polygon),
      neighbors: cell.neighbors.map((n) => n + 1),
    }
  })

  const starts = REALM_ANCHORS.map((anchor) => nearestSite(landSites, anchor) + 1)
  assignOwners(provinces, starts)

  const map: GameMap = {
    width: WIDTH,
    height: HEIGHT,
    capitalProvinceId: starts[0]!,
    realms: REALMS.map((r) => ({ ...r })),
    provinces,
  }
  const problems = validateMap(map)
  if (problems.length > 0)
    throw new Error(`Seed ${seed} makes an invalid map:\n${problems.join('\n')}`)
  const masses = countLandMasses(provinces)
  if (masses < 2 || masses > 3)
    throw new Error(`Seed ${seed} makes ${masses} land masses, not 2 or 3`)
  return map
}

/** The map file text: top-level fields indented, each realm and province on one line. */
export function formatMapJson(map: GameMap): string {
  const list = (items: readonly object[]) =>
    `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`
  return [
    '{',
    `  "width": ${map.width},`,
    `  "height": ${map.height},`,
    `  "capitalProvinceId": ${map.capitalProvinceId},`,
    `  "realms": ${list(map.realms)},`,
    `  "provinces": ${list(map.provinces)}`,
    '}',
    '',
  ].join('\n')
}

function placeLandSites(random: () => number): Point[] {
  const sites: Point[] = []
  for (const e of LAND) {
    for (let placed = 0; placed < e.sites; placed++) {
      sites.push(
        sample(random, (p) => {
          const inside = ((p.x - e.cx) / e.rx) ** 2 + ((p.y - e.cy) / e.ry) ** 2 <= 1
          return inside && farFrom(p, sites, LAND_SPACING)
        }),
      )
    }
  }
  return sites
}

function placeSeaSites(random: () => number): Point[] {
  const sites: Point[] = [...STRAIT_SITES]
  while (sites.length < SEA_SITES) {
    sites.push(
      sample(random, (p) => {
        const nearLand = LAND.some(
          (e) =>
            ((p.x - e.cx) / (e.rx + SEA_MARGIN)) ** 2 + ((p.y - e.cy) / (e.ry + SEA_MARGIN)) ** 2 <=
            1,
        )
        return !nearLand && farFrom(p, sites, SEA_SPACING)
      }),
    )
  }
  return sites
}

/** A random point in the map that passes `accept`. Throws after MAX_ATTEMPTS misses. */
function sample(random: () => number, accept: (p: Point) => boolean): Point {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const p = { x: random() * WIDTH, y: random() * HEIGHT }
    if (accept(p)) return p
  }
  throw new Error(`Couldn't place a site in ${MAX_ATTEMPTS} attempts`)
}

function farFrom(p: Point, others: readonly Point[], spacing: number): boolean {
  return others.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= spacing)
}

function drawTerrain(random: () => number): Terrain {
  let roll = random()
  for (const [terrain, weight] of TERRAIN_WEIGHTS) {
    if (roll < weight) return terrain
    roll -= weight
  }
  return 'mountains'
}

function drawName(random: () => number, used: Set<string>): string {
  for (;;) {
    const pick = () => SYLLABLES[Math.floor(random() * SYLLABLES.length)]!
    const raw = pick() + pick()
    const name = raw[0]!.toUpperCase() + raw.slice(1)
    if (!used.has(name)) {
      used.add(name)
      return name
    }
  }
}

/** Rounds to 1 decimal. Cells share vertices exactly, so they round the same way and still fit together. */
function roundPolygon(polygon: readonly [number, number][]): [number, number][] {
  const round = (v: number) => Math.round(v * 10) / 10 + 0 // + 0 turns -0 into 0
  const rounded = polygon.map(([x, y]): [number, number] => [round(x), round(y)])
  return rounded.filter((v, n) => {
    const next = rounded[(n + 1) % rounded.length]!
    return v[0] !== next[0] || v[1] !== next[1]
  })
}

function nearestSite(sites: readonly Point[], target: Point): number {
  let best = 0
  sites.forEach((s, i) => {
    const b = sites[best]!
    if (Math.hypot(s.x - target.x, s.y - target.y) < Math.hypot(b.x - target.x, b.y - target.y))
      best = i
  })
  return best
}

/** Grows every realm at once, breadth-first over land, from its start. Ties go to the earlier realm. */
function assignOwners(provinces: Province[], starts: readonly number[]): void {
  const byId = new Map(provinces.map((p) => [p.id, p]))
  const queue: Province[] = []
  starts.forEach((id, r) => {
    const p = byId.get(id)!
    if (p.owner === null) {
      p.owner = REALMS[r]!.id
      queue.push(p)
    }
  })
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head]!
    for (const n of p.neighbors) {
      const next = byId.get(n)!
      if (next.kind === 'land' && next.owner === null) {
        next.owner = p.owner
        queue.push(next)
      }
    }
  }
}

function countLandMasses(provinces: readonly Province[]): number {
  const land = new Map(provinces.filter((p) => p.kind === 'land').map((p) => [p.id, p]))
  const seen = new Set<number>()
  let masses = 0
  for (const id of land.keys()) {
    if (seen.has(id)) continue
    masses++
    const stack = [id]
    seen.add(id)
    while (stack.length > 0) {
      for (const n of land.get(stack.pop()!)!.neighbors) {
        if (land.has(n) && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
  }
  return masses
}
