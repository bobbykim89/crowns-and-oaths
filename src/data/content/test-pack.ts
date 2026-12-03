import type { PackFiles } from './pack-files'

// A tiny, valid content pack for tests: two countries, three land provinces in a row above one sea zone,
// a full calendar, one wiki topic with one article. Only tests import this file.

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

const square = (x: number) => [
  [x, 0],
  [x + 100, 0],
  [x + 100, 100],
  [x, 100],
]

export const TEST_CALENDAR = { months: MONTHS.map(([id, days]) => ({ id, days })) }

export const TEST_PROVINCES = {
  width: 300,
  height: 200,
  provinces: [
    { id: 'a', kind: 'land', terrain: 'plains', polygon: square(0), neighbors: ['b', 's'] },
    { id: 'b', kind: 'land', terrain: 'hills', polygon: square(100), neighbors: ['a', 'c', 's'] },
    { id: 'c', kind: 'land', terrain: 'forest', polygon: square(200), neighbors: ['b', 's'] },
    {
      id: 's',
      kind: 'sea',
      terrain: 'sea',
      polygon: [
        [0, 100],
        [300, 100],
        [300, 200],
        [0, 200],
      ],
      neighbors: ['a', 'b', 'c'],
    },
  ],
}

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
export function testPack(overrides: Readonly<Record<string, string | null>> = {}): PackFiles {
  const files: Record<string, string> = {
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
