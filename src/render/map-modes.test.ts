import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import type { Province } from '../data/content/game-map'
import {
  brighten,
  countryColorMap,
  dashes,
  DOMESTIC_ROUTE,
  dominanceColor,
  legitimacyColor,
  mapColors,
  provinceColor,
  relationshipColor,
  stabilityColor,
} from './map-modes'

const realms = mapColors({
  countries: [
    { id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true, stars: 1, capital: null },
  ],
  terrains: [
    { id: 'plains', color: '#9bbf6a' },
    { id: 'forest', color: '#3f7f3f' },
    { id: 'desert', color: '#d8c27a' },
    { id: 'sea', color: '#2f5f8f' },
  ],
  luxuries: [{ id: 'spices', name: 'Spices', color: '#d9622b' }],
})
const land = (p: Partial<Province>): Province => ({
  id: 1,
  key: 'x',
  name: 'X',
  kind: 'land',
  terrain: 'forest',
  features: [],
  region: 'r',
  luxury: null,
  owner: 'A',
  pieces: [],
  neighbors: [],
  center: [0, 0],
  ...p,
})

/** A province colored by the owner the map data gives it. */
type AfterOwner =
  Parameters<typeof provinceColor> extends [unknown, unknown, ...infer R] ? R : never
const colorOf = (p: Province, ...rest: AfterOwner) => provinceColor(p, p.owner, ...rest)

test('country colors are parsed from #rrggbb', () => {
  expect(
    countryColorMap([
      { id: 'B', name: 'Test Realm B', color: '#4F81BD', playable: true, stars: 1, capital: null },
    ]).get('B'),
  ).toBe(0x4f81bd)
})

test('political colors land by owner, sea blue, unowned grey', () => {
  expect(colorOf(land({}), 'political', realms)).toBe(0xc0504d)
  expect(colorOf(land({ kind: 'sea', terrain: 'sea', owner: null }), 'political', realms)).toBe(
    0x2f5f8f,
  )
  expect(colorOf(land({ owner: null }), 'political', realms)).toBe(0x7f7f7f)
})

test.each([
  ['plains', 0x9bbf6a],
  ['forest', 0x3f7f3f],
  ['desert', 0xd8c27a],
  ['sea', 0x2f5f8f],
])('terrain colors come from the map data: %s', (terrain, color) => {
  expect(colorOf(land({ terrain }), 'terrain', realms)).toBe(color)
})

test('wasteland is its own color in both modes', () => {
  const waste = land({ kind: 'wasteland', terrain: 'plains', owner: null, region: null })
  expect(colorOf(waste, 'political', realms)).toBe(0x4a4a4a)
  expect(colorOf(waste, 'terrain', realms)).toBe(0x4a4a4a)
})

test('brighten mixes toward white', () => {
  expect(brighten(0x000000, 0.25)).toBe(0x404040)
  expect(brighten(0xffffff, 0.25)).toBe(0xffffff)
  expect(brighten(0x804020, 0)).toBe(0x804020)
  expect(brighten(0xc0504d, 0.25)).toBe(0xd07c7a)
})

test('a country colored black is drawn black, not as unowned', () => {
  const black = mapColors({
    countries: [
      { id: 'K', name: 'Test Realm K', color: '#000000', playable: true, stars: 1, capital: null },
    ],
    terrains: [],
    luxuries: [],
  })
  expect(colorOf(land({ owner: 'K' }), 'political', black)).toBe(0x000000)
})

test('stability colors run red to yellow to green, and revolts are dark red', () => {
  expect(stabilityColor({ local: 0, revolt: false })).toBe(0xc0392b)
  expect(stabilityColor({ local: 50, revolt: false })).toBe(0xe6c229)
  expect(stabilityColor({ local: 100, revolt: false })).toBe(0x3c9a4a)
  expect(stabilityColor({ local: 25, revolt: false })).toBe(0xd37e2a)
  expect(stabilityColor({ local: 80, revolt: true })).toBe(0x5a0f12)
})

test('in stability mode, owned land takes its shade; unowned land, sea and wasteland keep theirs', () => {
  const shades = new Map([[1, { local: 100, revolt: false }]])
  expect(colorOf(land({}), 'stability', realms, shades)).toBe(0x3c9a4a)
  expect(colorOf(land({ id: 2, owner: null }), 'stability', realms, shades)).toBe(0x7f7f7f)
  expect(
    colorOf(land({ id: 3, kind: 'sea', terrain: 'sea', owner: null }), 'stability', realms),
  ).toBe(0x2f5f8f)
  const waste = land({ id: 4, kind: 'wasteland', owner: null, region: null })
  expect(colorOf(waste, 'stability', realms, shades)).toBe(0x4a4a4a)
})

test('the relationship mode colors by relationship, the player in its own color', () => {
  expect(relationshipColor(0)).toBe(0xc0392b)
  expect(relationshipColor(50)).toBe(0xe6c229)
  expect(relationshipColor(100)).toBe(0x3c9a4a)
  const relations = { values: new Map([['B', 100]]), player: 'A' }
  const mode = 'relationship'
  expect(colorOf(land({ owner: 'B' }), mode, realms, undefined, relations)).toBe(0x3c9a4a)
  expect(colorOf(land({}), mode, realms, undefined, relations)).toBe(0xc0504d)
  expect(colorOf(land({ owner: null }), mode, realms, undefined, relations)).toBe(0x7f7f7f)
  const sea = land({ kind: 'sea', terrain: 'sea', owner: null })
  expect(colorOf(sea, mode, realms, undefined, relations)).toBe(0x2f5f8f)
  expect(colorOf(land({ kind: 'wasteland', owner: null }), mode, realms)).toBe(0x4a4a4a)
})

test('the trade routes mode keeps political colors and lights domestic provinces', () => {
  const domestic = new Set([2])
  const color = (p: Partial<Province>) =>
    colorOf(land(p), 'tradeRoutes', realms, undefined, undefined, domestic)
  expect(color({ id: 1 })).toBe(0xc0504d)
  expect(color({ id: 2 })).toBe(DOMESTIC_ROUTE)
  expect(DOMESTIC_ROUTE).toBe(0xe0b040)
  expect(color({ id: 3, kind: 'sea', terrain: 'sea', owner: null })).toBe(0x2f5f8f)
  // Only in that mode.
  expect(colorOf(land({ id: 2 }), 'political', realms, undefined, undefined, domestic)).toBe(
    0xc0504d,
  )
})

test('dashes cut a line into segments ending at its end', () => {
  expect(dashes({ x: 0, y: 0 }, { x: 10, y: 0 }, 3, 1)).toEqual([
    [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
    ],
    [
      { x: 4, y: 0 },
      { x: 7, y: 0 },
    ],
    [
      { x: 8, y: 0 },
      { x: 10, y: 0 },
    ],
  ])
  expect(dashes({ x: 0, y: 0 }, { x: 0, y: 0 }, 3, 1)).toEqual([])
})

test("a province is colored by the owner it is given, not the map data's", () => {
  const p = land({ owner: 'A' })
  const other = mapColors({
    countries: [
      { id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true, stars: 1, capital: null },
      { id: 'Q', name: 'Test Realm Q', color: '#000080', playable: true, stars: 1, capital: null },
    ],
    terrains: [],
    luxuries: [],
  })
  expect(provinceColor(p, 'Q', 'political', other)).toBe(0x000080)
  expect(provinceColor(p, null, 'political', other)).toBe(0x7f7f7f)
})

test("F4 shades a sea zone from pale to the player's color by dominance and dims land", () => {
  const sea = land({ id: 7, kind: 'sea', terrain: 'sea', owner: null })
  const other = land({ id: 8, kind: 'sea', terrain: 'sea', owner: null })
  const dominance = { values: new Map([[7, 100]]), player: 'A' }
  const shade = (p: Province, values = dominance) =>
    colorOf(p, 'navalDominance', realms, undefined, undefined, undefined, values)
  expect(shade(sea)).toBe(0xc0504d)
  // No dominance: pale sea, lighter than the political sea.
  const pale = shade(other)
  expect(pale).toBe(dominanceColor(0, 0xc0504d))
  expect(pale).not.toBe(0x2f5f8f)
  // Halfway is between the two, channel by channel.
  const half = shade(sea, { values: new Map([[7, 50]]), player: 'A' })
  for (const shift of [16, 8, 0]) {
    const c = (n: number) => (n >> shift) & 0xff
    expect(c(half)).toBe(Math.round((c(pale) + c(0xc0504d)) / 2))
  }
  // Land is its political color, dimmed; wasteland stays.
  const dimmed = shade(land({}))
  expect(dimmed).not.toBe(0xc0504d)
  expect((dimmed >> 16) & 0xff).toBeLessThan(0xc0)
  expect(shade(land({ kind: 'wasteland' }))).toBe(
    colorOf(land({ kind: 'wasteland' }), 'political', realms),
  )
})

test('legitimacy colors run on the stability scale; land with no value is grey', () => {
  expect(legitimacyColor(0)).toBe(0xc0392b)
  expect(legitimacyColor(50)).toBe(0xe6c229)
  expect(legitimacyColor(100)).toBe(0x3c9a4a)
  const legitimacy = new Map([[1, 25]])
  const color = (p: Province) =>
    provinceColor(
      p,
      p.owner,
      'legitimacy',
      realms,
      undefined,
      undefined,
      undefined,
      undefined,
      legitimacy,
    )
  expect(color(land({}))).toBe(0xd37e2a)
  expect(color(land({ id: 2 }))).toBe(0x7f7f7f)
  expect(color(land({ id: 3, kind: 'sea', terrain: 'sea', owner: null }))).toBe(0x2f5f8f)
})

test("faction select greys countries that can't be played", () => {
  const world = mapColors({
    countries: [
      { id: 'seirone', name: 'Seirone', color: '#3b6fc4', playable: true, stars: 1, capital: null },
      {
        id: 'eccitia',
        name: 'Eccitia',
        color: '#c0504d',
        playable: false,
        stars: null,
        capital: null,
      },
    ],
    terrains: [],
    luxuries: [],
  })
  expect(world.playable).toEqual(new Set(['seirone']))
  expect(colorOf(land({ owner: 'seirone' }), 'factionSelect', world)).toBe(0x3b6fc4)
  const dimmed = colorOf(land({ owner: 'eccitia' }), 'factionSelect', world)
  expect(dimmed).not.toBe(0xc0504d)
  // As the naval mode dims land: the same mix toward dark grey.
  expect(dimmed).toBe(colorOf(land({ owner: 'eccitia' }), 'navalDominance', world))
  // Sea and unowned land as in political mode.
  const sea = land({ kind: 'sea', terrain: 'sea', owner: null })
  expect(colorOf(sea, 'factionSelect', world)).toBe(colorOf(sea, 'political', world))
  expect(colorOf(land({ owner: null }), 'factionSelect', world)).toBe(0x7f7f7f)
})

test('the luxuries mode colors a province by its own luxury; the rest is grey, sea and wasteland as ever', () => {
  expect(colorOf(land({ luxury: 'spices' }), 'luxuries', realms)).toBe(0xd9622b)
  // Whoever owns it, or nobody.
  expect(colorOf(land({ luxury: 'spices', owner: null }), 'luxuries', realms)).toBe(0xd9622b)
  expect(colorOf(land({}), 'luxuries', realms)).toBe(0x7f7f7f)
  expect(colorOf(land({ kind: 'sea', terrain: 'sea', owner: null }), 'luxuries', realms)).toBe(
    0x2f5f8f,
  )
  expect(colorOf(land({ kind: 'wasteland', owner: null }), 'luxuries', realms)).toBe(0x4a4a4a)
  // No other mode shows it.
  expect(colorOf(land({ luxury: 'spices' }), 'political', realms)).toBe(0xc0504d)
})

test("the base game's luxuries have a color each, none of them the grey, the sea or the wasteland", async () => {
  const { map } = await loadBaseContent()
  const { luxuries } = mapColors(map)
  expect(luxuries.size).toBe(18)
  const colors = [...luxuries.values(), 0x7f7f7f, 0x2f5f8f, 0x4a4a4a]
  expect(new Set(colors).size).toBe(21)
})
