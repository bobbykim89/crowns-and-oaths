import { expect, test, vi } from 'vitest'
import { fixed, ONE, pairKey, percent } from '../../sim'
import {
  contentInLanguage,
  loadContent,
  type ContentResult,
  type GameContent,
} from './load-content'
import {
  TEST_AI,
  TEST_ADVISORS,
  TEST_BUILDINGS,
  TEST_CALENDAR,
  TEST_DECISIONS,
  TEST_RELATIONS,
  TEST_DYNASTIES,
  TEST_DYNASTY,
  TEST_EVENTS,
  TEST_TRAITS,
  TEST_TRADE,
  TEST_UNITS,
  TEST_ROSTERS,
  TEST_MILITARY,
  TEST_ARMIES,
  TEST_FLEETS,
  TEST_CLAIMS,
  TEST_COLORS,
  TEST_ECONOMY,
  TEST_EVENTS_CONFIG,
  TEST_GOVERNMENT,
  TEST_PROVINCES,
  TEST_REGIONS,
  TEST_SCENARIO,
  TEST_TERRAIN,
  testImage,
  testPack,
  testPackWith,
  TEST_COUNTRIES,
  TEST_DIFFICULTY,
  TEST_FACTIONS,
  TEST_SHIPS,
  TEST_HERITAGE,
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
  expect(map.features).toEqual(['river', 'shore', 'cold', 'tropical', 'minerals'])
  expect(map.borders.length).toBeGreaterThan(0)
  expect(map.countries).toEqual([
    { id: 'north', name: 'Northmark', color: '#112233', playable: true, stars: 2, capital: 1 },
    { id: 'south', name: 'Southvale', color: '#445566', playable: false, stars: null, capital: 3 },
    {
      id: 'rebelland',
      name: 'Rebelland',
      color: '#778899',
      playable: false,
      stars: null,
      capital: null,
    },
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
  const content = loaded(
    scenarioWith((s) => {
      delete (s.capitals as Record<string, string>).south
      delete s.buildings.c // a royal palace needs a capital
    }),
  )
  expect(content.map.countries.map((c) => [c.id, c.capital])).toEqual([
    ['north', 1],
    ['south', null],
    ['rebelland', null],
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

test('every playable country has stars, and no other', () => {
  expect(problems(scenarioWith((s) => (s.stars = {})))).toContain(
    `${SCENARIO}: stars.north: missing: it can be played`,
  )
  expect(problems(scenarioWith((s) => (s.stars = { north: 2, nobody: 1 })))).toContain(
    `${SCENARIO}: stars.nobody: unknown country`,
  )
  expect(problems(scenarioWith((s) => (s.stars = { north: 2, south: 1 })))).toContain(
    `${SCENARIO}: stars.south: it can't be played`,
  )
  expect(problems(scenarioWith((s) => (s.stars = { north: 4 }))).join()).toContain('stars.north')
})

test("the limits on a start's reasons are checked", () => {
  const found = (edit: (d: typeof TEST_DIFFICULTY) => void) =>
    problems(loadContent(testPackWith('common/difficulty.json', TEST_DIFFICULTY, edit))).join('\n')
  expect(found((d) => (d.start.names = -1))).toContain('common/difficulty.json: start.names')
  expect(found((d) => delete (d.start as Partial<typeof d.start>).strongerTimes)).toContain(
    'common/difficulty.json: start.strongerTimes',
  )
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
            { id: 'north', color: '#112233', playable: true, government: 'none', roster: 'test' },
            { id: 'north', color: '#445566', playable: false, government: 'none', roster: 'test' },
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

test('the rules know the sea zones: their kind, sea neighbours and the land they touch', () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.seas.length).toBeGreaterThan(0)
  const keys = new Set(rules.seas.map((s) => s.key))
  for (const sea of rules.seas) {
    for (const n of sea.neighbors) {
      expect(keys.has(n)).toBe(true)
      expect(rules.seas.find((s) => s.key === n)!.neighbors).toContain(sea.key)
    }
    expect(sea.kind).toBe(sea.touches.length > 0 ? 'coastal' : 'deep')
  }
  for (const p of rules.provinces) {
    expect([...p.seaZones].sort()).toEqual(
      rules.seas
        .filter((s) => s.touches.includes(p.key))
        .map((s) => s.key)
        .sort(),
    )
  }
  expect(rules.provinces.some((p) => p.seaZones.length > 0)).toBe(true)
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

test('the economy loads into the rules as millionths', () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.economy.classes.tax.serfs).toBe(10_000)
  expect(rules.economy.classes.noblesShare).toBe(30_000)
  expect(rules.economy.corruption).toEqual({
    base: 200_000,
    cutPerInfrastructure: 100_000,
    max: 900_000,
  })
  expect(rules.economy.harvests.map((h) => [h.id, h.bonus, h.chance])).toEqual([
    ['bountiful', 200_000, 20],
    ['normal', 0, 65],
    ['poor', -200_000, 15],
  ])
  expect(rules.economy.population.surplusBonus).toBe(5_000)
  expect(rules.economy.start).toEqual({
    gold: 100_000_000,
    goods: 100_000_000,
    minerals: 0,
    equipment: 0,
    equipmentUpkeepMonths: 0,
    foodDays: 90,
  })
  expect(rules.farming.hills).toBe(-150_000)
  expect(rules.farming.river).toBe(500_000)
  expect(
    rules.provinces.map((p) => [
      p.key,
      rules.start.owners[p.key] ?? null,
      Object.values(rules.start.capitals).includes(p.key),
    ]),
  ).toEqual([
    ['a', 'north', true],
    ['b', 'north', false],
    ['c', 'south', true],
  ])
  expect(rules.provinces[0]!.features).toEqual(['river', 'shore'])
  expect(rules.countries).toEqual(['north', 'south', 'rebelland'])
  expect(rules.start.population.b).toBe(100000)
  expect(rules.start.infrastructure).toEqual({ a: 5, c: 5 })
  expect(rules.start.buildings).toEqual({ a: ['royal_palace'], c: ['royal_palace'] })
  expect(rules.infrastructure).toEqual({
    baseSlots: 4,
    maxLevel: 5,
    goldPerLevel: 50_000_000,
    goodsPerLevel: 20_000_000,
    days: 180,
  })
  const farm = rules.buildings.find((b) => b.id === 'farm')!
  expect(farm.stackable).toBe(true)
  expect(farm.effects.foodBonus).toBe(500_000)
  expect(farm.effects.workshop).toBeNull()
  expect(farm.inTerrain).toEqual({ mountains: { foodBonus: 300_000 } })
  expect(farm.where).toEqual({
    capital: false,
    features: [],
    anyFeatures: [],
    notTerrains: ['desert'],
    notFeatures: ['shore'],
  })
  expect(farm.cost).toEqual({ gold: 50_000_000, goods: 40_000_000, days: 120 })
  expect(rules.construction).toEqual({ goodsPerSpeed: 10_000_000 })
  expect(farm.upkeepPerMonth).toBe(0)
})

test.each<[string, (s: typeof TEST_SCENARIO) => void, string]>([
  [
    'a sea zone with a population',
    (s) => {
      s.population.s = 1000
    },
    `${SCENARIO}: population.s: "s" is not a land province`,
  ],
  [
    'a land province with none',
    (s) => {
      delete s.population.b
    },
    `${SCENARIO}: population: land province "b" has no population`,
  ],
  [
    'a population of 0',
    (s) => {
      s.population.b = 0
    },
    `${SCENARIO}: population.b`,
  ],
  [
    'infrastructure 6',
    (s) => {
      s.infrastructure.b = 6
    },
    `${SCENARIO}: infrastructure.b: level 6 is not 1 to 5`,
  ],
  [
    'infrastructure in a sea zone',
    (s) => {
      s.infrastructure.s = 2
    },
    `${SCENARIO}: infrastructure.s: "s" is not a land province`,
  ],
  [
    'an unknown building',
    (s) => {
      s.buildings.b = ['castle']
    },
    `${SCENARIO}: buildings.b: unknown building "castle"`,
  ],
  [
    'a palace outside a capital',
    (s) => {
      s.buildings.b = ['royal_palace']
    },
    `${SCENARIO}: buildings.b: royal_palace can't stand in "b"`,
  ],
  [
    'a second palace',
    (s) => {
      s.buildings.a = ['royal_palace', 'royal_palace']
    },
    `${SCENARIO}: buildings.a: only one royal_palace`,
  ],
  [
    'more buildings than slots',
    (s) => {
      s.buildings.b = ['farm', 'farm', 'farm', 'farm', 'farm']
    },
    `${SCENARIO}: buildings.b: 5 buildings in 4 slots`,
  ],
])('%s is a problem', (_, edit, expected) => {
  expect(problems(scenarioWith(edit))).toContainEqual(expect.stringContaining(expected))
})

test("a building where it can't stand is refused: a farm on a shore", () => {
  // Every test province touches the sea, and farms are not built on a shore.
  const found = problems(
    scenarioWith((s) => {
      s.buildings.b = ['farm']
    }),
  )
  expect(found).toContain(`${SCENARIO}: buildings.b: farm can't stand in "b"`)
})

test('harvest chances must add up to 100', () => {
  const found = problems(
    loadContent(
      testPackWith('common/economy.json', TEST_ECONOMY, (e) => {
        e.harvests[1]!.chance = 60
      }),
    ),
  )
  expect(found).toContain('common/economy.json: harvests: chances add up to 95, not 100')
})

test('buildings may only name terrains and features that exist', () => {
  const found = problems(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        b.buildings[1]!.where = { notTerrains: ['tundra'], notFeatures: ['shore'] }
        b.buildings[1]!.inTerrain = { swamp: { foodPercent: 10 } }
      }),
    ),
  )
  expect(found).toContain(
    'common/buildings.json: buildings.1.where.notTerrains: unknown terrain "tundra"',
  )
  expect(found).toContain('common/buildings.json: buildings.1.inTerrain: unknown terrain "swamp"')
})

test("construction's goods per speed may be a fraction", () => {
  const half = loadContent(
    testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
      b.construction.goodsPerSpeed = 0.5
    }),
  )
  expect(half.ok ? half.content.rules.construction : problems(half)).toEqual({
    goodsPerSpeed: 500_000,
  })
})

test("construction's goods per speed is a positive number", () => {
  const zero = problems(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        b.construction.goodsPerSpeed = 0
      }),
    ),
  )
  expect(zero.some((p) => p.startsWith('common/buildings.json: construction.goodsPerSpeed'))).toBe(
    true,
  )
  const missing = problems(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        delete (b as { construction?: unknown }).construction
      }),
    ),
  )
  expect(missing.some((p) => p.startsWith('common/buildings.json: construction'))).toBe(true)
})

test("a building's jobs must be whole and not negative", () => {
  for (const bad of [-1, 1.5]) {
    const found = problems(
      loadContent(
        testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
          ;(b.buildings[1] as Record<string, unknown>).jobs = { lowWage: bad }
        }),
      ),
    )
    expect(
      found.some((p) => p.startsWith('common/buildings.json: buildings.1.jobs.lowWage')),
      String(bad),
    ).toBe(true)
  }
})

test("classes' needs, the market's values and contentment load as millionths", () => {
  const { rules } = loaded(
    loadContent(
      testPackWith('common/economy.json', TEST_ECONOMY, (e) => {
        e.classes.needsPerDay = {
          goods: {
            slaves: 0.0001,
            serfs: 0.0002,
            lowWage: 0.0005,
            middle: 0.002,
            elites: 0.004,
            nobles: 0.005,
          },
          luxuries: { middle: 0.01, elites: 0.03, nobles: 0.05 },
        }
        e.market = { goldPercent: 20, goodsValue: 2.7, luxuriesValue: 0.025 }
      }),
    ),
  )
  expect(rules.economy.classes.needs.goods.serfs).toBe(200)
  expect(rules.economy.classes.needs.goods.nobles).toBe(5000)
  // A class the data leaves out wants none.
  expect(rules.economy.classes.needs.luxuries.serfs).toBe(0)
  expect(rules.economy.classes.needs.luxuries.nobles).toBe(50_000)
  expect(rules.economy.market).toEqual({
    goldShare: 200_000,
    goodsValue: 2_700_000,
    luxuriesValue: 25_000,
  })
  expect(rules.government.contentment).toEqual({
    happy: 10_000_000,
    unhappy: -20_000_000,
    happyTax: 100_000,
  })
})

test('a negative need is reported by name', () => {
  const found = problems(
    loadContent(
      testPackWith('common/economy.json', TEST_ECONOMY, (e) => {
        e.classes.needsPerDay.goods.serfs = -1
      }),
    ),
  )
  expect(
    found.some((p) => p.startsWith('common/economy.json: classes.needsPerDay.goods.serfs')),
  ).toBe(true)
})

test("a market's, an infirmary's and a growth effect load", () => {
  const { rules } = loaded(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        // The palace: research scales no farm's market.
        b.buildings[0]!.effects = {
          ...(b.buildings[0]!.effects as Record<string, unknown>),
          marketSharePercent: 100,
          plagueCutPercent: 50,
          growthPercentPerYear: 0.25,
        }
      }),
    ),
  )
  const effects = rules.buildings[0]!.effects
  expect([effects.marketShare, effects.plagueCut, effects.growth]).toEqual([
    1_000_000, 500_000, 2500,
  ])
})

test("a building's effect and where it stands must exist in English", () => {
  const found = problems(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        b.buildings.push({ ...b.buildings[1]!, id: 'mill' })
      }),
    ),
  )
  expect(found).toContain('localization/en: building.mill.effect: missing')
  expect(found).toContain('localization/en: building.mill.where: missing')
})

test('building and harvest names must exist in English', () => {
  const found = problems(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        b.buildings.push({ ...b.buildings[1]!, id: 'mill' })
      }),
    ),
  )
  expect(found).toContain('localization/en: building.mill.name: missing')
})

const GOVERNMENT = 'common/government.json'
const governmentWith = (edit: (g: typeof TEST_GOVERNMENT) => void) =>
  loadContent(testPackWith(GOVERNMENT, TEST_GOVERNMENT, edit))

test('the government loads into the rules as millionths', () => {
  const { government } = loaded(loadContent(testPack())).rules
  expect(government.taxLevels.map((l) => l.id)).toEqual([
    'very_low',
    'low',
    'moderate',
    'high',
    'very_high',
  ])
  expect(government.taxLevels[4]).toEqual({ id: 'very_high', tax: 400_000, stability: -20_000_000 })
  expect(government.startTaxLevel).toBe('moderate')
  expect(government.stability).toEqual({
    base: 50_000_000,
    movePerMonth: 2_000_000,
    negativeTreasury: -10_000_000,
    harvests: { bountiful: 5_000_000, poor: -5_000_000 },
    effectPerPoint: 4_000,
  })
  expect(government.local).toEqual({ foodShortfall: -20_000_000 })
  expect(government.revolt).toEqual({ threshold: 30_000_000, riskPerPoint: 5_000 })
  expect(government.contentment).toEqual({
    happy: 10_000_000,
    unhappy: -20_000_000,
    happyTax: 100_000,
  })
})

test("a start tax level that isn't a level is a problem", () => {
  const found = problems(
    governmentWith((g) => {
      g.startTaxLevel = 'medium'
    }),
  )
  expect(found).toContain('common/government.json: startTaxLevel: unknown tax level "medium"')
})

test('a start tax level that changes tax or stability is a problem', () => {
  const found = problems(
    governmentWith((g) => {
      g.taxLevels[2]!.taxPercent = 5
    }),
  )
  expect(found).toContain(
    'common/government.json: startTaxLevel: "moderate" must change neither tax nor stability',
  )
})

test('tax level IDs are unique', () => {
  const found = problems(
    governmentWith((g) => {
      g.taxLevels[1]!.id = 'very_low'
    }),
  )
  expect(found).toContain('common/government.json: taxLevels.1.id: duplicate tax level "very_low"')
})

test("a harvest the economy doesn't have is a problem", () => {
  const found = problems(
    governmentWith((g) => {
      ;(g.stability.harvests as Record<string, number>).famine = -10
    }),
  )
  expect(found).toContain('common/government.json: stability.harvests: unknown harvest "famine"')
})

test('base stability and the revolt threshold are within 0-100', () => {
  const found = problems(
    governmentWith((g) => {
      g.stability.base = 120
      g.revolt.threshold = -1
    }),
  )
  expect(found.some((p) => p.startsWith('common/government.json: stability.base'))).toBe(true)
  expect(found.some((p) => p.startsWith('common/government.json: revolt.threshold'))).toBe(true)
})

test('tax level names must exist in English', () => {
  const found = problems(
    governmentWith((g) => {
      g.taxLevels.push({ id: 'crushing', taxPercent: 60, stability: -30 })
    }),
  )
  expect(found).toContain('localization/en: taxLevel.crushing.name: missing')
})

const ADVISORS = 'common/advisors.json'
const advisorsWith = (edit: (a: typeof TEST_ADVISORS) => void) =>
  loadContent(testPackWith(ADVISORS, TEST_ADVISORS, edit))

test('advisors load into the rules as millionths', () => {
  const { advisors, government } = loaded(loadContent(testPack())).rules
  expect(advisors.types.map((t) => t.id)).toEqual(['interior', 'treasury', 'justice'])
  expect(advisors.types[1]).toEqual({
    id: 'treasury',
    stabilityPerStat: 0,
    taxPerStat: 20_000,
    corruptionCutPerStat: 0,
    powerPerStat: 0,
    tradePerStat: 0,
  })
  expect(advisors.types[0]!.stabilityPerStat).toBe(2_000_000)
  expect(advisors.types[2]!.corruptionCutPerStat).toBe(40_000)
  expect(advisors.candidatesPerType).toBe(3)
  expect(advisors.salaryPerStat).toBe(1_000_000)
  expect(advisors.statChances).toEqual([30, 30, 20, 15, 5])
  expect(advisors.names).toEqual({
    given: ['aldo', 'mira', 'teodor'],
    family: ['venn', 'harrow', 'pell'],
  })
  expect(government.manpower).toEqual({
    base: 50_000,
    perPoint: 1_000,
    min: 10_000,
    max: 100_000,
    refillMonths: 120,
  })
})

test('advisor stat chances must add up to 100', () => {
  const found = problems(
    advisorsWith((a) => {
      a.statChances[4] = 4
    }),
  )
  expect(found).toContain('common/advisors.json: statChances: chances add up to 99, not 100')
})

test('advisor types and names need unique IDs and English text', () => {
  const duplicate = problems(
    advisorsWith((a) => {
      a.types[1]!.id = 'interior'
    }),
  )
  expect(duplicate).toContain('common/advisors.json: types.1.id: duplicate advisor type "interior"')
  const missing = problems(
    advisorsWith((a) => {
      a.names.given.push('zed')
      a.types.push({ id: 'admiralty' })
    }),
  )
  expect(missing).toContain('localization/en: advisorName.given.zed: missing')
  expect(missing).toContain('localization/en: advisor.admiralty.bonus: missing')
})

test("manpower's bounds must hold the base", () => {
  const found = problems(
    governmentWith((g) => {
      g.manpower.minPercent = 6
    }),
  )
  expect(found).toContain(
    'common/government.json: manpower: the base must lie between the lowest and highest share',
  )
})

test('a building may add local stability', () => {
  const { rules } = loaded(
    loadContent(
      testPackWith('common/buildings.json', TEST_BUILDINGS, (b) => {
        b.buildings[1]!.effects = { localStability: 20 }
      }),
    ),
  )
  expect(rules.buildings[1]!.effects.localStability).toBe(20_000_000)
  expect(rules.buildings[0]!.effects.localStability).toBe(0)
})

const EVENTS = 'common/events/test.json'
const eventsWith = (edit: (e: typeof TEST_EVENTS) => void) =>
  loadContent(testPackWith(EVENTS, TEST_EVENTS, edit))

const EVENTS_CONFIG = 'common/events.json'

/** The test pack with `test_country` on the roll `roll`, and the events config naming `rolls`. */
function withRoll(
  roll: string,
  rolls: unknown,
  edit: (e: Record<string, unknown>) => void = () => {},
) {
  const events = structuredClone(TEST_EVENTS)
  const event = events.events[0] as Record<string, unknown>
  event.roll = roll
  edit(event)
  return loadContent(
    testPack({
      [EVENTS]: JSON.stringify(events),
      [EVENTS_CONFIG]: JSON.stringify({ ...TEST_EVENTS_CONFIG, rolls }),
    }),
  )
}

test('an event may roll on a named roll of its own', () => {
  const { rules } = loaded(withRoll('club', { club: { oneInDays: 100 } }))
  expect(rules.events.rolls).toEqual({ club: { oneInDays: 100 } })
  expect(rules.events.events[0]!.roll).toBe('club')
  expect(loaded(loadContent(testPack())).rules.events.rolls).toEqual({})
})

test('an event naming an unknown roll is reported', () => {
  expect(problems(withRoll('club', {}))).toContain(`${EVENTS}: events.0: unknown roll "club"`)
})

test("a rolled event can't be yearly or weight 0", () => {
  const rolls = { club: { oneInDays: 100 } }
  const message = 'a rolled event is drawn at random: it needs a weight above 0 and no yearly'
  for (const edit of [
    (e: Record<string, unknown>) => (e.yearly = true),
    (e: Record<string, unknown>) => (e.weight = 0),
  ]) {
    expect(problems(withRoll('club', rolls, edit))).toEqual(
      expect.arrayContaining([expect.stringContaining(message)]),
    )
  }
})

test('the rules carry events and decisions', () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.events.oneInDays).toBe(150)
  expect(rules.events.minMonthOfTax).toBe(10_000_000)
  expect(rules.events.revolt).toEqual({ localStability: -20_000_000, months: 6 })
  expect(rules.events.spreadDelayDays).toBe(30)
  expect(rules.events.events.map((e) => e.id)).toEqual([
    'test_country',
    'test_province',
    'marriage_offer',
    'nature_shows',
  ])
  const country = rules.events.events[0]!
  expect(country).toMatchObject({ scope: 'country', who: null, weight: 1, cooldownMonths: 12 })
  expect(country.defaultOption).toBe('free')
  expect(country.options[1]!.effects).toEqual([
    { kind: 'gold', months: -1_000_000 },
    {
      kind: 'gamble',
      outcomes: [
        { id: 'calm', chance: 500_000, effects: [{ kind: 'stability', points: 3_000_000 }] },
        { id: 'rising', chance: 500_000, effects: [{ kind: 'revolt' }] },
      ],
    },
  ])
  expect(rules.events.events[1]!.options[1]!.effects).toEqual([
    { kind: 'population', share: -30_000 },
    { kind: 'stability', points: -5_000_000 },
  ])
  expect(rules.decisions).toEqual([
    {
      id: 'royal_festival',
      who: null,
      conditions: [],
      cooldownMonths: 60,
      effects: [
        { kind: 'gold', months: -3_000_000 },
        {
          kind: 'modifier',
          modifier: 'stabilityTarget',
          amount: 10_000_000,
          months: 12,
          on: 'country',
        },
      ],
    },
  ])
  expect(rules.provinces.map((p) => p.region)).toEqual(['west', 'west', 'east'])
})

test('modifier amounts are points or ratios by kind, and conditions convert', () => {
  const { rules } = loaded(
    eventsWith((e) => {
      e.events[0].conditions = [
        { kind: 'stabilityBelow', points: 40 },
        { kind: 'corruptionAtLeast', percent: 15 },
        { kind: 'hasBuilding' },
        {
          kind: 'anyOf',
          conditions: [{ kind: 'foodShortfall' }, { kind: 'harvest', in: ['poor'] }],
        },
      ]
      e.events[0].options[0].effects = [
        { kind: 'modifier', modifier: 'tax', amount: -20, months: 12, on: 'country' },
        { kind: 'modifier', modifier: 'corruption', amount: 5, months: 12, on: 'country' },
        { kind: 'gold', buildingPercent: 50 },
        {
          kind: 'spread',
          percent: 50,
          percentPerInfrastructure: -10,
          halvedBy: 'farm',
          minPercent: 5,
        },
      ]
    }),
  )
  const event = rules.events.events[0]!
  expect(event.conditions).toEqual([
    { kind: 'stabilityBelow', points: 40_000_000 },
    { kind: 'corruptionAtLeast', share: 150_000 },
    { kind: 'hasBuilding', in: null },
    {
      kind: 'anyOf',
      conditions: [{ kind: 'foodShortfall' }, { kind: 'harvest', in: ['poor'] }],
    },
  ])
  expect(event.options[0]!.effects).toEqual([
    { kind: 'modifier', modifier: 'tax', amount: -200_000, months: 12, on: 'country' },
    { kind: 'modifier', modifier: 'corruption', amount: 50_000, months: 12, on: 'country' },
    { kind: 'gold', buildingShare: 500_000 },
    { kind: 'spread', chance: 500_000, perInfrastructure: -100_000, halvedBy: 'farm', min: 50_000 },
  ])
})

test('an event needs 1 to 4 options', () => {
  const none = problems(
    eventsWith((e) => {
      e.events[0].options = []
    }),
  )
  expect(none.some((p) => p.startsWith(`${EVENTS}: events.0.options:`))).toBe(true)
  const five = problems(
    eventsWith((e) => {
      const free = e.events[0].options[0]
      e.events[0].options = [free, ...['a', 'b', 'c', 'd'].map((id) => ({ ...free, id }))]
    }),
  )
  expect(five.some((p) => p.startsWith(`${EVENTS}: events.0.options:`))).toBe(true)
  // One option, when nothing can be chosen, loads.
  const one = eventsWith((e) => {
    e.events[0].options = [e.events[0].options[0]]
  })
  expect(loaded(one).rules.events.events[0]!.options.map((o) => o.id)).toEqual(['free'])
})

test('a repel loads as Fixed and its outcomes need English text', () => {
  const repel = {
    kind: 'repel',
    percentPerProtection: 30,
    dominanceAtLeast: 50,
    repelled: { id: 'held', effects: [] },
    raided: { id: 'sacked', effects: [{ kind: 'population', percent: -3 }] },
  }
  const found = problems(
    eventsWith((e) => {
      e.events[1].options[0].effects = [repel]
    }),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'localization/en: event.test_province.outcome.held: missing',
      'localization/en: event.test_province.outcome.sacked: missing',
    ]),
  )
  const bad = problems(
    eventsWith((e) => {
      e.events[1].options[0].effects = [{ ...repel, percentPerProtection: 101 }]
    }),
  )
  expect(bad.some((p) => p.startsWith(`${EVENTS}: events.1.options.0.effects.0`))).toBe(true)
})

test('an event needs exactly one default option', () => {
  const found = problems(
    eventsWith((e) => {
      e.events[0].default = 'x'
    }),
  )
  expect(found).toContain(
    `${EVENTS}: events.0.default: default option "x" is not one of its options`,
  )
})

test('an event needs an option that takes nothing up front', () => {
  const found = problems(
    eventsWith((e) => {
      e.events[0].options[0].effects = [{ kind: 'gold', months: -1 }]
    }),
  )
  expect(found).toContain(
    `${EVENTS}: events.0.options: every option takes gold, food or goods up front`,
  )
})

test("a gamble's chances add up to 100", () => {
  const found = problems(
    eventsWith((e) => {
      e.events[0].options[1].effects[1].outcomes[0].chance = 40
    }),
  )
  expect(found).toContain(
    `${EVENTS}: events.0.options.1.effects.1.outcomes: chances add up to 90, not 100`,
  )
})

test('an unknown condition or effect kind is reported', () => {
  const found = problems(
    eventsWith((e) => {
      e.events[0].conditions = [{ kind: 'moonPhase' }]
      e.events[1].options[0].effects = [{ kind: 'teleport' }]
    }),
  )
  expect(found.some((p) => p.startsWith(`${EVENTS}: events.0.conditions.0`))).toBe(true)
  expect(found.some((p) => p.startsWith(`${EVENTS}: events.1.options.0.effects.0`))).toBe(true)
})

test('events may only name countries, tax levels, harvests and buildings that exist', () => {
  const found = problems(
    eventsWith((e) => {
      e.events[0].who = ['atlantis']
      e.events[0].conditions = [
        { kind: 'taxLevelAtLeast', level: 'crushing' },
        { kind: 'harvest', in: ['golden'] },
        { kind: 'hasBuilding', in: ['castle'] },
      ]
    }),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      `${EVENTS}: events.0.who: unknown country or faction "atlantis"`,
      `${EVENTS}: events.0.conditions: unknown tax level "crushing"`,
      `${EVENTS}: events.0.conditions: unknown harvest "golden"`,
      `${EVENTS}: events.0.conditions: unknown building "castle"`,
    ]),
  )
})

test('the faction tools name meters, stats, decisions, countries and factions that exist', () => {
  const found = problems(
    eventsWith((e) => {
      const event = e.events[0] as unknown as Record<string, unknown>
      event.who = ['testers']
      event.conditions = [
        { kind: 'meter', meter: 'gloom', atLeast: 10 },
        { kind: 'hasDecision', decision: 'conquer' },
        { kind: 'hasRoute', partner: 'atlantis' },
        { kind: 'atWar', is: false },
      ]
      ;(event.options as { effects: unknown[] }[])[0]!.effects = [
        { kind: 'meter', meter: 'gloom', amount: 5, lean: { perMonth: 0.5, months: 24 } },
        { kind: 'relation', with: 'atlantis', amount: -15 },
        { kind: 'claim', on: 'atlantis' },
        { kind: 'bonus', stat: 'army.speed', percent: 10 },
        { kind: 'routeRelationship', partner: 'atlantis', amount: 5 },
        { kind: 'declareWar', on: 'atlantis' },
        { kind: 'embargo', on: 'atlantis' },
      ]
    }),
  )
  const at = `${EVENTS}: events.0`
  expect(found).toEqual(
    expect.arrayContaining([
      `${at}.conditions: unknown meter "gloom"`,
      `${at}.conditions: unknown decision "conquer"`,
      `${at}.conditions: unknown country or faction "atlantis"`,
      `${at}.options.0.effects: unknown meter "gloom"`,
      `${at}.options.0.effects: unknown country or faction "atlantis"`,
      `${at}.options.0.effects: unknown country "atlantis"`,
      `${at}.options.0.effects: "army.speed" is not a stat a faction can change`,
    ]),
  )
  // A faction may be who an event is for.
  expect(found.some((p) => p.includes('"testers"'))).toBe(false)
  // Named rightly, they load.
  loaded(
    eventsWith((e) => {
      const event = e.events[0] as unknown as Record<string, unknown>
      event.who = ['testers']
      event.conditions = [
        { kind: 'meter', meter: 'mood', below: 60 },
        { kind: 'hasDecision', decision: 'royal_festival' },
        { kind: 'hasRoute', partner: 'testers' },
        { kind: 'hasRoute' },
      ]
      ;(event.options as { effects: unknown[] }[])[0]!.effects = [
        { kind: 'meter', meter: 'mood', amount: -5 },
        { kind: 'relation', with: 'testers', amount: -15 },
        { kind: 'claim', on: 'south' },
        { kind: 'bonus', stat: 'stability.target', add: 5 },
        { kind: 'routeRelationship', amount: 5 },
        { kind: 'embargo', on: 'south' },
        { kind: 'gold', amount: 100 },
      ]
    }),
  )
})

test('an option that declares war or forces peace needs the text for when it cannot', () => {
  const found = problems(
    eventsWith((e) => {
      ;(e.events[0]!.options[0] as { effects: unknown[] }).effects = [
        { kind: 'declareWar', on: 'south' },
      ]
      ;(e.events[1]!.options[0] as { effects: unknown[] }).effects = [{ kind: 'forcedPeace' }]
    }),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'localization/en: event.test_country.outcome.atWar: missing',
      'localization/en: event.test_country.outcome.truce: missing',
      'localization/en: event.test_province.outcome.noWar: missing',
    ]),
  )
})

test("a blocked option's reason is English text", () => {
  const found = problems(
    eventsWith((e) => {
      Object.assign(e.events[0]!.options[0]!, {
        conditions: [{ kind: 'stabilityAtLeast', points: 90 }],
        blocked: 'event.test_country.cantRefuse',
      })
    }),
  )
  expect(found).toContain('localization/en: event.test_country.cantRefuse: missing')
})

test('a decision may be once only', () => {
  const { rules } = loaded(
    loadContent(
      testPackWith('common/decisions.json', TEST_DECISIONS, (d) => {
        Object.assign(d.decisions[0]!, { once: true })
      }),
    ),
  )
  expect(rules.decisions[0]!.once).toBe(true)
})

test('every event option and outcome needs its English text', () => {
  const found = problems(
    eventsWith((e) => {
      e.events[0].options[1].id = 'bribe'
      e.events[0].options[1].effects[1].outcomes[0].id = 'peace'
    }),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'localization/en: event.test_country.option.bribe: missing',
      'localization/en: event.test_country.outcome.peace: missing',
    ]),
  )
})

test('event and decision ids are unique across files', () => {
  const found = problems(
    loadContent(
      testPack({
        'common/events/more.json': JSON.stringify({ events: [TEST_EVENTS.events[0]] }),
        'common/decisions.json': JSON.stringify({
          decisions: [TEST_DECISIONS.decisions[0], TEST_DECISIONS.decisions[0]],
        }),
      }),
    ),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'common/events/test.json: events: duplicate event "test_country"',
      'common/decisions.json: decisions.1.id: duplicate decision "royal_festival"',
    ]),
  )
})

test('decision text must exist in English', () => {
  const found = problems(
    loadContent(
      testPackWith('common/decisions.json', TEST_DECISIONS, (d) => {
        d.decisions[0].id = 'grand_hunt'
      }),
    ),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'localization/en: decision.grand_hunt.name: missing',
      'localization/en: decision.grand_hunt.text: missing',
    ]),
  )
})

const TRAITS = 'common/traits.json'
const DYNASTY = 'common/dynasty.json'
const DYNASTIES = 'scenarios/149/dynasties.json'
const COUNTRIES = 'common/countries.json'
const dynastiesWith = (edit: (d: typeof TEST_DYNASTIES) => void) =>
  loadContent(testPackWith(DYNASTIES, TEST_DYNASTIES, edit))

test('trait odds must add up to 1', () => {
  const found = problems(
    loadContent(
      testPackWith(TRAITS, TEST_TRAITS, (t) => {
        t.traits[2]!.oneIn = 16
      }),
    ),
  )
  expect(found.some((p) => p.startsWith(`${TRAITS}: traits: odds add up to `))).toBe(true)
  expect(found.some((p) => p.endsWith(', not 1'))).toBe(true)
})

test('a country needs a known government, and a culture unless it has none', () => {
  const unknown = problems(
    loadContent(
      testPackWith(COUNTRIES, TEST_COUNTRIES, (c) => {
        c.countries[0]!.culture = 'x'
      }),
    ),
  )
  expect(unknown).toContain(`${COUNTRIES}: countries.0.culture: unknown culture "x"`)
  const missing = problems(
    loadContent(
      testPackWith(COUNTRIES, TEST_COUNTRIES, (c) => {
        delete c.countries[0]!.culture
      }),
    ),
  )
  expect(missing).toContain(`${COUNTRIES}: countries.0.culture: a ruled country needs a culture`)
  const badKind = problems(
    loadContent(
      testPackWith(COUNTRIES, TEST_COUNTRIES, (c) => {
        c.countries[0]!.government = 'republic'
      }),
    ),
  )
  expect(badKind.some((p) => p.startsWith(`${COUNTRIES}: countries.0.government`))).toBe(true)
  // South has no ruler and no culture: that loads.
  loaded(loadContent(testPack()))
})

test('every country with a ruler needs a starting dynasty, and no other', () => {
  const missing = problems(
    dynastiesWith((d) => {
      delete (d.dynasties as Record<string, unknown>).north
    }),
  )
  expect(missing).toContain(`${DYNASTIES}: dynasties.north: missing`)
  const extra = problems(
    dynastiesWith((d) => {
      ;(d.dynasties as Record<string, unknown>).south = d.dynasties.north
    }),
  )
  expect(extra).toContain(`${DYNASTIES}: dynasties.south: has no ruler`)
  const unknown = problems(
    dynastiesWith((d) => {
      ;(d.dynasties as Record<string, unknown>).atlantis = d.dynasties.north
    }),
  )
  expect(unknown).toContain(`${DYNASTIES}: dynasties.atlantis: unknown country`)
})

test('a dormant country with a ruler needs no starting dynasty: its family is founded when it wakes', () => {
  const pack = testPackWith(COUNTRIES, TEST_COUNTRIES, (c) => {
    const rebels = c.countries.find((x) => x.id === 'rebelland')!
    rebels.government = 'kingdom'
    rebels.culture = 'test'
  })
  loaded(loadContent(pack))
})

test('a starting family names only names of its culture and sex', () => {
  const found = problems(
    dynastiesWith((d) => {
      d.dynasties.north.ruler.given = 'bert'
      d.dynasties.north.spouse!.given = 'zed'
    }),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      `${DYNASTIES}: dynasties.north.ruler.given: "bert" is not a female name of culture "test"`,
      `${DYNASTIES}: dynasties.north.spouse.given: "zed" is not a male name of culture "test"`,
    ]),
  )
})

test('a child must be at least adultAge years younger than each parent', () => {
  const found = problems(
    dynastiesWith((d) => {
      d.dynasties.north.children![0]!.age = 30
    }),
  )
  expect(found).toContain(
    `${DYNASTIES}: dynasties.north.children.0.age: older than a parent can allow`,
  )
})

test('an order has no house, spouse or children', () => {
  const found = problems(
    loadContent(
      testPack({
        [COUNTRIES]: JSON.stringify({
          countries: [
            { ...TEST_COUNTRIES.countries[0], government: 'order' },
            TEST_COUNTRIES.countries[1],
          ],
        }),
      }),
    ),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      `${DYNASTIES}: dynasties.north.house: an order has no house`,
      `${DYNASTIES}: dynasties.north.spouse: an order has no spouse`,
      `${DYNASTIES}: dynasties.north.children: an order has no children`,
    ]),
  )
})

test('an unknown trait is reported', () => {
  const found = problems(
    dynastiesWith((d) => {
      d.dynasties.north.ruler.trait = 'saintly'
    }),
  )
  expect(found).toContain(`${DYNASTIES}: dynasties.north.ruler.trait: unknown trait "saintly"`)
})

test('every trait, name and house needs its English text', () => {
  const found = problems(
    loadContent(
      testPack({
        [TRAITS]: JSON.stringify({
          traits: TEST_TRAITS.traits.map((t, i) => (i === 0 ? { ...t, id: 'saintly' } : t)),
        }),
        [DYNASTIES]: JSON.stringify({
          dynasties: {
            north: {
              ...TEST_DYNASTIES.dynasties.north,
              house: 'otherhouse',
              ruler: { ...TEST_DYNASTIES.dynasties.north.ruler, trait: 'saintly' },
            },
          },
        }),
        [DYNASTY]: JSON.stringify({
          ...TEST_DYNASTY,
          cultures: {
            test: {
              ...TEST_DYNASTY.cultures.test!,
              male: [...TEST_DYNASTY.cultures.test!.male, 'hal'],
            },
          },
        }),
      }),
    ),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'localization/en: trait.saintly.name: missing',
      'localization/en: name.given.hal: missing',
      'localization/en: name.house.otherhouse: missing',
    ]),
  )
})

test('the rules carry the dynasty', () => {
  // dynasty.json with the base game's chances (the test pack's are 0, so UI tests meet no family pop-up)
  const { rules } = loaded(
    loadContent(
      testPackWith(DYNASTY, TEST_DYNASTY, (d) => {
        d.deathPercentByAge = [
          { from: 0, percent: 0.5 },
          { from: 40, percent: 2 },
          { from: 60, percent: 6 },
          { from: 70, percent: 15 },
        ]
        d.childDeathPercent = 2
        d.birth.percent = 15
      }),
    ),
  )
  const { dynasty } = rules
  expect(dynasty.realms.north).toEqual({ government: 'kingdom', culture: 'test' })
  expect(dynasty.realms.south).toEqual({ government: 'none', culture: null })
  expect(dynasty.death[0]).toEqual({ from: 0, chance: 5_000 })
  expect(dynasty.death[3]).toEqual({ from: 70, chance: 150_000 })
  expect(dynasty.childDeath).toBe(20_000)
  expect(dynasty.birth).toEqual({ chance: 150_000, motherFrom: 18, motherTo: 45 })
  expect(dynasty.revealAge).toBe(13)
  expect(dynasty.adultAge).toBe(16)
  expect(dynasty.regencyStability).toBe(-5_000_000)
  expect(dynasty.crisis).toEqual({ stabilityTarget: -20_000_000, months: 24, age: [25, 50] })
  expect(dynasty.electionAge).toEqual([45, 60])
  expect(dynasty.heirCost).toEqual({ passOver: -10_000_000, daughter: -15_000_000 })
  expect(dynasty.announced).toEqual(['north'])
  expect(dynasty.chronicleLength).toBe(20)
  expect(dynasty.cultures.test!.female).toEqual(['anna', 'dora', 'eva', 'fay', 'gia'])
  expect(dynasty.traits.map((t) => t.id)).toEqual(['pious', 'dissolute', 'engineer', 'tyrant'])
  expect(dynasty.traits[0]).toEqual({
    id: 'pious',
    chance: 500_000,
    stability: 10_000_000,
    corruption: 0,
    production: 0,
    diplomacy: 0,
    trade: 0,
    attack: 0,
    defense: 0,
    research: 0,
  })
  expect(dynasty.traits[3]).toEqual({
    id: 'tyrant',
    chance: 125_000,
    stability: -10_000_000,
    corruption: 100_000,
    production: 0,
    diplomacy: -200_000,
    trade: 0,
    attack: 0,
    defense: 0,
    research: 0,
  })
  expect(dynasty.traits[2]!.production).toBe(100_000)
  const north = rules.start.dynasties.north!
  expect(north.house).toBe('testhouse')
  expect(north.ruler).toEqual({ given: 'anna', sex: 'female', age: 40, regnal: 2, trait: 'pious' })
  expect(north.spouse).toEqual({ given: 'bert', age: 42 })
  expect(north.children).toEqual([
    { given: 'carl', sex: 'male', age: 15 },
    { given: 'dora', sex: 'female', age: 12 },
    { given: 'emil', sex: 'male', age: 8 },
  ])
  expect(rules.start.dynasties.south).toBeUndefined()
  expect(dynasty.plots.map((p) => p.id)).toEqual(['monastery', 'accident', 'abdication', 'illness'])
  expect(dynasty.plots[0]).toEqual({
    id: 'monastery',
    target: 'child',
    cooldownYears: 0,
    effects: [
      { kind: 'gold', months: -3_000_000 },
      { kind: 'stability', points: -5_000_000 },
      { kind: 'leaveFamily' },
    ],
  })
  expect(dynasty.plots[3]).toMatchObject({ target: 'ruler', cooldownYears: 5 })
  expect(dynasty.plots[3]!.effects[1]).toEqual({
    kind: 'gamble',
    outcomes: [
      { id: 'dies', chance: 670_000, effects: [{ kind: 'dies' }] },
      {
        id: 'exposed',
        chance: 330_000,
        effects: [
          { kind: 'stability', points: -25_000_000 },
          { kind: 'gold', months: -6_000_000 },
        ],
      },
    ],
  })
})

test('a plot names a known effect kind and has its English text', () => {
  const teleport = problems(
    loadContent(
      testPackWith(DYNASTY, TEST_DYNASTY, (d) => {
        d.plots[0]!.effects.push({ kind: 'teleport' })
      }),
    ),
  )
  expect(teleport.some((p) => p.startsWith(`${DYNASTY}: plots.0.effects.3`))).toBe(true)
  const found = problems(
    loadContent(
      testPackWith(DYNASTY, TEST_DYNASTY, (d) => {
        d.plots.push({
          id: 'exile',
          target: 'child',
          effects: [
            {
              kind: 'gamble',
              outcomes: [
                { id: 'gone', chance: 50, effects: [{ kind: 'leaveFamily' }] },
                { id: 'back', chance: 50, effects: [] },
              ],
            },
          ],
        })
      }),
    ),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      'localization/en: plot.exile.name: missing',
      'localization/en: plot.exile.button: missing',
      'localization/en: plot.exile.outcome.gone: missing',
      'localization/en: plot.exile.outcome.back: missing',
    ]),
  )
})

test('a plot effect may not sit inside a gamble or another plot', () => {
  const inPlot = problems(
    loadContent(
      testPackWith(DYNASTY, TEST_DYNASTY, (d) => {
        d.plots[0]!.effects.push({ kind: 'plot', plot: 'accident' })
      }),
    ),
  )
  expect(inPlot.some((p) => p.startsWith(`${DYNASTY}: plots.0.effects.3`))).toBe(true)
  const inGamble = problems(
    eventsWith((e) => {
      e.events[0].options[1].effects[1].outcomes[0].effects = [{ kind: 'plot', plot: 'accident' }]
    }),
  )
  // The gamble itself is refused: it fits no kind of effect.
  expect(inGamble).toEqual([`${EVENTS}: events.0.options.1.effects.1: Invalid input`])
  // An event or decision may run a plot, if the plot exists.
  const unknown = problems(
    eventsWith((e) => {
      e.events[0].options[1].effects = [{ kind: 'plot', plot: 'exile' }]
    }),
  )
  expect(unknown).toContain(`${EVENTS}: events.0.options.1.effects: unknown plot "exile"`)
  expect(
    loadContent(
      testPackWith(EVENTS, TEST_EVENTS, (e) => {
        e.events[0].options[1].effects = [{ kind: 'plot', plot: 'accident' }]
      }),
    ).ok,
  ).toBe(true)
})

test('the marriage and nature-shows events must exist with weight 0', () => {
  const unknown = problems(
    loadContent(
      testPackWith(DYNASTY, TEST_DYNASTY, (d) => {
        d.marriage.event = 'wedding'
        d.natureShows.traits = ['tyrant', 'saintly']
      }),
    ),
  )
  expect(unknown).toEqual(
    expect.arrayContaining([
      `${DYNASTY}: marriage.event: unknown event "wedding"`,
      `${DYNASTY}: natureShows.traits: unknown trait "saintly"`,
    ]),
  )
  const drawn = problems(
    eventsWith((e) => {
      e.events[2].scope = 'province'
      e.events[3].weight = 1
    }),
  )
  expect(drawn).toEqual(
    expect.arrayContaining([
      `${DYNASTY}: marriage.event: "marriage_offer" must be a country event of weight 0`,
      `${DYNASTY}: natureShows.event: "nature_shows" must be a country event of weight 0`,
    ]),
  )
  const match = problems(
    eventsWith((e) => {
      e.events[2].options[1].effects[0].match = 2
    }),
  )
  expect(match).toContain(
    `${EVENTS}: events.2.options.1.effects: match 2 is not one of the 2 matches`,
  )
})

const RELATIONS = 'scenarios/149/relations.json'
const relationsWith = (edit: (r: typeof TEST_RELATIONS) => void) =>
  problems(loadContent(testPackWith(RELATIONS, TEST_RELATIONS, edit)))

test('every country belongs to exactly one faction', () => {
  expect(relationsWith((r) => r.factions.south_f!.push('north'))).toContain(
    `${RELATIONS}: factions: "north" is in more than one faction`,
  )
  expect(
    relationsWith((r) => {
      r.factions.south_f = []
    }),
  ).toContain(`${RELATIONS}: factions: "south" is in no faction`)
})

test('relations name known factions and countries', () => {
  expect(
    relationsWith((r) =>
      r.attitudes.push({ between: ['north_f', 'nowhere'], attitude: 'hostile' }),
    ),
  ).toContain(`${RELATIONS}: attitudes.0.between.1: unknown faction "nowhere"`)
  expect(relationsWith((r) => r.pairs.push({ between: ['north', 'x'], value: 60 }))).toContain(
    `${RELATIONS}: pairs.0.between.1: unknown country "x"`,
  )
  expect(relationsWith((r) => r.factions.south_f!.push('x'))).toContain(
    `${RELATIONS}: factions.south_f.1: unknown country "x"`,
  )
})

test('a pair value is 0 to 100', () => {
  const found = relationsWith((r) => r.pairs.push({ between: ['north', 'south'], value: 101 }))
  expect(found.some((p) => p.startsWith(`${RELATIONS}: pairs.0.value:`))).toBe(true)
})

test('the federation names a faction', () => {
  expect(
    relationsWith((r) => {
      r.federation = 'nowhere'
    }),
  ).toContain(`${RELATIONS}: federation: unknown faction "nowhere"`)
})

test('every treaty needs its English name', () => {
  const english = testPack()['localization/en/test.yaml'] as string
  const pack = testPack({
    'localization/en/test.yaml': english.replace('  alliance: { name: Alliance }\n', ''),
  })
  expect(problems(loadContent(pack))).toContain('localization/en: treaty.alliance.name: missing')
})

test("the rules carry diplomacy and every pair's start", () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.diplomacy.treaties.alliance).toEqual({
    cost: fixed(50),
    threshold: 80,
    needsEmbassy: true,
    years: null,
  })
  expect(rules.diplomacy.treaties.nonAggression.years).toBe(4)
  expect(rules.diplomacy.power).toEqual({
    cap: fixed(100),
    start: fixed(50),
    perDay: fixed(0.5),
    perEmbassy: percent(5),
  })
  expect(rules.diplomacy.breaking).toEqual({
    partner: fixed(-30),
    others: fixed(-5),
    byCountry: {},
  })
  expect(rules.start.relations.value[pairKey('north', 'south')]).toBe(fixed(50))
  expect(rules.start.relations.attitude[pairKey('south', 'north')]).toBe('neutral')
  expect(rules.start.relations.federation).toEqual([])
})

test('the exterior advisor and trait diplomacy load', () => {
  const { rules } = loaded(
    loadContent(
      testPackWith('common/advisors.json', TEST_ADVISORS, (a) => {
        a.types.push({ id: 'exterior', powerPercentPerStat: 4 })
      }),
    ),
  )
  expect(rules.advisors.types.find((t) => t.id === 'exterior')?.powerPerStat).toBe(percent(4))
  const traits = loaded(
    loadContent(
      testPackWith('common/traits.json', TEST_TRAITS, (t) => {
        t.traits[0]!.diplomacy = 20
      }),
    ),
  ).rules.dynasty.traits
  expect(traits[0]!.diplomacy).toBe(percent(20))
  expect(traits[0]!.research).toBe(0)
})

const TRADE = 'common/trade.json'

test('trade values are positive', () => {
  const found = problems(
    loadContent(
      testPackWith(TRADE, TEST_TRADE, (t) => {
        t.values.food = 0
      }),
    ),
  )
  expect(found.some((p) => p.startsWith(`${TRADE}: values.food:`))).toBe(true)
})

test('every trade good needs its English name', () => {
  const english = testPack()['localization/en/test.yaml'] as string
  const pack = testPack({
    'localization/en/test.yaml': english.replace('    luxuries: { name: Luxuries }\n', ''),
  })
  expect(problems(loadContent(pack))).toContain(
    'localization/en: trade.good.luxuries.name: missing',
  )
})

test('the rules carry trade', () => {
  const { trade } = loaded(loadContent(testPack())).rules
  expect(trade.values.food).toBe(fixed(0.05))
  expect(trade.values.goods).toBe(fixed(1))
  expect(trade.tariff).toBe(percent(10))
  expect(trade.merchantGoldPerMonth).toBe(fixed(15))
  expect(trade.open).toEqual({
    monthsOfTax: 1,
    minGold: fixed(10),
    domesticShare: percent(50),
    editShare: percent(50),
  })
  expect(trade.relationship).toEqual({
    start: fixed(20),
    growth: fixed(1),
    growthPerMore: fixed(0.5),
    decline: fixed(1),
    customsUnion: percent(50),
  })
  expect(trade.acceptBelow).toBe(30)
  expect(trade.food).toEqual({ spareAboveDays: 60, wantedUpToDays: 90, reserveMonthsOfTax: 1 })
  expect(trade.reserveMonthsOfTax).toBe(1)
  expect(trade.luxuries).toEqual({
    rareWeight: fixed(1.5),
    rarePrice: percent(50),
    variety: { stability: fixed(1), tax: percent(1) },
  })
  expect(trade.large).toEqual({ provinces: 25, change: percent(25), friendlyFrom: 60 })
  expect(trade.domestic.tax).toBe(percent(5))
})

test('buildings carry merchants, trade bonuses and ports', () => {
  const { buildings } = loaded(loadContent(testPack())).rules
  const effects = (id: string) => {
    const e = buildings.find((b) => b.id === id)!.effects
    return [e.merchants, e.tariffBonus, e.growthBonus, e.port]
  }
  expect(effects('farm')).toEqual([0, 0, 0, false])
  expect(effects('merchant_guild')).toEqual([2, percent(20), percent(20), false])
  expect(effects('trading_port')).toEqual([1, 0, 0, true])
})

test('the commerce advisor and trait trade load', () => {
  const { rules } = loaded(
    loadContent(
      testPackWith('common/advisors.json', TEST_ADVISORS, (a) => {
        a.types.push({ id: 'commerce', tradePercentPerStat: 4 })
      }),
    ),
  )
  expect(rules.advisors.types.find((t) => t.id === 'commerce')?.tradePerStat).toBe(percent(4))
  const traits = loaded(
    loadContent(
      testPackWith('common/traits.json', TEST_TRAITS, (t) => {
        t.traits[0]!.trade = 15
      }),
    ),
  ).rules.dynasty.traits
  expect(traits[0]!.trade).toBe(percent(15))
  expect(traits[0]!.research).toBe(0)
})

test('land provinces know their land neighbours and the waters they touch', () => {
  const { provinces } = loaded(loadContent(testPack())).rules
  for (const p of provinces) {
    expect(p.neighbors.every((n) => provinces.some((q) => q.key === n))).toBe(true)
  }
  const a = provinces.find((p) => p.key === 'a')!
  expect(a.neighbors.length).toBeGreaterThan(0)
})

const UNITS = 'common/units.json'
const ROSTERS = 'common/rosters.json'

test('the military data loads into the rules', () => {
  const { military, government, buildings } = loaded(loadContent(testPack())).rules
  const spear = military.units.find((u) => u.id === 'spear')!
  expect(spear.class).toBe('lightInfantry')
  expect(spear.attack).toBe(fixed(6))
  expect(spear.defense).toBe(fixed(4))
  expect(spear.gold).toBe(fixed(20))
  expect(spear.upkeepPerMonth).toBe(fixed(0.5))
  expect(spear.trainDays).toBe(90)
  expect(spear.strongAgainst).toEqual(['cavalry'])
  expect(military.rosters.test).toEqual(['levy', 'spear', 'rider'])
  expect(military.countryRoster).toEqual({ north: 'test', south: 'test', rebelland: 'test' })
  expect(military.regimentSize).toBe(fixed(1000))
  expect(military.movement.daysBase).toBe(50)
  expect(military.movement.terrainCost.mountains).toBe(fixed(2))
  expect(government.manpower.refillMonths).toBe(120)
  const barrack = buildings.find((b) => b.id === 'barrack')!
  expect(barrack.effects.trainingCut).toEqual({ infantry: percent(20), cavalry: 0 })
})

test('a unit that lands freely loads with landsFreely', () => {
  const { military } = loaded(
    loadContent(
      testPackWith(UNITS, TEST_UNITS, (u) => {
        const rider = u.units.find((x) => x.id === 'rider')!
        Object.assign(rider, { landsFreely: true })
      }),
    ),
  ).rules
  expect(military.units.find((u) => u.id === 'rider')!.landsFreely).toBe(true)
  expect(military.units.find((u) => u.id === 'spear')!.landsFreely).toBe(false)
})

test('a special unit takes its class stats +15% and its costs +20%, unless it names its own', () => {
  const { military } = loaded(
    loadContent(
      testPackWith(UNITS, TEST_UNITS, (u) => {
        u.units.push(
          { id: 'hero', class: 'lightCavalry', tags: ['cavalry', 'light_cavalry'], special: true },
          {
            id: 'ranger',
            class: 'lightInfantry',
            tags: ['infantry', 'light_infantry'],
            special: true,
            stats: { attack: 6, defense: 4, mobility: 6, trainMonths: 12 },
          },
        )
      }),
    ),
  ).rules
  const hero = military.units.find((u) => u.id === 'hero')!
  expect(hero.attack).toBe(fixed(5.75))
  expect(hero.defense).toBe(fixed(3.45))
  expect(hero.gold).toBe(fixed(42))
  expect(hero.upkeepPerMonth).toBe(fixed(0.96))
  expect(hero.elite).toBe(true)
  const ranger = military.units.find((u) => u.id === 'ranger')!
  expect(ranger.attack).toBe(fixed(6))
  expect(ranger.mobility).toBe(fixed(6))
  expect(ranger.trainDays).toBe(360)
  expect(ranger.gold).toBe(fixed(24))
})

test('a unit with an unknown shape is a load problem', () => {
  const pack = testPackWith(UNITS, TEST_UNITS, (u) => {
    Object.assign(u.units[1]!, { shape: 'sneaky' })
  })
  expect(problems(loadContent(pack)).some((p) => p.startsWith(`${UNITS}: units.1.shape`))).toBe(
    true,
  )
})

test('a unit loads its shape, or none; a shape needs its name in English', () => {
  const pack = testPackWith(UNITS, TEST_UNITS, (u) => {
    Object.assign(
      u.units.find((x) => x.id === 'spear')!,
      { shape: 'defensive' },
    )
  })
  expect(problems(loadContent(pack))).toEqual([
    'localization/en: unitShape.defensive.name: missing',
  ])
  const english = `${pack['localization/en/test.yaml'] as string}unitShape:\n  defensive: { name: Defensive }\n`
  const { military } = loaded(loadContent({ ...pack, 'localization/en/test.yaml': english })).rules
  expect(military.units.find((u) => u.id === 'spear')!.shape).toBe('defensive')
  expect(military.units.find((u) => u.id === 'levy')!.shape).toBeNull()
})

test('an unknown unit in a roster is reported by name', () => {
  const pack = testPackWith(ROSTERS, TEST_ROSTERS, (r) => {
    r.rosters[0]!.units.push('nope')
  })
  expect(problems(loadContent(pack))).toContain(`${ROSTERS}: rosters.0.units: unknown unit "nope"`)
})

test('a roster that extends another takes its units first, and armies may use them', () => {
  const rosters = structuredClone(TEST_ROSTERS)
  rosters.rosters.splice(1, 0, { id: 'test_minor', units: ['levy', 'spear'] })
  rosters.rosters[0] = { id: 'test', extends: 'test_minor', units: ['rider'] } as never
  const english = `${testPack()['localization/en/test.yaml'] as string}`.replace(
    /^roster:\n/m,
    'roster:\n    test_minor: { name: Test minor }\n',
  )
  const result = loadContent(
    testPack({ [ROSTERS]: JSON.stringify(rosters), 'localization/en/test.yaml': english }),
  )
  const { military } = loaded(result).rules
  expect(military.rosters.test).toEqual(['levy', 'spear', 'rider'])
  expect(military.rosters.test_minor).toEqual(['levy', 'spear'])
})

test('a roster extends only a known roster that extends none', () => {
  const unknown = testPackWith(ROSTERS, TEST_ROSTERS, (r) => {
    Object.assign(r.rosters[0]!, { extends: 'nowhere' })
  })
  expect(problems(loadContent(unknown))).toContain(
    `${ROSTERS}: rosters.0.extends: unknown roster "nowhere"`,
  )
  const chained = testPackWith(ROSTERS, TEST_ROSTERS, (r) => {
    r.rosters.push(
      { id: 'middle', extends: 'test', units: [] } as never,
      { id: 'top', extends: 'middle', units: [] } as never,
    )
  })
  expect(problems(loadContent(chained))).toContain(
    `${ROSTERS}: rosters.3.extends: "middle" extends another roster`,
  )
})

test("a unit's home is a known country whose roster has the unit", () => {
  const unknown = testPackWith(UNITS, TEST_UNITS, (u) => {
    Object.assign(
      u.units.find((x) => x.id === 'spear')!,
      { home: ['atlantis'] },
    )
  })
  expect(problems(loadContent(unknown))).toContain(
    `${UNITS}: units.1.home: unknown country "atlantis"`,
  )
  const outside = testPackWith(ROSTERS, TEST_ROSTERS, (r) => {
    r.rosters[0]!.units = ['levy', 'rider']
  })
  const homed = testPackWith(UNITS, TEST_UNITS, (u) => {
    Object.assign(
      u.units.find((x) => x.id === 'spear')!,
      { home: ['north'] },
    )
  })
  expect(problems(loadContent({ ...homed, [ROSTERS]: outside[ROSTERS]! }))).toContain(
    `${UNITS}: units.1.home: not in the roster of its home "north"`,
  )
  const { military } = loaded(loadContent(homed)).rules
  expect(military.units.find((u) => u.id === 'spear')!.home).toEqual(['north'])
  expect(military.units.find((u) => u.id === 'levy')!.home).toEqual([])
})

test('an unknown tag in a matchup is reported', () => {
  const pack = testPackWith(UNITS, TEST_UNITS, (u) => {
    u.units[1]!.strongAgainst = ['dragons']
  })
  expect(problems(loadContent(pack))).toContain(
    `${UNITS}: units.1.strongAgainst: no unit has the tag "dragons"`,
  )
})

test('a country with no roster, or an unknown one, is reported', () => {
  const countries = JSON.parse(testPack()[COUNTRIES] as string)
  delete countries.countries[1].roster
  const missing = problems(loadContent(testPack({ [COUNTRIES]: JSON.stringify(countries) })))
  expect(missing.some((p) => p.startsWith(`${COUNTRIES}: countries.1.roster:`))).toBe(true)
  countries.countries[1].roster = 'nobody'
  const unknown = problems(loadContent(testPack({ [COUNTRIES]: JSON.stringify(countries) })))
  expect(unknown).toContain(`${COUNTRIES}: countries.1.roster: unknown roster "nobody"`)
})

test('every unit and roster needs its English name', () => {
  const english = testPack()['localization/en/test.yaml'] as string
  const pack = testPack({
    'localization/en/test.yaml': english
      .replace('    spear: { name: Spearmen }\n', '')
      .replace('    test: { name: Test roster }\n', ''),
  })
  const found = problems(loadContent(pack))
  expect(found).toContain('localization/en: unit.spear.name: missing')
  expect(found).toContain('localization/en: roster.test.name: missing')
})

test('every tag a unit is strong or weak against needs its English name', () => {
  const english = testPack()['localization/en/test.yaml'] as string
  const pack = testPack({
    'localization/en/test.yaml': english.replace('unitTag:\n    cavalry: { name: cavalry }\n', ''),
  })
  expect(problems(loadContent(pack))).toContain('localization/en: unitTag.cavalry.name: missing')
})

test('the movement terrain costs cover every land terrain', () => {
  const pack = testPackWith('common/military.json', TEST_MILITARY, (m) => {
    delete (m.movement.terrainCost as Record<string, number>).hills
  })
  expect(problems(loadContent(pack))).toContain(
    'common/military.json: movement.terrainCost: no cost for terrain "hills"',
  )
})

test('battle and rebel rules load from military.json', () => {
  const { battle, rebels } = loaded(loadContent(testPack())).rules.military
  expect(battle.dice).toEqual([750_000, 850_000, ONE, ONE, 1_150_000, 1_250_000])
  expect(battle.loss).toBe(15_000)
  expect(battle.ratioLimit).toBe(fixed(3))
  expect(battle.eliteLossCut).toBe(percent(20))
  expect(battle.commanderPerPoint).toBe(percent(10))
  expect(battle.moralePenalty).toBe(fixed(0.5))
  expect(battle.matchup).toEqual({ strong: percent(25), weak: percent(25) })
  expect(battle.moraleDrain).toBe(ONE)
  expect(battle.moraleDamage.shock).toEqual({ points: ONE, days: 3 })
  expect(battle.moraleDamage.artillery).toEqual({ points: fixed(0.5), days: null })
  expect(battle.extraDamage).toEqual({ elite: fixed(0.5), base: fixed(2) })
  expect(battle.annihilate).toEqual({ withinDays: 2, below: percent(10) })
  expect(battle.attackMorale).toBe(percent(25))
  expect(rebels).toEqual({
    roster: 'rebels',
    peoplePerRegiment: 10000,
    beaten: { localStability: fixed(5), months: 12 },
  })
})

test('the loader reports a dice table not of six, an unknown rebel roster, and a morale-damage tag no unit has', () => {
  const found = problems(
    loadContent(
      testPackWith('common/military.json', TEST_MILITARY, (m) => {
        m.battle.dice = [1, 1, 1]
        m.rebels.roster = 'nobody'
        m.battle.moraleDamage.dragon = { points: 1 }
      }),
    ),
  )
  expect(found.some((p) => p.startsWith('common/military.json: battle.dice'))).toBe(true)
  const fixedDice = problems(
    loadContent(
      testPackWith('common/military.json', TEST_MILITARY, (m) => {
        m.rebels.roster = 'nobody'
        m.battle.moraleDamage.dragon = { points: 1 }
      }),
    ),
  )
  expect(fixedDice).toContain('common/military.json: rebels.roster: unknown roster "nobody"')
  expect(fixedDice).toContain(
    'common/military.json: battle.moraleDamage.dragon: no unit has the tag "dragon"',
  )
})

test('the rebels roster must be one unit that is not a mercenary', () => {
  const found = problems(
    loadContent(
      testPackWith(ROSTERS, TEST_ROSTERS, (r) => {
        r.rosters.find((x) => x.id === 'rebels')!.units.push('levy')
      }),
    ),
  )
  expect(found).toContain(
    'common/rosters.json: rebels: the rebels roster needs exactly one unit, not a mercenary',
  )
})

const ARMIES = 'scenarios/149/armies.json'

test('standing armies load into the start', () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.start.armies).toEqual([
    { country: 'north', province: 'a', regiments: { levy: 2, spear: 1 } },
  ])
})

test("a standing army must stand in its own country's land and use its roster", () => {
  const found = problems(
    loadContent(
      testPackWith(ARMIES, TEST_ARMIES, (a) => {
        a.armies.push(
          { country: 'north', province: 'c', regiments: { levy: 1 } },
          { country: 'north', province: 'b', regiments: { dragon: 1 } },
          { country: 'nobody', province: 'a', regiments: { levy: 1 } },
        )
      }),
    ),
  )
  expect(found).toContain(`${ARMIES}: armies.1.province: "c" is not land of north`)
  expect(found).toContain(`${ARMIES}: armies.2.regiments.dragon: not in north's roster`)
  expect(found).toContain(`${ARMIES}: armies.3.country: unknown country "nobody"`)
  const empty = problems(
    loadContent(
      testPackWith(ARMIES, TEST_ARMIES, (a) => {
        a.armies.push({ country: 'north', province: 'b', regiments: {} })
      }),
    ),
  )
  expect(empty).toContain(`${ARMIES}: armies.1.regiments: needs at least one regiment`)
})

const FLEETS = 'scenarios/149/fleets.json'

test('standing fleets load into the start, every ship type counted', () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.start.fleets).toEqual([
    { country: 'north', port: 'a', ships: { caravel: 2, carrack: 0, galley: 0, galleon: 0 } },
  ])
})

test('the loader names an unknown country, port or ship in a standing fleet', () => {
  const found = problems(
    loadContent(
      testPackWith(FLEETS, TEST_FLEETS, (f) => {
        f.fleets.push(
          { country: 'nobody', port: 'a', ships: { caravel: 1 } },
          { country: 'north', port: 'atlantis', ships: { caravel: 1 } },
          { country: 'north', port: 'a', ships: { dragon: 1 } },
          { country: 'north', port: 'c', ships: { caravel: 1 } },
        )
      }),
    ),
  )
  expect(found).toContain(`${FLEETS}: fleets.1.country: unknown country "nobody"`)
  expect(found).toContain(`${FLEETS}: fleets.2.port: unknown port "atlantis"`)
  expect(found).toContain(`${FLEETS}: fleets.3.ships.dragon: unknown ship "dragon"`)
  expect(found).toContain(`${FLEETS}: fleets.4.port: "c" is not land of north`)
})

test('war rules load from military.json', () => {
  const { war } = loaded(loadContent(testPack())).rules.military
  expect(war.claims).toEqual({
    below: 30,
    gold: fixed(20),
    goldPerPoint: fixed(2),
    powerPerDay: fixed(0.25),
    months: 3,
    pointsPerMonth: 5,
    years: 5,
  })
  expect(war.declare).toEqual({ below: 30, power: fixed(20), noClaimStability: fixed(-20) })
  expect(war.joining).toEqual({
    relationshipOffset: -50,
    defensivePact: 20,
    otherSide: -50,
    refusedRelationship: fixed(-30),
  })
  expect(war.siege).toEqual({
    occupyDays: 10,
    fortressDays: 60,
    minDays: 10,
    cut: { engine: percent(25) },
  })
  expect(war.weights).toEqual({
    perPeople: 100_000,
    infrastructure: percent(25),
    perBuilding: fixed(0.5),
    capitalTimes: 2,
    min: fixed(0.5),
  })
  expect(war.support).toEqual({
    start: fixed(100),
    fatigue: { stability: fixed(0.2), tax: percent(0.2), fade: fixed(5) },
    timeLoss: fixed(0.5),
    casualtyLossPerPercent: fixed(1),
    occupationLossPerPercent: fixed(0.1),
    occupationDoubleAbove: fixed(50),
    winningAt: fixed(25),
    winningLoss: percent(50),
    battle: fixed(1),
    termsAt: fixed(50),
  })
  expect(war.battlePoints).toEqual({ won: fixed(1), annihilated: fixed(3) })
  expect(war.peace).toEqual({
    opensAt: fixed(50),
    stalemateYears: 5,
    stalemateBand: fixed(10),
    capitulateAt: fixed(100),
    termYears: 4,
    askAgainMonths: 6,
    provinceCostTimes: 2,
  })
  expect(war.terms).toEqual({
    reparations: { cost: fixed(15), tax: percent(10) },
    guaranteedTrade: { cost: fixed(10) },
    humiliation: { cost: fixed(15), stability: fixed(-20) },
    ransomPerPoint: fixed(10),
  })
  expect(war.acceptance).toEqual({
    armiesStand: fixed(-10),
    armiesStandShare: percent(50),
    capitalHeld: fixed(10),
  })
  expect(war.capture).toBe(percent(50))
  expect(war.cores).toEqual({
    integration: {
      afterYears: 5,
      peoplePerGold: 2000,
      minGold: 25,
      baseMonths: 12,
      peoplePerMonth: 25000,
    },
    tax: percent(-50),
    manpower: percent(-50),
    localStability: fixed(-10),
    wholeRegions: ['east'],
  })
  expect(war.breakawayMonths).toBe(6)
  expect(war.truceYears).toBe(5)
})

test('historical claims load from claims.json', () => {
  const { claims } = loaded(loadContent(testPack())).rules.start
  expect(claims).toEqual([{ country: 'south', on: 'north', region: 'west' }])
})

test('the loader reports an unknown siege unit, an unknown core region, and a historical claim naming an unknown country or region', () => {
  const military = problems(
    loadContent(
      testPackWith('common/military.json', TEST_MILITARY, (m) => {
        m.war.siege.cutPercent = { dragon: 10 }
        m.war.cores.wholeRegions = ['east', 'atlantis']
      }),
    ),
  )
  expect(military).toContain(
    'common/military.json: war.siege.cutPercent.dragon: unknown unit "dragon"',
  )
  expect(military).toContain(
    'common/military.json: war.cores.wholeRegions: no province is in region "atlantis"',
  )
  const claims = problems(
    loadContent(
      testPackWith('scenarios/149/claims.json', TEST_CLAIMS, (c) => {
        c.historical = [
          { country: 'nobody', on: 'north', region: 'west' },
          { country: 'south', on: 'north', region: 'atlantis' },
        ]
      }),
    ),
  )
  expect(claims).toContain(
    'scenarios/149/claims.json: historical.0.country: unknown country "nobody"',
  )
  expect(claims).toContain(
    'scenarios/149/claims.json: historical.1.region: no province is in region "atlantis"',
  )
})

test('the fortress loads with its defense', () => {
  const { buildings } = loaded(loadContent(testPack())).rules
  expect(buildings.find((b) => b.id === 'fortress')!.effects.fortress).toEqual({
    defense: percent(20),
  })
  expect(buildings.find((b) => b.id === 'farm')!.effects.fortress).toBeNull()
})

test('ships.json needs every ship and no other', () => {
  const unknown = problems(
    loadContent(
      testPackWith('common/ships.json', TEST_SHIPS, (f) => {
        ;(f.ships as Record<string, unknown>).cog = f.ships.caravel
      }),
    ),
  )
  expect(unknown.some((p) => p.startsWith('common/ships.json: ships') && p.includes('cog'))).toBe(
    true,
  )
  const missing = problems(
    loadContent(
      testPackWith('common/ships.json', TEST_SHIPS, (f) => {
        delete (f.ships as Partial<typeof f.ships>).galley
      }),
    ),
  )
  expect(missing.some((p) => p.startsWith('common/ships.json: ships.galley'))).toBe(true)
})

test("a navy file's landings load as Fixed", () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.navy.landings).toEqual({
    soldiersPerCargo: 1_000_000_000,
    daysPerZone: 7,
    sinkPerShip: 1,
    penalty: -500_000,
    supportedPenalty: -200_000,
    supportDominance: 75_000_000,
  })
})

test('the test pack loads its ships and navy values', () => {
  const { rules } = loaded(loadContent(testPack()))
  expect(rules.navy.ships.map((s) => s.id)).toEqual(['caravel', 'carrack', 'galley', 'galleon'])
  expect(rules.navy.portCapacity).toBe(25)
})

test("a country event moving a regional meter must name its region, and inRegion's regions must exist", () => {
  const regional = structuredClone(TEST_FACTIONS)
  ;(regional.factions[0]!.meters[0]! as Record<string, unknown>).regional = {
    except: [],
    starts: {},
    regained: 30,
  }
  const events = structuredClone(TEST_EVENTS)
  const country = events.events[0] as Record<string, unknown>
  country.conditions = [{ kind: 'inRegion', in: ['atlantis'] }]
  ;(country.options as { effects: unknown[] }[])[0]!.effects = [
    { kind: 'meter', meter: 'mood', amount: -5 },
    { kind: 'meter', meter: 'mood', amount: -5, region: 'west' },
  ]
  const found = problems(
    loadContent(
      testPack({
        'common/factions.json': JSON.stringify(regional),
        [EVENTS]: JSON.stringify(events),
      }),
    ),
  )
  const at = `${EVENTS}: events.0`
  expect(found).toEqual(
    expect.arrayContaining([
      `${at}.options.0.effects: mood is regional: a country event must name its region`,
      `${at}.conditions: unknown region "atlantis"`,
    ]),
  )
  expect(found.filter((p) => p.includes('regional'))).toHaveLength(1)
})

const TASKS = 'common/tasks.json'

test('tasks load, and the task tools name tasks and countries that exist', () => {
  const task = (condition: Record<string, unknown>) => ({
    id: 'pirate_problems',
    months: 12,
    condition,
    success: [{ kind: 'gold', amount: 100 }],
    failure: [{ kind: 'meter', meter: 'gloom', amount: -5 }],
  })
  const withTasks = (tasks: unknown[], effects: unknown[] = []) => {
    const events = structuredClone(TEST_EVENTS)
    const event = events.events[0] as Record<string, unknown>
    event.yearly = true
    ;(event.options as { effects: unknown[] }[])[0]!.effects = effects
    return loadContent(
      testPack({
        [EVENTS]: JSON.stringify(events),
        [TASKS]: JSON.stringify({ tasks }),
        'localization/en/tasks.yaml': 'task:\n  pirate_problems:\n    name: Pirate problems\n',
      }),
    )
  }
  const found = problems(
    withTasks(
      [
        task({ kind: 'dominance', touching: 'atlantis', atLeast: 75 }),
        { ...task({ kind: 'armyIn', country: 'atlantis' }), id: 'serfs' },
      ],
      [{ kind: 'task', task: 'nowhere' }],
    ),
  )
  expect(found).toEqual(
    expect.arrayContaining([
      `${EVENTS}: events.0.options.0.effects: unknown task "nowhere"`,
      `${TASKS}: tasks.0.condition: unknown country "atlantis"`,
      `${TASKS}: tasks.1.condition: unknown country "atlantis"`,
      `${TASKS}: tasks.0.failure: unknown meter "gloom"`,
    ]),
  )
  const { rules } = loaded(
    withTasks(
      [{ ...task({ kind: 'wait' }), failure: [] }],
      [
        { kind: 'task', task: 'pirate_problems' },
        { kind: 'flag', id: 'pledge', set: true },
      ],
    ),
  )
  expect(rules.events.tasks).toEqual([
    {
      id: 'pirate_problems',
      months: 12,
      condition: { kind: 'wait' },
      success: [{ kind: 'gold', amount: fixed(100) }],
      failure: [],
    },
  ])
  expect(rules.events.events[0]!.yearly).toBe(true)
})

test("Reclaim Aravell's tools load, and name regions, countries and notices that exist", () => {
  const withTools = (conditions: unknown[], effects: unknown[], english = '') => {
    const events = structuredClone(TEST_EVENTS)
    const event = events.events[0] as Record<string, unknown>
    event.conditions = conditions
    ;(event.options as { effects: unknown[] }[])[0]!.effects = effects
    return loadContent(
      testPack({
        [EVENTS]: JSON.stringify(events),
        ...(english === '' ? {} : { 'localization/en/notices.yaml': english }),
      }),
    )
  }
  const good = withTools(
    [
      { kind: 'ownsRegions', regions: ['west'], every: true },
      { kind: 'holdsIn', country: 'south', region: 'east' },
    ],
    [
      {
        kind: 'regionModifier',
        country: 'south',
        region: 'east',
        modifier: 'localStability',
        amount: -15,
        months: 60,
      },
      { kind: 'coreTime', region: 'east', years: 5 },
      { kind: 'cores', region: 'west' },
      { kind: 'notice', id: 'homecoming' },
      { kind: 'meterDrift', meter: 'mood', percent: 50 },
      { kind: 'leaveFederation' },
    ],
    'notice:\n  homecoming:\n    title: Home\n    text: We are home.\n',
  )
  expect(loaded(good).rules.events.events[0]!.options[0]!.effects).toContainEqual({
    kind: 'meterDrift',
    meter: 'mood',
    percent: percent(50),
  })
  const bad = problems(
    withTools(
      [
        { kind: 'ownsRegions', regions: ['atlantis'], every: false },
        { kind: 'holdsIn', country: 'lemuria', region: 'east' },
      ],
      [
        { kind: 'cores', region: 'mu' },
        { kind: 'meterDrift', meter: 'nothing', percent: 50 },
        { kind: 'notice', id: 'silence' },
      ],
    ),
  )
  const at = `${EVENTS}: events.0`
  expect(bad).toEqual(
    expect.arrayContaining([
      `${at}.conditions: unknown region "atlantis"`,
      `${at}.conditions: unknown country "lemuria"`,
      `${at}.options.0.effects: unknown region "mu"`,
      `${at}.options.0.effects: unknown meter "nothing"`,
      expect.stringContaining('notice.silence.title'),
    ]),
  )
})

test('common/ai.json gives the world log its length', () => {
  expect(loaded(loadContent(testPack())).rules.world).toEqual({ logEntries: 500 })
  const short = JSON.stringify({ ...TEST_AI, world: { logEntries: 0 } })
  expect(problems(loadContent(testPack({ 'common/ai.json': short })))).toEqual([
    'common/ai.json: world.logEntries: Too small: expected number to be >=1',
  ])
})

const TEST_LANGUAGE = 'language:\n  name: Test\ndate:\n  format: "{year}/{month}/{day}"\n'

test('every language folder is read, each named by its own language.name', () => {
  const content = loaded(loadContent(testPack({ 'localization/xx/ui.yaml': TEST_LANGUAGE })))
  expect(content.language).toBe('en')
  expect(content.languages).toEqual([
    { id: 'en', name: 'English' },
    { id: 'xx', name: 'Test' },
  ])
})

test('a language folder without language.name is a problem', () => {
  const found = problems(
    loadContent(testPack({ 'localization/xx/ui.yaml': 'date:\n  format: "{day}"\n' })),
  )
  expect(found).toContain('localization/xx: language.name: missing')
})

test('another language falls back to English key by key, and article by article', () => {
  const intro = testPack()['wiki/en/intro.md'] as string
  const content = loaded(
    loadContent(
      testPack({
        'localization/xx/ui.yaml': TEST_LANGUAGE,
        'wiki/en/second.md': intro.replace('title: Introduction', 'title: Second'),
        'wiki/xx/intro.md': intro.replace('title: Introduction', 'title: Einleitung'),
      }),
    ),
  )
  const xx = contentInLanguage(content, 'xx')
  expect(xx.language).toBe('xx')
  expect(xx.text.t('date.format')).toBe('{year}/{month}/{day}')
  expect(xx.text.t('country.south.name')).toBe('Southvale')
  expect(xx.wiki.sources.map((a) => [a.id, a.source.includes('Einleitung')])).toEqual([
    ['intro', true],
    ['second', false],
  ])
  expect(content.text.t('date.format')).toBe('{day} {month} {year}')
})

test('an unknown language gives English', () => {
  const content = loaded(loadContent(testPack()))
  expect(contentInLanguage(content, 'zz')).toBe(content)
  expect(contentInLanguage(content, 'en')).toBe(content)
})

test("the rules and the map's shapes are shared in every language, and its names follow", () => {
  const content = loaded(
    loadContent(
      testPack({
        'localization/xx/ui.yaml': `${TEST_LANGUAGE}country:\n  south:\n    name: Sud\n`,
      }),
    ),
  )
  const xx = contentInLanguage(content, 'xx')
  expect(xx.rules).toBe(content.rules)
  expect(xx.map.grid).toBe(content.map.grid)
  expect(xx.map.borders).toBe(content.map.borders)
  expect(xx.map.countries.find((c) => c.id === 'south')?.name).toBe('Sud')
  expect(content.map.countries.find((c) => c.id === 'south')?.name).toBe('Southvale')
  expect(xx.map.provinces.map((p) => p.name)).toEqual(content.map.provinces.map((p) => p.name))
  expect(contentInLanguage(xx, 'en').text.t('date.format')).toBe('{day} {month} {year}')
})

test('a cargo ship type needs cargo and a cargo upkeep; a ship unlock must be known', () => {
  const ships = (edit: (f: typeof TEST_SHIPS) => void) =>
    problems(loadContent(testPackWith('common/ships.json', TEST_SHIPS, edit)))
  expect(
    ships((f) => {
      Object.assign(f.ships.galleon, { cargo: 0 })
    }).some((p) => p.startsWith('common/ships.json: ships.galleon.cargo')),
  ).toBe(true)
  expect(
    ships((f) => {
      Object.assign(f.ships.galleon, { unlock: 'ship.nothing' })
    }),
  ).toContain('common/ships.json: ships.galleon.unlock: unknown unlock "ship.nothing"')
})

test("a heritage's unknown stat, country or region, a region on a country-wide stat, or a country in two heritages is a load error", () => {
  const FILE = 'common/heritage.json'
  const heritage = (edit: (f: typeof TEST_HERITAGE) => void) =>
    problems(loadContent(testPackWith(FILE, TEST_HERITAGE, edit))).join('\n')
  const effect = (stat: string, regions?: string[]) =>
    ({ stat, percent: 5, ...(regions ? { regions } : {}) }) as never
  expect(heritage((f) => f.heritages[0]!.effects.push(effect('ship.speed')))).toContain(
    'unknown stat "ship.speed"',
  )
  expect(
    heritage((f) => f.heritages[0]!.effects.push({ stat: 'ship.cost', add: 1 } as never)),
  ).toContain('ship.cost takes percent')
  expect(heritage((f) => f.heritages[0]!.countries.push('atlantis'))).toContain(
    'unknown country "atlantis"',
  )
  expect(
    heritage((f) => f.heritages[0]!.effects.push(effect('population.growth', ['nowhere']))),
  ).toContain('unknown region "nowhere"')
  expect(heritage((f) => f.heritages[0]!.effects.push(effect('ship.cost', ['west'])))).toContain(
    '"ship.cost" can\'t name regions',
  )
  expect(
    heritage((f) => f.heritages.push({ id: 'again', countries: ['south'], effects: [] })),
  ).toContain('"south" has two heritages')
})

test('the test pack gives south its heritage; a region-limited heritage loads', () => {
  const content = loaded(
    loadContent(
      testPackWith('common/heritage.json', TEST_HERITAGE, (f) => {
        f.heritages[0]!.effects.push({
          stat: 'population.growth',
          percent: 5,
          regions: ['west'],
        } as never)
      }),
    ),
  )
  expect(content.rules.heritage.of['south']).toEqual({
    id: 'exiles',
    effects: [{ stat: 'population.growth', amount: percent(5), regions: ['west'] }],
  })
  expect(content.rules.heritage.of['north']).toBeUndefined()
})

test("an insult's wait shorter than its block is reported", () => {
  const diplomacy = JSON.parse(testPack()['common/diplomacy.json'] as string)
  diplomacy.insult.againMonths = 3
  const pack = testPack({ 'common/diplomacy.json': JSON.stringify(diplomacy) })
  expect(problems(loadContent(pack))).toContain(
    'common/diplomacy.json: insult.againMonths: againMonths must be at least blockMonths',
  )
})
