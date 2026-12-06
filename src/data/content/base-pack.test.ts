import { expect, test } from 'vitest'
import { advanceDay, constructionSpeed, fixed, monthOfTax, newGame, percent } from '../../sim'
import { readPackFiles } from '../../app/main/pack-reader'
import { buildLibrary, validateWiki } from '../../wiki/library'
import { defaultKeyBindings } from '../key-bindings'
import { loadContent, type GameContent } from './load-content'

const result = loadContent(await readPackFiles('content/base'))

function content(): GameContent {
  if (!result.ok) throw new Error(result.problems.join('\n'))
  return result.content
}

test('the base pack loads with no problems', () => {
  expect(result.ok ? [] : result.problems).toEqual([])
})

test('its wiki is valid', () => {
  const { wiki } = content()
  expect(validateWiki(wiki.sources, wiki.topics, defaultKeyBindings, wiki.start)).toEqual([])
})

test('the controls, time, world, economy and government articles ship, in order', () => {
  const { wiki } = content()
  expect(
    buildLibrary(wiki.sources, wiki.topics).topics.map((t) => t.articles.map((a) => a.id)),
  ).toEqual([
    ['using-the-wiki', 'moving-the-map', 'hotkeys', 'panels-and-menu', 'map-modes', 'game-speed'],
    ['calendar'],
    ['known-world'],
    ['population', 'gold-and-tax', 'food', 'minerals-and-goods', 'luxuries', 'buildings'],
    ['stability', 'tax-level', 'revolts', 'advisors', 'manpower', 'events', 'decisions'],
  ])
})

test('the base pack loads in reasonable time', async () => {
  const files = await readPackFiles('content/base')
  const started = performance.now()
  const again = loadContent(files)
  const seconds = (performance.now() - started) / 1000
  console.log(`base pack: loadContent took ${seconds.toFixed(2)} s`)
  expect(again.ok).toBe(true)
  expect(seconds).toBeLessThan(8) // loose, so CI isn't flaky; the goal is about 2 s on the developer's machine
})

test('the scenario starts on 1 January 149', () => {
  expect(content().rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
  expect(content().text.t('date.format')).toBe('{day} {month} {year}')
})

const KUSH_KINGDOMS: Readonly<Record<string, readonly string[]>> = {
  north_kush: ['tavrakand', 'himesh'],
  white_kush: ['shvetapur', 'ambaral', 'kanthira'],
  central_kush: ['madhyavar', 'rajavanti', 'devakshi'],
  west_kush: ['paschimar', 'gorvana'],
  southern_kush: ['dakshavan', 'taluvar'],
}

const named = (name: string) => content().map.provinces.find((p) => p.name === name)
const inRegion = (region: string) => content().map.provinces.filter((p) => p.region === region)

test('about 300 land provinces and 40-60 sea zones; regions only on land', () => {
  const { map } = content()
  const land = map.provinces.filter((p) => p.kind === 'land')
  expect(land.length).toBeGreaterThanOrEqual(270)
  expect(land.length).toBeLessThanOrEqual(330)
  const sea = map.provinces.filter((p) => p.kind === 'sea').length
  expect(sea).toBeGreaterThanOrEqual(40)
  expect(sea).toBeLessThanOrEqual(60)
  expect(land.filter((p) => p.region === null).map((p) => p.name)).toEqual([])
  expect(map.provinces.filter((p) => p.kind !== 'land' && p.region !== null)).toEqual([])
})

test('every country owns land and a capital it holds', () => {
  const { map } = content()
  for (const c of map.countries) {
    expect(c.capital, c.id).not.toBeNull()
    expect(map.provinces[c.capital! - 1]!.owner, c.id).toBe(c.id)
  }
})

test('only the Jungle and the Unknown Land are unowned', () => {
  const land = content().map.provinces.filter((p) => p.kind === 'land')
  const unowned = land.filter((p) => p.owner === null)
  expect(new Set(unowned.map((p) => p.region))).toEqual(new Set(['jungle', 'unknown_land']))
  expect(
    land.filter((p) => ['jungle', 'unknown_land'].includes(p.region!) && p.owner !== null),
  ).toEqual([])
})

test('the 12 Kush kingdoms are playable, 2 or 3 to a Kush region, each inside one region', () => {
  const { map } = content()
  for (const [region, kingdoms] of Object.entries(KUSH_KINGDOMS)) {
    expect(new Set(inRegion(region).map((p) => p.owner)), region).toEqual(new Set(kingdoms))
    expect(kingdoms.length).toBeGreaterThanOrEqual(2)
    expect(kingdoms.length).toBeLessThanOrEqual(3)
    for (const kingdom of kingdoms) {
      expect(map.countries.find((c) => c.id === kingdom)?.playable, kingdom).toBe(true)
      const regions = new Set(map.provinces.filter((p) => p.owner === kingdom).map((p) => p.region))
      expect(regions, kingdom).toEqual(new Set([region]))
    }
  }
})

test('the Steppe People and the Archipelago Natives hold their lands and are not playable', () => {
  const { map } = content()
  for (const [country, region] of [
    ['steppe', 'steppe'],
    ['archipelago_natives', 'unknown_archipelago'],
  ] as const) {
    expect(map.countries.find((c) => c.id === country)?.playable, country).toBe(false)
    expect(new Set(inRegion(region).map((p) => p.owner)), region).toEqual(new Set([country]))
  }
})

test('the Steppe People hold the upper half of the Muberk Hills; Muberk keeps the lower half', () => {
  for (const name of ['Kayabel', 'Dumandag', 'Karlidag', 'Sisdag'])
    expect(named(name)?.owner, name).toBe('steppe')
  for (const name of ['Kartaldag', 'Yelkaya', 'Tasdag'])
    expect(named(name)?.owner, name).toBe('muberk')
})

test.each(['western_muberk', 'eastern_muberk'])('%s is one connected piece', (region) => {
  const { map } = content()
  const members = new Set(inRegion(region).map((p) => map.provinces.indexOf(p) + 1))
  const reached = new Set([members.values().next().value!])
  for (const n of reached)
    for (const m of map.provinces[n - 1]!.neighbors) if (members.has(m)) reached.add(m)
  expect(reached.size).toBe(members.size)
})

test.each([
  // West of Muberk's main river, which runs south from the Steppe to the sea east of Bolganiye.
  ['Bolganiye', 'western_muberk'],
  ['Yenibahar', 'western_muberk'],
  ['Kayabel', 'western_muberk'],
  ['Aksuvar', 'western_muberk'],
  // East of it.
  ['Kumburun', 'eastern_muberk'],
  ['Tepekale', 'eastern_muberk'],
  ['Tuzkapi', 'eastern_muberk'],
  ['Gokdere', 'eastern_muberk'],
])('Muberk splits at its main river: %s is in %s', (name, region) => {
  expect(named(name)?.region).toBe(region)
})

test.each([
  ['Seirone', 'seirone', 'seirone'],
  ['Gate of Seiranii', 'seirone', 'seirone'],
  ['Sarga', 'sarga', 'sarga'],
  ['Ipiron', 'ipiron', 'ipiron'],
  ['Aidmir', 'aidmir', 'aidmir'],
  ['Villeas', 'aidmir', 'aravell'],
  ['Garainopol', 'aidmir', 'aidmirian_eccitia'],
  ['Aurelopolis', 'aidmir', 'midland'],
  ['Leon', 'leon', 'leon'],
  ["Traveler's Sanctuary", 'leon', 'leon'],
  ['Mercia', 'mercia', 'mercia'],
  ['Eye of Duchess', 'mercia', 'mercia'],
  ['Bolganiye', 'muberk', 'western_muberk'],
  ["Pilgrim's Valley", 'black_forest', 'black_forest_road'],
])('%s is a land province of %s in %s', (name, owner, region) => {
  const p = named(name)
  expect([p?.kind, p?.owner, p?.region]).toEqual(['land', owner, region])
})

test.each([
  ['Roof of Globe', 'wasteland'],
  ["Emperor's Bay", 'sea'],
  ['North Sea', 'sea'],
])('%s is %s', (name, kind) => {
  expect(named(name)?.kind).toBe(kind)
})

test('the passes: the Gate borders Aravell, the Valley borders North Kush, the road misses White Kush', () => {
  const { map } = content()
  const regionsNextTo = (p: { neighbors: readonly number[] }) =>
    new Set(p.neighbors.map((n) => map.provinces[n - 1]!.region))
  expect(regionsNextTo(named('Gate of Seiranii')!).has('aravell')).toBe(true)
  expect(regionsNextTo(named("Pilgrim's Valley")!).has('north_kush')).toBe(true)
  expect(inRegion('black_forest_road').filter((p) => regionsNextTo(p).has('white_kush'))).toEqual(
    [],
  )
})

test('Home centers on Seirone', () => {
  const { map, defaultCountry } = content()
  expect(defaultCountry).toBe('seirone')
  expect(map.provinces[map.capitalProvinceId - 1]!.owner).toBe('seirone')
})

test('every land province has a population; sea and wasteland none', () => {
  const { rules, map } = content()
  const land = map.provinces.filter((p) => p.kind === 'land').map((p) => p.key)
  expect(Object.keys(rules.start.population).sort()).toEqual([...land].sort())
  expect(Object.values(rules.start.population).every((n) => n % 1000 === 0)).toBe(true)
})

test('the world holds about 45 million people', () => {
  const total = Object.values(content().rules.start.population).reduce((a, b) => a + b, 0)
  expect(total).toBeGreaterThan(35_000_000)
  expect(total).toBeLessThan(55_000_000)
})

test('every capital starts at infrastructure 5 with a royal palace; nothing else starts built', () => {
  const { rules, map } = content()
  const capitals = map.countries.map((c) => map.provinces[c.capital! - 1]!.key).sort()
  expect(Object.keys(rules.start.infrastructure).sort()).toEqual(capitals)
  expect(Object.values(rules.start.infrastructure).every((l) => l === 5)).toBe(true)
  expect(Object.entries(rules.start.buildings).sort()).toEqual(
    capitals.map((k) => [k, ['royal_palace']]),
  )
})

test('every mountain province and about a third of hill provinces have minerals', () => {
  const land = content().map.provinces.filter((p) => p.kind === 'land')
  const mountains = land.filter((p) => p.terrain === 'mountains')
  expect(mountains.every((p) => p.features.includes('minerals'))).toBe(true)
  const hills = land.filter((p) => p.terrain === 'hills')
  const share = hills.filter((p) => p.features.includes('minerals')).length / hills.length
  expect(share).toBeGreaterThan(0.25)
  expect(share).toBeLessThan(0.42)
  const elsewhere = land.filter(
    (p) => p.features.includes('minerals') && !['mountains', 'hills'].includes(p.terrain),
  )
  expect(elsewhere).toEqual([])
})

test("the nine working buildings are defined, with the spec's costs", () => {
  const b = Object.fromEntries(content().rules.buildings.map((x) => [x.id, x]))
  expect(Object.keys(b).sort()).toEqual([
    'artisan_guild',
    'farm',
    'fishing_port',
    'irrigation',
    'mine',
    'patrol_office',
    'royal_palace',
    'tax_office',
    'workshop',
  ])
  expect([b.farm!.cost.gold, b.farm!.cost.goods, b.farm!.cost.days]).toEqual([
    fixed(50),
    fixed(40),
    120,
  ])
  expect(b.mine!.inTerrain.mountains!.mineralsBonus).toBe(percent(70))
  expect(b.tax_office!.upkeepPerMonth).toBe(fixed(0.5))
})

test('goods come in at about the pace of gold, and building is no slower for it', () => {
  const { rules, defaultCountry } = content()
  expect(rules.economy.goods.perInfrastructure).toBe(fixed(0.05))
  const workshop = rules.buildings.find((b) => b.id === 'workshop')!
  expect(workshop.effects.workshop!.goodsPerDay).toBe(fixed(0.25))
  // A level-5 capital still builds at 1.5x: its 0.25 goods a day over 0.5 goods per speed.
  const game = newGame(rules, 1)
  const capital = rules.provinces.find((p) => p.owner === defaultCountry && p.capital)!
  expect(game.provinces[capital.key]!.infrastructure).toBe(5)
  expect(constructionSpeed(game, rules, capital.key)).toBe(fixed(1.5))
})

test('the patrol office can be built anywhere and adds 20 local stability', () => {
  const patrol = content().rules.buildings.find((x) => x.id === 'patrol_office')!
  expect(patrol.where).toEqual({ capital: false, features: [], notTerrains: [], notFeatures: [] })
  expect(patrol.stackable).toBe(false)
  expect(patrol.effects.localStability).toBe(fixed(20))
  expect(patrol.cost).toEqual({ gold: fixed(80), goods: fixed(40), days: 180 })
  expect(patrol.upkeepPerMonth).toBe(fixed(0.5))
})

test('every country starts at stability 50 and no province starts in revolt', () => {
  const { rules } = content()
  const game = newGame(rules, 1)
  for (const id of rules.countries) expect(game.countries[id]!.stability, id).toBe(fixed(50))
  expect(Object.values(game.provinces).some((p) => p.revolt)).toBe(false)
})

test('the government starts at Moderate with the spec tax levels', () => {
  const { government } = content().rules
  expect(government.startTaxLevel).toBe('moderate')
  expect(government.taxLevels.map((l) => [l.id, l.tax, l.stability])).toEqual([
    ['very_low', percent(-40), fixed(20)],
    ['low', percent(-20), fixed(10)],
    ['moderate', 0, 0],
    ['high', percent(20), fixed(-10)],
    ['very_high', percent(40), fixed(-20)],
  ])
  expect(government.revolt.threshold).toBe(fixed(30))
})

test('the three advisors and manpower load with the spec values', () => {
  const { advisors, government } = content().rules
  expect(advisors.types.map((t) => t.id)).toEqual(['interior', 'treasury', 'justice'])
  expect(advisors.types[0]!.stabilityPerStat).toBe(fixed(2))
  expect(advisors.types[1]!.taxPerStat).toBe(percent(2))
  expect(advisors.types[2]!.corruptionCutPerStat).toBe(percent(4))
  expect(advisors.candidatesPerType).toBe(3)
  expect(advisors.salaryPerStat).toBe(fixed(1))
  expect(advisors.names.given).toHaveLength(20)
  expect(advisors.names.family).toHaveLength(20)
  expect(government.manpower).toEqual({
    base: percent(5),
    perPoint: percent(0.1),
    min: percent(1),
    max: percent(10),
  })
})

test("on the first day, a rich country's month of tax is more than a poor one's", () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  expect(monthOfTax(g, rules, 'aidmir')).toBeGreaterThan(monthOfTax(g, rules, 'mercia'))
  expect(monthOfTax(g, rules, 'aidmir')).toBeGreaterThan(fixed(100))
})

test('the twelve kingdom events and the royal festival load', () => {
  const { events, decisions } = content().rules
  expect(events.events.map((e) => e.id)).toEqual([
    'famine',
    'harvest_festival',
    'plague',
    'peasant_unrest',
    'generous_patron',
    'bountiful_harvest',
    'earthquake',
    'freemen',
    'nobles_refuse_tax',
    'corrupt_official',
    'bandits',
    'advisor_retires',
  ])
  expect(events.events.filter((e) => e.who !== null).map((e) => [e.id, e.who])).toEqual([
    ['freemen', ['aidmir']],
  ])
  expect(events.oneInDays).toBe(150)
  expect(events.minMonthOfTax).toBe(fixed(10))
  expect(decisions).toEqual([
    expect.objectContaining({
      id: 'royal_festival',
      cooldownMonths: 60,
      effects: [
        { kind: 'gold', months: fixed(-3) },
        {
          kind: 'modifier',
          modifier: 'stabilityTarget',
          amount: fixed(10),
          months: 12,
          on: 'country',
        },
      ],
    }),
  ])
})

test('a year of the base game runs in well under a second', () => {
  const { rules } = content()
  let g = newGame(rules, 1)
  const started = performance.now()
  for (let i = 0; i < 365; i++) g = advanceDay(g, rules)
  const seconds = (performance.now() - started) / 1000
  console.log(`base game: a year took ${seconds.toFixed(3)} s`)
  expect(seconds).toBeLessThan(2) // loose, so CI isn't flaky; the goal is under 0.2 s on the developer's machine
})
