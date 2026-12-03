import { encode } from 'fast-png'
import type { PackFiles } from './pack-files'

// A tiny, valid content pack for tests: two countries, three land provinces in a row above one sea zone with
// a lake in the third, two regions, a full calendar, one wiki topic with one article. Only tests import it.

const MONTHS: readonly [string, number, string][] = [
  ['january', 31, 'January'],
  ['february', 28, 'February'],
  ['march', 31, 'March'],
  ['april', 30, 'April'],
  ['may', 31, 'May'],
  ['june', 30, 'June'],
  ['july', 31, 'July'],
  ['august', 31, 'August'],
  ['september', 30, 'September'],
  ['october', 31, 'October'],
  ['november', 30, 'November'],
  ['december', 31, 'December'],
]

export const TEST_CALENDAR = { months: MONTHS.map(([id, days]) => ({ id, days })) }

/** Each test province's color in the image. */
export const TEST_COLORS = {
  a: '#100000',
  b: '#200000',
  c: '#300000',
  s: '#000040',
  l: '#000080',
} as const

/**
 * The test map image, 15 x 10: land a, b and c side by side in rows 0-5 (5 pixels wide each), sea s in
 * rows 6-9, and a 3 x 3 lake l inside c (columns 11-13, rows 1-3). `paint` may change pixels first.
 */
export function testImage(
  paint?: (set: (x: number, y: number, color: string) => void) => void,
): Uint8Array {
  const width = 15
  const height = 10
  const data = new Uint8Array(width * height * 3)
  const set = (x: number, y: number, color: string) => {
    const value = Number.parseInt(color.slice(1), 16)
    const i = (y * width + x) * 3
    data[i] = value >> 16
    data[i + 1] = (value >> 8) & 0xff
    data[i + 2] = value & 0xff
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const land = x < 5 ? TEST_COLORS.a : x < 10 ? TEST_COLORS.b : TEST_COLORS.c
      set(x, y, y >= 6 ? TEST_COLORS.s : land)
    }
  }
  for (let y = 1; y <= 3; y++) for (let x = 11; x <= 13; x++) set(x, y, TEST_COLORS.l)
  paint?.(set)
  return encode({ width, height, data, channels: 3, depth: 8 })
}

export const TEST_PROVINCES = {
  provinces: [
    {
      id: 'a',
      color: TEST_COLORS.a as string,
      kind: 'land',
      terrain: 'plains',
      features: ['river'],
      region: 'west',
    },
    {
      id: 'b',
      color: TEST_COLORS.b as string,
      kind: 'land',
      terrain: 'hills',
      features: [] as string[],
      region: 'west',
    },
    {
      id: 'c',
      color: TEST_COLORS.c as string,
      kind: 'land',
      terrain: 'forest',
      features: [] as string[],
      region: 'east',
    },
    {
      id: 's',
      color: TEST_COLORS.s as string,
      kind: 'sea',
      terrain: 'sea',
      features: [] as string[],
      region: null as string | null,
    },
    {
      id: 'l',
      color: TEST_COLORS.l as string,
      kind: 'sea',
      terrain: 'sea',
      features: [] as string[],
      region: null as string | null,
    },
  ],
}

export const TEST_TERRAIN = {
  terrains: [
    { id: 'plains', color: '#9bbf6a' },
    { id: 'hills', color: '#a89060' },
    { id: 'forest', color: '#3f7f3f' },
    { id: 'mountains', color: '#8a8a8a' },
    { id: 'sea', color: '#2f5f8f' },
  ],
  features: [{ id: 'river' }, { id: 'shore' }, { id: 'cold' }],
}

export const TEST_REGIONS = { regions: [{ id: 'west' }, { id: 'east' }] }

export const TEST_SCENARIO = {
  startDate: { year: 149, month: 1, day: 1 },
  defaultCountry: 'north',
  owners: { a: 'north', b: 'north', c: 'south' },
  capitals: { north: 'a', south: 'c' },
}

const ENGLISH = [
  'date:',
  '  format: "{day} {month} {year}"',
  'calendar:',
  '  month:',
  ...MONTHS.map(([id, , name]) => `    ${id}: ${name}`),
  'country:',
  '  north: { name: Northmark }',
  '  south: { name: Southvale }',
  'province:',
  '  a: { name: Alder }',
  '  b: { name: Brook }',
  '  c: { name: Cairn }',
  '  s: { name: Grey Sea }',
  '  l: { name: Still Lake }',
  'region:',
  '  west: { name: West Reach }',
  '  east: { name: East March }',
  'terrain:',
  '  plains: { name: Plains }',
  '  hills: { name: Hills }',
  '  forest: { name: Forest }',
  '  mountains: { name: Mountains }',
  '  sea: { name: Sea }',
  'feature:',
  '  river: { name: River }',
  '  shore: { name: Shore }',
  '  cold: { name: Cold }',
  'wiki:',
  '  topic:',
  '    basics: Basics',
  '',
].join('\n')

const ARTICLE = [
  '---',
  'title: Introduction',
  'topic: basics',
  'order: 1',
  '---',
  '',
  'Hello.',
  '',
].join('\n')

const json = (value: unknown) => JSON.stringify(value, null, 2)

/** The test pack. An override replaces a file's text; `null` leaves the file out. */
export function testPack(
  overrides: Readonly<Record<string, string | Uint8Array | null>> = {},
): PackFiles {
  const files: Record<string, string | Uint8Array> = {
    'pack.json': json({ id: 'base', name: 'Test', version: '1' }),
    'common/calendar.json': json(TEST_CALENDAR),
    'common/speeds.json': json({ daysPerSecond: [0.5, 1, 2, 5, 10] }),
    'common/countries.json': json({
      countries: [
        { id: 'north', color: '#112233', playable: true },
        { id: 'south', color: '#445566', playable: false },
      ],
    }),
    'map/provinces.json': json(TEST_PROVINCES),
    'map/provinces.png': testImage(),
    'map/regions.json': json(TEST_REGIONS),
    'common/terrain.json': json(TEST_TERRAIN),
    'scenarios/149/scenario.json': json(TEST_SCENARIO),
    'wiki/topics.json': json({ start: 'intro', topics: [{ id: 'basics' }] }),
    'wiki/en/intro.md': ARTICLE,
    'localization/en/test.yaml': ENGLISH,
  }
  for (const [path, text] of Object.entries(overrides)) {
    if (text === null) delete files[path]
    else files[path] = text
  }
  return files
}

/** The test pack with one JSON file changed by `edit`, which receives a copy of the file's value. */
export function testPackWith<T>(path: string, value: T, edit: (copy: T) => void): PackFiles {
  const copy = structuredClone(value)
  edit(copy)
  return testPack({ [path]: json(copy) })
}
