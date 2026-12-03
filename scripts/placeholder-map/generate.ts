import { encode } from 'fast-png'
import type { Country } from '../../src/data/content/game-map'
import { pointInRing, ringCentroid } from '../../src/data/map/geometry'
import { MIN_PIECE_PIXELS } from '../../src/data/map/trace'
import type { Point } from '../../src/input/camera'
import { createRandom } from './random'
import { voronoiCells } from './voronoi'

// Builds the placeholder map: Voronoi cells around random sites, land sites inside three ellipses and sea
// sites around them, painted into a province image. It's a stand-in for testing the game, not a designed
// map, and it shows every case the map format has: regions, every terrain and feature, a lake inside a
// province, a province with a second piece out at sea, and a wasteland.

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

const COUNTRIES: readonly Omit<Country, 'capital'>[] = [
  { id: 'test_realm_a', name: 'Test Realm A', color: '#c0504d', playable: true },
  { id: 'test_realm_b', name: 'Test Realm B', color: '#4f81bd', playable: true },
  { id: 'test_realm_c', name: 'Test Realm C', color: '#9bbb59', playable: true },
  { id: 'test_realm_d', name: 'Test Realm D', color: '#8064a2', playable: true },
  { id: 'test_realm_e', name: 'Test Realm E', color: '#f79646', playable: true },
]
/** Where each country starts, in COUNTRIES order. A sits well inland, so Home can center on the capital. */
const REALM_ANCHORS: readonly Point[] = [
  { x: 1450, y: 1000 },
  { x: 850, y: 700 },
  { x: 2700, y: 550 },
  { x: 3200, y: 850 },
  { x: 2700, y: 1600 },
]

type BaseTerrain = 'plains' | 'forest' | 'hills' | 'mountains'

const TERRAIN_WEIGHTS: readonly [BaseTerrain, number][] = [
  ['plains', 0.4],
  ['forest', 0.3],
  ['hills', 0.2],
  ['mountains', 0.1],
]

const SYLLABLES = [
  'val', 'mor', 'tes', 'sin', 'or', 'len', 'ka', 'dor', 'bri', 'an', 'vel', 'tor', 'ash', 'mir', 'eth',
  'gal', 'ran', 'sel', 'wyn', 'dun', 'bar', 'lis', 'tam', 'ber', 'gor', 'hal', 'rin', 'co', 'nar', 'ost',
] // prettier-ignore

/** A province as the generator builds it. Ids count from 1 in file order. */
export interface DraftProvince {
  id: number
  key: string
  name: string
  kind: 'land' | 'sea' | 'wasteland'
  terrain: string
  features: string[]
  region: string | null
  owner: string | null
  /** Its color in the image, 0xRRGGBB. */
  color: number
  /** Its Voronoi neighbors, before the lake and the island are painted in. */
  neighbors: number[]
}

export interface PlaceholderWorld {
  width: number
  height: number
  countries: readonly Omit<Country, 'capital'>[]
  regions: readonly { id: string; name: string }[]
  capitalProvinceId: number
  provinces: readonly DraftProvince[]
  /** The province id of each pixel, row by row. */
  labels: Uint16Array
}

/** Hand-picked provinces (by id) that get the terrains and features the random draw never makes. */
const EXTRA_TERRAIN: Readonly<Record<number, string>> = { 3: 'desert', 9: 'jungle', 21: 'marsh' }
const EXTRA_FEATURES: Readonly<Record<number, readonly string[]>> = {
  2: ['river'],
  5: ['river'],
  16: ['river'],
  9: ['tropical'],
  10: ['tropical'],
  30: ['cold'],
  31: ['cold'],
}
/** The land province that becomes wasteland. */
const WASTELAND_ID = 40
const LAKE_RADIUS = 40
const ISLAND_RADIUS = 30

/** The placeholder world for a seed. Throws if it doesn't have 2-3 land masses or leaves a pixel unpainted. */
export function generatePlaceholderMap(seed: number): PlaceholderWorld {
  const random = createRandom(seed)
  const landSites = placeLandSites(random)
  const seaSites = placeSeaSites(random)
  const cells = voronoiCells([...landSites, ...seaSites], WIDTH, HEIGHT)

  const usedNames = new Set<string>()
  const provinces: DraftProvince[] = cells.map((cell, i) => {
    const land = i < landSites.length
    const terrain = land ? drawTerrain(random) : 'sea'
    const drawn = drawName(random, usedNames)
    const name = land ? drawn : `${drawn} Sea`
    return {
      id: i + 1,
      key: keyOf(name),
      name,
      kind: land ? 'land' : 'sea',
      terrain,
      features: [],
      region: null,
      owner: null,
      color: colorOf(i + 1),
      neighbors: cell.neighbors.map((n) => n + 1),
    }
  })
  const polygons = cells.map((cell) => roundPolygon(cell.polygon))

  const starts = REALM_ANCHORS.map((anchor) => nearestSite(landSites, anchor) + 1)
  assignOwners(provinces, starts)
  const masses = landMasses(provinces)
  if (masses.length < 2 || masses.length > 3)
    throw new Error(`Seed ${seed} makes ${masses.length} land masses, not 2 or 3`)

  // Three regions per land mass, west to east.
  const regions: { id: string; name: string }[] = []
  for (const mass of masses) {
    const byX = [...mass].sort(
      (a, b) => ringCentroid(polygons[a - 1]!).x - ringCentroid(polygons[b - 1]!).x,
    )
    for (let part = 0; part < 3; part++) {
      const n = regions.length + 1
      regions.push({ id: `test_region_${n}`, name: `Test Region ${n}` })
      for (const id of byX.slice(
        Math.floor((part * byX.length) / 3),
        Math.floor(((part + 1) * byX.length) / 3),
      )) {
        provinces[id - 1]!.region = `test_region_${n}`
      }
    }
  }

  for (const [id, terrain] of Object.entries(EXTRA_TERRAIN))
    provinces[Number(id) - 1]!.terrain = terrain
  for (const [id, features] of Object.entries(EXTRA_FEATURES)) {
    provinces[Number(id) - 1]!.features.push(...features)
  }
  const waste = provinces[WASTELAND_ID - 1]!
  Object.assign(waste, {
    kind: 'wasteland',
    terrain: 'mountains',
    owner: null,
    region: null,
    features: [],
  })

  const labels = rasterize(polygons)
  absorbStrayPieces(labels)

  // A lake inside the largest land province other than the capital, and a second piece of one land
  // province in the middle of the largest sea zone.
  const counts = pixelCounts(labels, provinces.length)
  const capital = starts[0]!
  const lakeHost = provinces
    .filter((p) => p.kind === 'land' && p.id !== capital)
    .sort((a, b) => counts[b.id]! - counts[a.id]!)[0]!
  const lake: DraftProvince = {
    id: provinces.length + 1,
    key: '',
    name: '',
    kind: 'sea',
    terrain: 'sea',
    features: [],
    region: null,
    owner: null,
    color: colorOf(provinces.length + 1),
    neighbors: [lakeHost.id],
  }
  lake.name = `Lake ${drawName(random, usedNames)}`
  lake.key = keyOf(lake.name)
  paintDisc(labels, polygons[lakeHost.id - 1]!, LAKE_RADIUS, lakeHost.id, lake.id)
  const bigSea = provinces
    .filter((p) => p.kind === 'sea')
    .sort((a, b) => counts[b.id]! - counts[a.id]!)[0]!
  // The island belongs to the land province with the nearest coast, so it reads as that coast's island.
  const islandAt = ringCentroid(polygons[bigSea.id - 1]!)
  const islandOwner = provinces
    .filter((p) => p.kind === 'land')
    .map((p) => ({ id: p.id, distance: distanceToRing(islandAt, polygons[p.id - 1]!) }))
    .sort((a, b) => a.distance - b.distance)[0]!.id
  paintDisc(labels, polygons[bigSea.id - 1]!, ISLAND_RADIUS, bigSea.id, islandOwner)
  provinces.push(lake)

  return {
    width: WIDTH,
    height: HEIGHT,
    countries: COUNTRIES.map((c) => ({ ...c })),
    regions,
    capitalProvinceId: capital,
    provinces,
    labels,
  }
}

/** The distance from a point to the nearest edge of a polygon. */
function distanceToRing(p: Point, ring: readonly [number, number][]): number {
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]!
    const [bx, by] = ring[i]!
    const dx = bx - ax
    const dy = by - ay
    const t = Math.max(
      0,
      Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1)),
    )
    best = Math.min(best, Math.hypot(ax + t * dx - p.x, ay + t * dy - p.y))
  }
  return best
}

const keyOf = (name: string) => name.toLowerCase().replaceAll(' ', '_')

/** A distinct color per id: multiplying by an odd number is one-to-one on 24-bit values. */
const colorOf = (id: number) => (Math.imul(id, 0x9e3779b1) >>> 0) & 0xffffff

/** Paints every pixel whose center lies in a cell with that cell's id. Throws if any pixel is left over. */
function rasterize(polygons: readonly [number, number][][]): Uint16Array {
  const labels = new Uint16Array(WIDTH * HEIGHT)
  polygons.forEach((polygon, i) => {
    const xs = polygon.map((p) => p[0])
    const ys = polygon.map((p) => p[1])
    const x0 = Math.max(0, Math.floor(Math.min(...xs)))
    const x1 = Math.min(WIDTH - 1, Math.ceil(Math.max(...xs)))
    const y0 = Math.max(0, Math.floor(Math.min(...ys)))
    const y1 = Math.min(HEIGHT - 1, Math.ceil(Math.max(...ys)))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (labels[y * WIDTH + x] === 0 && pointInRing(x + 0.5, y + 0.5, polygon)) {
          labels[y * WIDTH + x] = i + 1
        }
      }
    }
  })
  const gap = labels.indexOf(0)
  if (gap >= 0) throw new Error(`Pixel (${gap % WIDTH}, ${Math.floor(gap / WIDTH)}) is in no cell`)
  return labels
}

/**
 * Gives every piece smaller than MIN_PIECE_PIXELS (thin cell tips that fall between pixel centers) to the
 * province next to it, so the image has no stray pixels for the map loader to report.
 */
function absorbStrayPieces(labels: Uint16Array): void {
  const seen = new Uint8Array(labels.length)
  for (let start = 0; start < labels.length; start++) {
    if (seen[start]) continue
    const label = labels[start]!
    const piece = [start]
    seen[start] = 1
    let other = 0
    for (let k = 0; k < piece.length; k++) {
      const i = piece[k]!
      const x = i % WIDTH
      const around = [
        x > 0 ? i - 1 : -1,
        x < WIDTH - 1 ? i + 1 : -1,
        i >= WIDTH ? i - WIDTH : -1,
        i + WIDTH < labels.length ? i + WIDTH : -1,
      ]
      for (const n of around) {
        if (n < 0) continue
        if (labels[n] !== label) other ||= labels[n]!
        else if (!seen[n]) {
          seen[n] = 1
          piece.push(n)
        }
      }
    }
    if (piece.length < MIN_PIECE_PIXELS && other !== 0) {
      for (const i of piece) labels[i] = other
    }
  }
}

function pixelCounts(labels: Uint16Array, count: number): Uint32Array {
  const counts = new Uint32Array(count + 2)
  for (const label of labels) counts[label]!++
  return counts
}

/**
 * Paints a disc of `id` at the middle of a cell, shrinking it until it lies wholly inside the cell's pixels
 * (`inside`), so the lake is surrounded by one province and the island by one sea zone.
 */
function paintDisc(
  labels: Uint16Array,
  polygon: readonly [number, number][],
  radius: number,
  inside: number,
  id: number,
): void {
  const c = ringCentroid(polygon)
  for (let r = radius; r >= 10; r -= 5) {
    const pixels: number[] = []
    let fits = true
    for (let y = Math.floor(c.y - r) - 1; y <= c.y + r + 1 && fits; y++) {
      for (let x = Math.floor(c.x - r) - 1; x <= c.x + r + 1; x++) {
        const d = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y)
        if (d > r + 1.5) continue
        // The disc and a one-pixel ring around it must be inside, so the disc touches nothing else.
        if (labels[y * WIDTH + x] !== inside) {
          fits = false
          break
        }
        if (d <= r) pixels.push(y * WIDTH + x)
      }
    }
    if (fits) {
      for (const i of pixels) labels[i] = id
      return
    }
  }
  throw new Error(`No room for a disc in province ${inside}`)
}

/** The start date the placeholder scenario uses. */
const START_DATE = { year: 149, month: 1, day: 1 }

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`

/**
 * The pack files the placeholder map writes, by pack path: the image, the province and region lists, the
 * countries, the 149 scenario and the English names. Each entry sits on one line, so a diff shows what
 * moved.
 */
export function placeholderPackFiles(world: PlaceholderWorld): Record<string, string | Uint8Array> {
  const lines = (items: readonly string[], indent: string) =>
    items.map((item) => `${indent}${item}`).join(',\n')
  const province = (p: DraftProvince) =>
    JSON.stringify({
      id: p.key,
      color: hex(p.color),
      kind: p.kind,
      terrain: p.terrain,
      features: p.features,
      region: p.region,
    })
  const country = (c: Omit<Country, 'capital'>) =>
    JSON.stringify({ id: c.id, color: c.color, playable: c.playable })
  const owners = world.provinces
    .filter((p) => p.owner !== null)
    .map((p) => `${JSON.stringify(p.key)}: ${JSON.stringify(p.owner)}`)
  const capital = world.provinces[world.capitalProvinceId - 1]!
  const yaml = [
    '# Written by `pnpm map:generate`; change the generator, not this file.',
    'country:',
    ...world.countries.flatMap((c) => [`  ${c.id}:`, `    name: ${JSON.stringify(c.name)}`]),
    'province:',
    ...world.provinces.flatMap((p) => [`  ${p.key}:`, `    name: ${JSON.stringify(p.name)}`]),
    'region:',
    ...world.regions.flatMap((r) => [`  ${r.id}:`, `    name: ${JSON.stringify(r.name)}`]),
    '',
  ]
  const rgb = new Uint8Array(world.labels.length * 3)
  world.labels.forEach((label, i) => {
    const color = world.provinces[label - 1]!.color
    rgb[i * 3] = color >> 16
    rgb[i * 3 + 1] = (color >> 8) & 0xff
    rgb[i * 3 + 2] = color & 0xff
  })
  return {
    'map/provinces.png': encode({
      width: world.width,
      height: world.height,
      data: rgb,
      channels: 3,
      depth: 8,
    }),
    'map/provinces.json': [
      '{',
      '  "provinces": [',
      lines(world.provinces.map(province), '    '),
      '  ]',
      '}',
      '',
    ].join('\n'),
    'map/regions.json': [
      '{',
      '  "regions": [',
      lines(
        world.regions.map((r) => JSON.stringify({ id: r.id })),
        '    ',
      ),
      '  ]',
      '}',
      '',
    ].join('\n'),
    'common/countries.json': [
      '{',
      '  "countries": [',
      lines(world.countries.map(country), '    '),
      '  ]',
      '}',
      '',
    ].join('\n'),
    'scenarios/149/scenario.json': [
      '{',
      `  "startDate": ${JSON.stringify(START_DATE)},`,
      `  "defaultCountry": ${JSON.stringify(capital.owner)},`,
      '  "owners": {',
      lines(owners, '    '),
      '  },',
      `  "capitals": { ${JSON.stringify(capital.owner)}: ${JSON.stringify(capital.key)} }`,
      '}',
      '',
    ].join('\n'),
    'localization/en/placeholder-map.yaml': yaml.join('\n'),
  }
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

function drawTerrain(random: () => number): BaseTerrain {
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
function assignOwners(provinces: DraftProvince[], starts: readonly number[]): void {
  const byId = new Map(provinces.map((p) => [p.id, p]))
  const queue: DraftProvince[] = []
  starts.forEach((id, r) => {
    const p = byId.get(id)!
    if (p.owner === null) {
      p.owner = COUNTRIES[r]!.id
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

/** The land masses: groups of land province ids connected through Voronoi neighbors. */
function landMasses(provinces: readonly DraftProvince[]): number[][] {
  const land = new Map(provinces.filter((p) => p.kind === 'land').map((p) => [p.id, p]))
  const seen = new Set<number>()
  const masses: number[][] = []
  for (const id of land.keys()) {
    if (seen.has(id)) continue
    const mass = [id]
    const stack = [id]
    seen.add(id)
    while (stack.length > 0) {
      for (const n of land.get(stack.pop()!)!.neighbors) {
        if (land.has(n) && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
          mass.push(n)
        }
      }
    }
    masses.push(mass)
  }
  return masses
}
