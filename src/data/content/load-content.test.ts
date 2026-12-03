import { expect, test, vi } from 'vitest'
import { loadContent, type ContentResult, type GameContent } from './load-content'
import {
  TEST_CALENDAR,
  TEST_COLORS,
  TEST_PROVINCES,
  TEST_REGIONS,
  TEST_SCENARIO,
  TEST_TERRAIN,
  testImage,
  testPack,
  testPackWith,
} from './test-pack'

const SCENARIO = 'scenarios/149/scenario.json'
const PROVINCES = 'map/provinces.json'

function loaded(result: ContentResult): GameContent {
  if (!result.ok) throw new Error(`expected the pack to load:\n${result.problems.join('\n')}`)
  return result.content
}

function problems(result: ContentResult): readonly string[] {
  if (result.ok) throw new Error('expected problems, but the pack loaded')
  return result.problems
}

const scenarioWith = (edit: (s: typeof TEST_SCENARIO) => void) =>
  loadContent(testPackWith(SCENARIO, TEST_SCENARIO, edit))
const provincesWith = (edit: (m: typeof TEST_PROVINCES) => void) =>
  loadContent(testPackWith(PROVINCES, TEST_PROVINCES, edit))

test('a minimal pack loads', () => {
  const content = loaded(loadContent(testPack()))
  expect(content.pack).toEqual({ id: 'base', name: 'Test', version: '1' })
  const { map } = content
  expect(map.provinces.map((p) => [p.id, p.key, p.name, p.kind, p.owner, p.region])).toEqual([
    [1, 'a', 'Alder', 'land', 'north', 'west'],
    [2, 'b', 'Brook', 'land', 'north', 'west'],
    [3, 'c', 'Cairn', 'land', 'south', 'east'],
    [4, 's', 'Grey Sea', 'sea', null, null],
    [5, 'l', 'Still Lake', 'sea', null, null],
  ])
  expect(map.provinces.map((p) => p.neighbors)).toEqual([
    [2, 4],
    [1, 3, 4],
    [2, 4, 5],
    [1, 2, 3],
    [3],
  ])
  expect(map.provinces.map((p) => p.features)).toEqual([
    ['river', 'shore'],
    ['shore'],
    ['shore'],
    [],
    [],
  ])
  expect(map.provinces[2]!.pieces).toHaveLength(1)
  expect(map.provinces[2]!.pieces[0]!.holes).toHaveLength(1)
  expect(map.provinces[0]!.center).toEqual([2.5, 3])
  expect([map.width, map.height]).toEqual([15, 10])
  expect([map.grid[0], map.grid[2 * 15 + 12], map.grid[9 * 15]]).toEqual([1, 5, 4])
  expect(map.capitalProvinceId).toBe(1)
  expect(map.regions).toEqual([
    { id: 'west', name: 'West Reach' },
    { id: 'east', name: 'East March' },
  ])
  expect(map.terrains.find((t) => t.id === 'hills')).toEqual({ id: 'hills', color: '#a89060' })
  expect(map.features).toEqual(['river', 'shore', 'cold'])
  expect(map.borders.length).toBeGreaterThan(0)
  expect(map.countries).toEqual([
    { id: 'north', name: 'Northmark', color: '#112233', playable: true, capital: 1 },
    { id: 'south', name: 'Southvale', color: '#445566', playable: false, capital: 3 },
  ])
  expect(content.defaultCountry).toBe('north')
  expect(content.rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
  expect(content.rules.calendar.months[1]).toEqual({ id: 'february', days: 28 })
  expect(content.speeds).toEqual([0.5, 1, 2, 5, 10])
  expect(content.wiki.start).toBe('intro')
  expect(content.wiki.topics).toEqual([{ id: 'basics', title: 'Basics' }])
  expect(content.wiki.sources.map((s) => s.id)).toEqual(['intro'])
  expect(content.text.t('calendar.month.march')).toBe('March')
})

test('a missing file is reported by name', () => {
  expect(problems(loadContent(testPack({ 'common/speeds.json': null })))).toContain(
    'common/speeds.json: (file): missing',
  )
})

test('invalid JSON is reported with the file', () => {
  const found = problems(loadContent(testPack({ 'common/countries.json': '{' })))
  expect(found[0]).toMatch(/^common\/countries\.json: \(file\): not valid JSON/)
})

test('a byte-order mark at the start of a file is ignored', () => {
  const files = testPack()
  const withBom = testPack({
    'pack.json': `\uFEFF${files['pack.json']!}`,
    'localization/en/test.yaml': `\uFEFF${files['localization/en/test.yaml']!}`,
  })
  expect(loadContent(withBom).ok).toBe(true)
})

test('schema errors name the file and field', () => {
  const found = problems(
    loadContent(
      testPack({
        'common/countries.json': JSON.stringify({
          countries: [{ id: 'north', color: 'red', playable: true }],
        }),
      }),
    ),
  )
  expect(found[0]).toMatch(/^common\/countries\.json: countries\.0\.color: /)
})

test('pack.json is checked', () => {
  const found = problems(
    loadContent(
      testPack({ 'pack.json': JSON.stringify({ id: 'Base!', name: 'x', version: '1' }) }),
    ),
  )
  expect(found[0]).toMatch(/^pack\.json: id: /)
})

test('a duplicate province id', () => {
  expect(provincesWith((m) => (m.provinces[1]!.id = 'a'))).toMatchObject({
    problems: expect.arrayContaining([`${PROVINCES}: provinces.1.id: duplicate province "a"`]),
  })
})

test('kind and terrain agree', () => {
  const found = problems(provincesWith((m) => (m.provinces[0]!.terrain = 'sea')))
  expect(found).toContain(`${PROVINCES}: provinces.0.terrain: kind and terrain disagree`)
})

test('an owner that is not a province', () => {
  const found = problems(scenarioWith((s) => Object.assign(s.owners, { zz: 'north' })))
  expect(found).toContain(`${SCENARIO}: owners.zz: unknown province`)
})

test('an owner that is not a country', () => {
  const found = problems(scenarioWith((s) => (s.owners.a = 'nobody')))
  expect(found).toContain(`${SCENARIO}: owners.a: unknown country "nobody"`)
})

test('a sea zone cannot be owned', () => {
  const found = problems(scenarioWith((s) => Object.assign(s.owners, { s: 'north' })))
  expect(found).toContain(`${SCENARIO}: owners.s: a sea zone can't be owned`)
})

test('a country the scenario gives no capital has none', () => {
  const content = loaded(scenarioWith((s) => delete (s.capitals as Record<string, string>).south))
  expect(content.map.countries.map((c) => [c.id, c.capital])).toEqual([
    ['north', 1],
    ['south', null],
  ])
})

test('a capital of an unknown country', () => {
  const found = problems(scenarioWith((s) => Object.assign(s.capitals, { nobody: 'b' })))
  expect(found).toContain(`${SCENARIO}: capitals.nobody: unknown country`)
})

test('a capital must be a land province its country owns', () => {
  expect(problems(scenarioWith((s) => (s.capitals.north = 'c')))).toContain(
    `${SCENARIO}: capitals.north: "c" is not a land province owned by north`,
  )
  expect(problems(scenarioWith((s) => (s.capitals.north = 's')))).toContain(
    `${SCENARIO}: capitals.north: "s" is not a land province owned by north`,
  )
})

test('the default country must exist', () => {
  const found = problems(scenarioWith((s) => (s.defaultCountry = 'nobody')))
  expect(found).toContain(`${SCENARIO}: defaultCountry: unknown country "nobody"`)
})

test('the default country must have a capital', () => {
  const found = problems(
    scenarioWith((s) => delete (s.capitals as Partial<typeof s.capitals>).north),
  )
  expect(found).toContain(`${SCENARIO}: defaultCountry: north has no capital`)
})

test('a key the data needs must exist in English', () => {
  const english = testPack()['localization/en/test.yaml'] as string
  const found = problems(
    loadContent(
      testPack({
        'localization/en/test.yaml': english.replace('  south: { name: Southvale }\n', ''),
      }),
    ),
  )
  expect(found).toEqual(['localization/en: country.south.name: missing'])
})

test('a YAML syntax error is reported with its line', () => {
  const found = problems(loadContent(testPack({ 'localization/en/test.yaml': 'a: b\nc: d: e\n' })))
  expect(found[0]).toMatch(/^localization\/en\/test\.yaml: line 2: /)
})

test('the start article must exist', () => {
  const found = problems(
    loadContent(
      testPack({
        'wiki/topics.json': JSON.stringify({ start: 'nope', topics: [{ id: 'basics' }] }),
      }),
    ),
  )
  expect(found).toContain('wiki/topics.json: start: no article "nope"')
})

// The calendar and speed rules from Phase 3, now in the pack.

const calendarWith = (edit: (c: typeof TEST_CALENDAR) => void) =>
  problems(loadContent(testPackWith('common/calendar.json', TEST_CALENDAR, edit)))

test('the calendar has 12 months', () => {
  const found = calendarWith((c) => c.months.push({ id: 'extra', days: 30 }))
  expect(found[0]).toMatch(/^common\/calendar\.json: months: /)
})

test('a month has 28 to 31 days', () => {
  const found = calendarWith((c) => (c.months[0]!.days = 32))
  expect(found[0]).toMatch(/^common\/calendar\.json: months\.0\.days: /)
})

test('the year has 365 days', () => {
  const found = calendarWith((c) => (c.months[1]!.days = 27))
  expect(found).toContain('common/calendar.json: months: the year must have 365 days, not 364')
})

test('month ids are unique', () => {
  const found = calendarWith((c) => (c.months[1]!.id = 'january'))
  expect(found).toContain('common/calendar.json: months.1.id: duplicate month "january"')
})

test('the start date must exist in the calendar', () => {
  const found = problems(scenarioWith((s) => (s.startDate = { year: 149, month: 2, day: 30 })))
  expect(found).toContain(`${SCENARIO}: startDate: this date is not in the calendar`)
})

test('speeds increase from x1 to x5', () => {
  const found = problems(
    loadContent(testPack({ 'common/speeds.json': '{"daysPerSecond":[1,0.5,2,5,10]}' })),
  )
  expect(found).toContain(
    'common/speeds.json: daysPerSecond: speeds must be strictly increasing from x1 to x5',
  )
})

test('a speed must be positive', () => {
  const found = problems(
    loadContent(testPack({ 'common/speeds.json': '{"daysPerSecond":[0,1,2,5,10]}' })),
  )
  expect(found[0]).toMatch(/^common\/speeds\.json: daysPerSecond\.0: /)
})

test('every problem is reported, not just the first', () => {
  const found = problems(
    loadContent(testPack({ 'common/speeds.json': '{', 'common/countries.json': '{' })),
  )
  expect(found).toHaveLength(2)
})

test('a missing English key the code asks for calls onMissingText', () => {
  const onMissingText = vi.fn()
  const content = loaded(loadContent(testPack(), { onMissingText }))
  expect(content.text.t('ui.nope')).toBe('ui.nope')
  expect(onMissingText).toHaveBeenCalledWith('ui.nope')
})

test('a duplicate country id', () => {
  const found = problems(
    loadContent(
      testPack({
        'common/countries.json': JSON.stringify({
          countries: [
            { id: 'north', color: '#112233', playable: true },
            { id: 'north', color: '#445566', playable: false },
          ],
        }),
      }),
    ),
  )
  expect(found).toContain('common/countries.json: countries.1.id: duplicate country "north"')
})

test('a duplicate wiki topic id', () => {
  const found = problems(
    loadContent(
      testPack({
        'wiki/topics.json': JSON.stringify({
          start: 'intro',
          topics: [{ id: 'basics' }, { id: 'basics' }],
        }),
      }),
    ),
  )
  expect(found).toContain('wiki/topics.json: topics.1.id: duplicate topic "basics"')
})

test('a binary file where text is expected is a problem', () => {
  const found = problems(loadContent({ ...testPack(), 'common/speeds.json': new Uint8Array([1]) }))
  expect(found).toContain('common/speeds.json: (file): not a text file')
})

// The province image and what goes with it.

const PNG = 'map/provinces.png'
const withImage = (paint: Parameters<typeof testImage>[0]) =>
  loadContent(testPack({ [PNG]: testImage(paint) }))

test('two provinces with one color', () => {
  const found = problems(provincesWith((m) => (m.provinces[1]!.color = TEST_COLORS.a)))
  expect(found).toContain(`${PROVINCES}: provinces.1.color: duplicate color #100000 (also "a")`)
})

test('a province with no pixels', () => {
  const found = problems(
    provincesWith((m) =>
      m.provinces.push({
        id: 'z',
        color: '#ffffff',
        kind: 'sea',
        terrain: 'sea',
        features: [],
        region: null,
      }),
    ),
  )
  expect(found).toContain(`${PROVINCES}: provinces.5: no pixels in map/provinces.png`)
})

test('a color in the image with no province, reported once per color', () => {
  const found = problems(
    withImage((set) => {
      set(0, 0, '#abcdef')
      set(1, 0, '#abcdef')
    }),
  )
  expect(found).toEqual([`${PNG}: pixel (0, 0): color #abcdef has no province (2 pixels)`])
})

test('many stray colors are reported in at most 21 lines', () => {
  const found = problems(
    withImage((set) => {
      for (let i = 0; i < 30; i++)
        set(i % 15, 6 + Math.floor(i / 15), `#ff00${(i + 16).toString(16)}`)
    }),
  )
  expect(found).toHaveLength(21)
  expect(found[20]).toBe(`${PNG}: and 10 more colors with no province`)
})

test('a piece too small to be meant is reported as stray', () => {
  const found = problems(withImage((set) => set(7, 8, TEST_COLORS.a)))
  expect(found).toContain(
    `${PNG}: pixel (7, 8): a piece of "a" only 1 pixel big; usually stray anti-aliasing`,
  )
})

test('an unknown terrain', () => {
  const found = problems(provincesWith((m) => (m.provinces[0]!.terrain = 'lava')))
  expect(found).toContain(`${PROVINCES}: provinces.0.terrain: unknown terrain "lava"`)
})

test('an unknown feature, and shore listed by hand', () => {
  const found = problems(provincesWith((m) => (m.provinces[0]!.features = ['volcano', 'shore'])))
  expect(found).toContain(`${PROVINCES}: provinces.0.features: unknown feature "volcano"`)
  expect(found).toContain(
    `${PROVINCES}: provinces.0.features: "shore" is worked out from the map; don't list it`,
  )
})

test('regions: land needs one, others have none, and it must exist', () => {
  expect(problems(provincesWith((m) => (m.provinces[0]!.region = null)))).toContain(
    `${PROVINCES}: provinces.0.region: a land province needs a region`,
  )
  expect(problems(provincesWith((m) => (m.provinces[3]!.region = 'west')))).toContain(
    `${PROVINCES}: provinces.3.region: only land provinces have a region`,
  )
  expect(problems(provincesWith((m) => (m.provinces[0]!.region = 'north_pole')))).toContain(
    `${PROVINCES}: provinces.0.region: unknown region "north_pole"`,
  )
})

test('wasteland cannot be owned', () => {
  const found = problems(
    loadContent(
      testPack({
        [PROVINCES]: JSON.stringify({
          provinces: TEST_PROVINCES.provinces.map((p) =>
            p.id === 'b' ? { ...p, kind: 'wasteland', region: null } : p,
          ),
        }),
      }),
    ),
  )
  expect(found).toContain(`${SCENARIO}: owners.b: wasteland can't be owned`)
})

test('terrain.json needs sea and shore', () => {
  const found = problems(
    loadContent(
      testPackWith('common/terrain.json', TEST_TERRAIN, (t) => {
        t.terrains = t.terrains.filter((x) => x.id !== 'sea')
        t.features = t.features.filter((x) => x.id !== 'shore')
      }),
    ),
  )
  expect(found).toContain('common/terrain.json: terrains: needs a "sea" terrain')
  expect(found).toContain('common/terrain.json: features: needs a "shore" feature')
})

test('region, terrain and feature names must exist in English', () => {
  const found = problems(
    loadContent(
      testPackWith('map/regions.json', TEST_REGIONS, (r) => r.regions.push({ id: 'north' })),
    ),
  )
  expect(found).toEqual(['localization/en: region.north.name: missing'])
})

test('a broken image is reported, not traced', () => {
  const found = problems(loadContent(testPack({ [PNG]: new Uint8Array([1, 2, 3]) })))
  expect(found).toEqual([`${PNG}: (file): not a PNG image`])
})
