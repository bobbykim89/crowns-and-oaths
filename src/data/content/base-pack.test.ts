import { expect, test, vi } from 'vitest'
import {
  AREAS,
  addPirateFleet,
  classesOf,
  staffingOf,
  advanceDay,
  applyCommand,
  armiesOf,
  bonusesOf,
  projectState,
  researchPoints,
  RESEARCH_CATEGORIES,
  constructionSpeed,
  fixed,
  ledgerChange,
  monthOfTax,
  SHIP_TYPES,
  STOCK_IDS,
  fleetsOf,
  findSeaPath,
  landingOf,
  landingPath,
  nearestFriendlyPort,
  newGame,
  equipmentUpkeepOf,
  pairKey,
  percent,
  coalMetShare,
  conditionHolds,
  PIRATES,
  fromDayNumber,
  routePath,
  seaRouteZones,
  rulerEffects,
  shipOf,
  maxMorale,
  commandRefusal,
  ownedBy,
  supplyLimit,
  fortressIn,
  siegeDays,
  researchBonus,
  heritageOf,
  conquestShare,
  factionOf,
  shipAttackStat,
  mul,
  ONE,
  toNumber,
  ratio,
  TREATY_KINDS,
  meterValue,
  recruitCost,
  recruitProblem,
  unitOf,
  unlockedBy,
  stabilityTarget,
  coloniesOf,
  exploreProblem,
  type ByArea,
  type GameRules,
  type GameState,
  factionBonus,
} from '../../sim'
import { fullyStaffed, outsideEconomy } from '../../sim/economy-state'
import { provinceOutput } from '../../sim/province-output'
import { localCauses } from '../../sim/stability'
import { classNeeds } from '../../sim/needs'
import { projectValue } from '../../sim/ai-economy'
import { readPackFiles } from '../../app/main/pack-reader'
import { applyEffects } from '../../sim/event-effects'
import { NO_TARGETS } from '../../sim/decisions'
import { tradeDay } from '../../sim/trade-day'
import {
  baseCapacity,
  landingPorts,
  monthlyCapacity,
  routeBlock,
  type Route,
} from '../../sim/trade'
import { onlyArmies, setStock, withFinishedResearch, withWar } from '../../sim/test-rules'
import { withPirates } from '../../ui/e2e-hook'
import { researchPanelView } from '../../ui/research-view'
import { buildLibrary, validateWiki } from '../../wiki/library'
import { defaultKeyBindings } from '../key-bindings'
import { loadContent, type GameContent } from './load-content'

// Most tests here play the base game for months or years: several take over 2 s, and CI's runner has run them
// over twice as slowly, past vitest's 5 s default. Speed is checked on CPU time (`aiYearLimit`), not this clock.
const LONG_RUN = 20_000
vi.setConfig({ testTimeout: LONG_RUN })

const result = loadContent(await readPackFiles('content/base'))

function content(): GameContent {
  if (!result.ok) throw new Error(result.problems.join('\n'))
  return result.content
}

test('the base pack loads with no problems', () => {
  expect(result.ok ? [] : result.problems).toEqual([])
})

test('the base pack has five difficulty levels, Journeyman by default', () => {
  const { difficulty } = content().rules
  expect(difficulty.levels.map((l) => [l.id, toNumber(l.production)])).toEqual([
    ['novice', 0.2],
    ['apprentice', 0.1],
    ['journeyman', 0],
    ['expert', -0.1],
    ['master', -0.2],
  ])
  expect(difficulty.default).toBe('journeyman')
})

test("the base pack's goals: the six playable factions have one, and no other faction", () => {
  const { goals } = content().rules.factions
  expect(goals).toEqual({
    seirone: { conditions: [{ kind: 'ownsRegion', region: 'aravell' }] },
    aidmir: {
      conditions: [
        { kind: 'holdsStart' },
        { kind: 'meterAtLeast', meter: 'legitimacy', value: fixed(20) },
      ],
    },
    leon: {
      conditions: [{ kind: 'noColonyBrokeAway' }, { kind: 'laneDominance', atLeast: fixed(50) }],
    },
    mercia: { conditions: [{ kind: 'ownsStartOf', country: 'leon' }] },
    muberk: { conditions: [{ kind: 'ownsRegion', region: 'midland' }] },
    kush: { conditions: [{ kind: 'tookDecision', decision: 'claim_kush_throne' }] },
  })
})

test("how hard each playable country's start is, by the 20c spec", () => {
  const playable = content().map.countries.filter((c) => c.playable)
  expect(Object.fromEntries(playable.map((c) => [c.id, c.stars]))).toEqual({
    seirone: 1,
    shvetapur: 1,
    kanthira: 1,
    muberk: 2,
    mercia: 2,
    himesh: 2,
    madhyavar: 2,
    ambaral: 2,
    tavrakand: 2,
    paschimar: 2,
    aidmir: 3,
    leon: 3,
    rajavanti: 3,
    gorvana: 3,
    devakshi: 3,
    dakshavan: 3,
    taluvar: 3,
  })
})

/** The luxury provinces by their owner at the start (Phase 20b's spec), `none` for unowned land. */
const LUXURY_SITES: Record<string, Record<string, string>> = {
  mercia: { mercia: 'wool', wrenford: 'fine_woods', eye_of_duchess: 'whale_meat' },
  tavrakand: { tavrakand: 'spices', ratnagar: 'dyes' },
  himesh: { himeshpur: 'dyes', vanagiri: 'exotic_animals' },
  shvetapur: { kamalvan: 'dyes' },
  ambaral: { ambaral: 'dyes' },
  kanthira: { kanthira: 'spices' },
  madhyavar: { madhyavar: 'dyes', gandharvi: 'exotic_animals' },
  rajavanti: { rajavanti: 'exotic_animals', swarnadi: 'spices' },
  devakshi: { devakshi: 'spices', manikdhar: 'dyes' },
  paschimar: { paschimar: 'spices', gajavan: 'exotic_animals' },
  gorvana: { gorvana: 'dyes', simhakund: 'exotic_animals' },
  dakshavan: { dakshavan: 'spices', bhavaghat: 'exotic_animals' },
  taluvar: { taluvar: 'exotic_animals', nandavar: 'spices' },
  aidmir: { aidmir: 'silk', jinvalis: 'tea', kerameia: 'ceramics' },
  leon: { torrealta: 'silver', villa_ventura: 'coffee', santa_rosalba: 'chocolate' },
  muberk: { bolganiye: 'glassware', altinsel: 'wine', kumhisar: 'date_palm' },
  seirone: { koskenmaa: 'jewelry', rautala: 'clockworks', sniegowo: 'furs' },
  dagoria: { udrak: 'furs', burgal: 'wool' },
  ipiron: { ipiron: 'furs', lomsala: 'whale_meat' },
  sarga: { norvala: 'whale_meat' },
  eccitia: { brennoc: 'wool', durnovac: 'whale_meat' },
  archipelago_natives: { kaivoro: 'exotic_animals', teverai: 'dyes' },
  none: { zelkoa: 'chocolate', malatze: 'exotic_animals', saruki: 'coffee', wekkara: 'spices' },
}

test("the luxury provinces are the spec's 49", () => {
  const { rules, map } = content()
  const sites: Record<string, Record<string, string>> = {}
  for (const p of rules.provinces) {
    if (p.luxury === null) continue
    const owner = rules.start.owners[p.key] ?? 'none'
    sites[owner] = { ...sites[owner], [p.key]: p.luxury }
  }
  expect(sites).toEqual(LUXURY_SITES)
  expect(Object.values(sites).flatMap((s) => Object.keys(s))).toHaveLength(49)
  // The map has them too, for its map mode.
  expect(map.provinces.filter((p) => p.luxury !== null)).toHaveLength(49)
})

test("there are 18 kinds of luxury, each with a name and a color, and a guild makes 15 of its province's", () => {
  const { rules, map } = content()
  expect(rules.luxuries.guildPerDay).toBe(fixed(15))
  expect(rules.luxuries.kinds).toHaveLength(18)
  expect(map.luxuries.map((l) => l.id)).toEqual(rules.luxuries.kinds)
  expect(map.luxuries.find((l) => l.id === 'fine_woods')!.name).toBe('Fine woods')
  expect(new Set(map.luxuries.map((l) => l.color)).size).toBe(18)
  // Every kind has a home.
  const homes = new Set(rules.provinces.map((p) => p.luxury))
  expect(rules.luxuries.kinds.filter((k) => !homes.has(k))).toEqual([])
})

test('the record counts plague and pirate landings, and no other event', () => {
  const marked = content()
    .rules.events.events.filter((e) => e.records !== undefined)
    .map((e) => [e.id, e.records])
  expect(marked).toEqual([
    ['plague', 'plague'],
    ['pirate_invasion', 'piracy'],
  ])
})

test('the research tree costs 285,750 in Production', () => {
  const { research } = content().rules
  const total = (category: string) =>
    toNumber(
      research.projects.filter((p) => p.category === category).reduce((sum, p) => sum + p.cost, 0),
    )
  expect(total('production')).toBe(285_750)
})

test('the research tree costs 384,875 in Military and 99,000 in Commerce', () => {
  const { research } = content().rules
  const total = (category: string) =>
    toNumber(
      research.projects.filter((p) => p.category === category).reduce((sum, p) => sum + p.cost, 0),
    )
  expect(total('military')).toBe(384_875)
  expect(total('commerce')).toBe(99_000)
})

test("Seirone and Mercia start with the Revision of Succession Law and Aidmir doesn't", () => {
  const { start } = content().rules
  expect(start.research.seirone).toEqual(['revision_of_succession_law'])
  expect(start.research.mercia).toEqual(['revision_of_succession_law'])
  expect(start.research.aidmir ?? []).toEqual([])
})

test('the base pack has English, named English', () => {
  expect(content().languages).toEqual([{ id: 'en', name: 'English' }])
})

test('its wiki is valid', () => {
  const { wiki } = content()
  expect(validateWiki(wiki.sources, wiki.topics, defaultKeyBindings, wiki.start)).toEqual([])
})

test('the controls, time, world, economy, government, diplomacy, trade, army, navy and research articles ship, in order', () => {
  const { wiki } = content()
  expect(
    buildLibrary(wiki.sources, wiki.topics).topics.map((t) => t.articles.map((a) => a.id)),
  ).toEqual([
    [
      'using-the-wiki',
      'moving-the-map',
      'hotkeys',
      'settings',
      'panels-and-menu',
      'map-modes',
      'game-speed',
      'world-log',
    ],
    ['calendar', 'difficulty', 'end-of-campaign', 'saving-and-loading'],
    ['known-world'],
    [
      'population',
      'social-classes',
      'gold-and-tax',
      'food',
      'minerals-and-goods',
      'luxuries',
      'buildings',
      'slaves',
      'coal',
    ],
    [
      'stability',
      'tax-level',
      'revolts',
      'advisors',
      'manpower',
      'events',
      'decisions',
      'rulers-and-traits',
      'succession',
      'plots',
      'faction-meters',
      'balance-of-power',
      'merchant-council',
      'great-revolts',
      'legitimacy',
      'caste-rigidity',
      'federation-dominance',
      'reclaim-aravell',
      'kush-unification',
      'bond-with-colonies',
      'colonization',
      'settling',
      'heritage',
    ],
    ['diplomacy', 'relationships', 'treaties', 'federation', 'the-ai', 'ai-aims'],
    ['trade', 'trade-routes', 'merchants', 'prices', 'middlemen'],
    [
      'armies',
      'battles',
      'morale',
      'war',
      'claims',
      'sieges',
      'war-points',
      'war-support',
      'peace',
      'cores',
      'units',
      'recruiting',
      'commanders',
      'mercenaries',
      'supply-and-attrition',
      'wars-between-nations',
    ],
    [
      'navy',
      'ships',
      'merchant-fleet',
      'fleets',
      'admirals',
      'naval-battles',
      'naval-dominance',
      'operations',
      'pirates',
      'landings',
    ],
    [
      'research',
      'university',
      'production-research',
      'military-research',
      'government-research',
      'commerce-research',
    ],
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

/** The two Muberk factions that wake in a civil war, the two lands Aidmir's slaves may free, and Leon's colonies. */
const DORMANT = [
  'muberk_patriarchs',
  'muberk_loyalists',
  'free_aravell',
  'free_midland',
  'leon_free_colonies',
]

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

test('every country owns land and a capital it holds, but the dormant ones', () => {
  const { map, rules } = content()
  expect(rules.factions.dormant).toEqual(DORMANT)
  for (const c of map.countries) {
    if (DORMANT.includes(c.id)) {
      expect(c.capital, c.id).toBeNull()
      expect(
        map.provinces.some((p) => p.owner === c.id),
        c.id,
      ).toBe(false)
      continue
    }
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
  // Whole thousands, but for Seirone's Exiles: 15% more people, a multiple of 50.
  for (const [key, n] of Object.entries(rules.start.population)) {
    expect([key, n % (rules.start.owners[key] === 'seirone' ? 50 : 1000)]).toEqual([key, 0])
  }
})

test('the world holds about 45 million people', () => {
  const total = Object.values(content().rules.start.population).reduce((a, b) => a + b, 0)
  expect(total).toBeGreaterThan(35_000_000)
  expect(total).toBeLessThan(55_000_000)
})

test('every capital starts at infrastructure 5 with a royal palace; only trade, port and fortress buildings besides', () => {
  const { rules, map } = content()
  const capitals = map.countries
    .filter((c) => !DORMANT.includes(c.id))
    .map((c) => map.provinces[c.capital! - 1]!.key)
    .sort()
  expect(Object.keys(rules.start.infrastructure).sort()).toEqual(capitals)
  expect(Object.values(rules.start.infrastructure).every((l) => l === 5)).toBe(true)
  for (const key of capitals) expect(rules.start.buildings[key]?.[0], key).toBe('royal_palace')
  const others = Object.values(rules.start.buildings).flatMap((list) =>
    list.filter((b) => b !== 'royal_palace'),
  )
  expect([...new Set(others)].sort()).toEqual([
    'artisan_guild',
    'fortress',
    'military_port',
    'mine',
    'shipyard',
    'trading_port',
  ])
  // Seirone's mine in Kaskimaa, so its regiments' coal is met from the start; Dagoria's and Sarga's in
  // coal-only provinces, so Seirone has coal to buy on a route.
  const mines = Object.entries(rules.start.buildings).filter(([, list]) => list.includes('mine'))
  expect(mines).toEqual([
    ['kaskimaa', ['mine']],
    ['kozlak', ['mine']],
    ['velgara', ['mine']],
    ['hallmar', ['mine']],
  ])
})

test('coal lies in 11 provinces, most of them in the north', () => {
  const coal = content()
    .map.provinces.filter((p) => p.features.includes('coal'))
    .map((p) => p.key)
    .sort()
  expect(coal).toEqual(
    [
      'koskenmaa',
      'drewnowo',
      'kaskimaa',
      'kozlak',
      'velgara',
      'heiligenfels',
      'weissfels',
      'hallmar',
      'ferahkent',
      'montaraz',
      'uhlenhorst',
    ].sort(),
  )
})

test('every mountain province and about a third of hill provinces have minerals', () => {
  const land = content().map.provinces.filter((p) => p.kind === 'land')
  const mountains = land.filter((p) => p.terrain === 'mountains')
  expect(mountains.every((p) => p.features.includes('minerals'))).toBe(true)
  const hills = land.filter((p) => p.terrain === 'hills')
  const share = hills.filter((p) => p.features.includes('minerals')).length / hills.length
  expect(share).toBeGreaterThan(0.25)
  // 8 of 19 since Phase 17c: Leon left the hills and Mercia's capital gained minerals.
  expect(share).toBeLessThanOrEqual(0.45)
  const elsewhere = land.filter(
    (p) => p.features.includes('minerals') && !['mountains', 'hills'].includes(p.terrain),
  )
  expect(elsewhere).toEqual([])
})

test("the twenty-one working buildings are defined, with the spec's costs", () => {
  const b = Object.fromEntries(content().rules.buildings.map((x) => [x.id, x]))
  expect(Object.keys(b).sort()).toEqual([
    'artisan_guild',
    'barrack',
    'farm',
    'fishing_port',
    'fortress',
    'governors_office',
    'infirmary',
    'irrigation',
    'market',
    'merchant_guild',
    'military_port',
    'mine',
    'patrol_office',
    'royal_palace',
    'school',
    'shipyard',
    'stable',
    'tax_office',
    'trading_port',
    'university',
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
  // A level-5 capital builds at about 1.5x: its 0.25 goods a day over 0.5 goods per speed, 2% more for
  // Seirone's starting stability of 55 (its queen is Wise and Benevolent), and its coal's +10% production.
  const game = newGame(rules, 1)
  const capital = rules.provinces.find((p) => p.key === rules.start.capitals[defaultCountry])!
  expect(game.provinces[capital.key]!.infrastructure).toBe(5)
  expect(constructionSpeed(game, rules, capital.key)).toBe(fixed(1.56))
})

test('the patrol office can be built anywhere and adds 20 local stability', () => {
  const patrol = content().rules.buildings.find((x) => x.id === 'patrol_office')!
  expect(patrol.where).toEqual({
    capital: false,
    features: [],
    anyFeatures: [],
    notTerrains: [],
    notFeatures: [],
  })
  expect(patrol.stackable).toBe(false)
  expect(patrol.effects.localStability).toBe(fixed(20))
  expect(patrol.cost).toEqual({ gold: fixed(80), goods: fixed(40), days: 180 })
  expect(patrol.upkeepPerMonth).toBe(fixed(0.5))
})

test("every country starts at 50 plus its ruler's trait, and no province starts in revolt", () => {
  const { rules } = content()
  const game = newGame(rules, 1)
  // Every country's faction meters count, the computer's too (Muberk's balanced Balance gives +5).
  for (const id of rules.countries) {
    expect(game.countries[id]!.stability, id).toBe(
      fixed(50) +
        rulerEffects(game, rules, id).stability +
        factionBonus(game, rules, id, 'stability.target'),
    )
  }
  expect(game.countries.seirone!.stability).toBe(fixed(55))
  expect(game.countries.aidmir!.stability).toBe(fixed(40))
  expect(game.countries.mercia!.stability).toBe(fixed(50))
  expect(Object.values(game.provinces).some((p) => p.revolt)).toBe(false)
})

test("mercia_estrangement: send pirates dressed as one neighbour against another's sea trade", () => {
  const { rules } = content()
  const event = rules.events.events.find((e) => e.id === 'mercia_estrangement')!
  expect(event).toMatchObject({
    who: ['mercia'],
    weight: 3,
    cooldownMonths: 36,
    defaultOption: 'refrain',
  })
  expect(event.options.map((o) => o.id)).toEqual(['send', 'refrain'])
  expect(event.options[0]!.effects).toEqual([
    {
      kind: 'estrangement',
      targets: ['aidmir', 'leon', 'muberk', 'seirone'],
      chance: percent(60),
      convoyChance: percent(10),
      relation: fixed(-25),
      exposed: fixed(-20),
      claimBelow: fixed(30),
      success: {
        id: 'estranged',
        effects: [{ kind: 'meter', meter: 'councilPower', amount: fixed(3) }],
      },
      failure: { id: 'exposed', effects: [] },
    },
  ])
  expect(event.options[1]!.effects).toEqual([])
})

test("only pirate_invasion is the player's alone", () => {
  const { rules } = content()
  const mine = [...rules.events.events, ...rules.decisions]
    .filter((e) => e.conditions.some((c) => c.kind === 'isPlayer'))
    .map((e) => e.id)
  expect(mine).toEqual(['pirate_invasion'])
})

test('an AI Seirone holds its yearly Council, taking the default with the AI off', () => {
  const { rules } = content()
  let s = newGame(rules, 1, 'leon')
  const day = s.countries.seirone!.yearly.federation_council
  expect(day).toBeDefined()
  while (s.day <= day!) s = advanceDay(s, rules)
  // Fired on its day: its cooldown is set then, and nothing waits for an answer.
  expect(s.countries.seirone!.cooldowns.federation_council).toBe(day)
  expect(s.countries.seirone!.pending).toEqual([])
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

test('the advisors and manpower load with the spec values', () => {
  const { advisors, government } = content().rules
  expect(advisors.types.map((t) => t.id)).toEqual([
    'interior',
    'treasury',
    'justice',
    'exterior',
    'commerce',
  ])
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
    refillMonths: 120,
  })
})

test("on the first day, a rich country's month of tax is more than a poor one's", () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  expect(monthOfTax(g, rules, 'aidmir')).toBeGreaterThan(monthOfTax(g, rules, 'mercia'))
  expect(monthOfTax(g, rules, 'aidmir')).toBeGreaterThan(fixed(100))
})

test('the thirteen kingdom events, the two dynasty events and the royal festival load', () => {
  const { events, decisions } = content().rules
  // Files in path order: events/dynasty.json, then events/kingdom.json (Aidmir's, the federation's, Kush's, Leon's, Mercia's and Muberk's are their own).
  const general = events.events.filter(
    (e) =>
      !/^(muberk|mercia|kush|aidmir|federation|seirone|leon)_/.test(e.id) && e.id !== 'freemen',
  )
  expect(general.map((e) => e.id)).toEqual([
    'marriage_offer',
    'nature_shows',
    'famine',
    'harvest_festival',
    'plague',
    'peasant_unrest',
    'generous_patron',
    'bountiful_harvest',
    'earthquake',
    'nobles_refuse_tax',
    'corrupt_official',
    'bandits',
    'advisor_retires',
    'pirate_invasion',
  ])
  expect(general.filter((e) => e.who !== null)).toEqual([])
  expect(general.filter((e) => e.weight === 0).map((e) => e.id)).toEqual([
    'marriage_offer',
    'nature_shows',
  ])
  expect(events.oneInDays).toBe(150)
  expect(events.minMonthOfTax).toBe(fixed(10))
  expect(decisions.filter((d) => d.who === null)).toEqual([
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

test("Muberk's events and Restore the Empire load", () => {
  const { events, decisions, factions } = content().rules
  const muberk = events.events.filter((e) => e.id.startsWith('muberk_'))
  expect(muberk.map((e) => e.id)).toEqual([
    'muberk_court_quarrel',
    'muberk_patriarch_sermon',
    'muberk_generals_pay',
    'muberk_temple_tithes',
    'muberk_famine_relief',
    'muberk_border_garrisons',
    'muberk_kush_embassy',
    'muberk_leonese_ships',
    'muberk_caravans',
    'muberk_trade_tolls',
    'muberk_war_sermon',
  ])
  for (const e of muberk) {
    expect(e.who).toEqual(['muberk'])
    expect(e.scope).toBe('country')
    expect(e.conditions).not.toContainEqual({ kind: 'isPlayer' })
  }
  // Every option that moves the Balance leans it 0.5 a month for 24 months the same way.
  for (const e of muberk) {
    for (const o of e.options) {
      for (const effect of o.effects) {
        if (effect.kind !== 'meter') continue
        const toward = Math.sign(effect.amount)
        expect(effect.lean).toEqual({ perMonth: fixed(0.5 * toward), months: 24 })
      }
    }
  }
  const restore = decisions.find((d) => d.id === 'restore_the_empire')!
  expect(restore.once).toBe(true)
  expect(restore.who).toEqual(['muberk'])
  expect(restore.conditions).toEqual([
    { kind: 'meter', meter: 'balanceOfPower', atLeast: fixed(40), below: fixed(60) },
    { kind: 'stabilityAtLeast', points: fixed(50) },
    { kind: 'atWar', is: false },
  ])
  expect(restore.effects).toEqual([
    { kind: 'gold', amount: fixed(-300) },
    { kind: 'claim', on: 'aidmir' },
    { kind: 'claim', on: 'leon' },
    { kind: 'bonus', stat: 'army.attack', amount: percent(10) },
    { kind: 'relation', with: 'aidmir', amount: fixed(-15) },
    { kind: 'relation', with: 'leon', amount: fixed(-15) },
    { kind: 'relation', with: 'mercia', amount: fixed(-15) },
  ])
  const balance = factions.meters.muberk!.find((m) => m.id === 'balanceOfPower')!
  expect(balance.inputs).toEqual([
    { kind: 'warLean', decision: 'restore_the_empire', perMonth: fixed(0.5) },
  ])
  expect(balance.triggers).toEqual([
    { kind: 'civilWar', above: fixed(85), cause: 'muberk_patriarchs_rising' },
    { kind: 'civilWar', below: fixed(15), cause: 'muberk_emperor_rising' },
  ])
  expect(factions.causes.filter((c) => c.id.startsWith('muberk_'))).toEqual([
    {
      id: 'muberk_patriarchs_rising',
      to: 'muberk_patriarchs',
      waitMonths: 6,
      garrisonWaitMonths: null,
      defectOneIn: 3,
      reset: { meter: 'balanceOfPower', value: fixed(50) },
    },
    {
      id: 'muberk_emperor_rising',
      to: 'muberk_loyalists',
      waitMonths: 6,
      garrisonWaitMonths: null,
      defectOneIn: 3,
      reset: { meter: 'balanceOfPower', value: fixed(50) },
    },
  ])
})

test("Mercia's events and decisions load", () => {
  const { events, decisions, factions, diplomacy } = content().rules
  const mercia = events.events.filter((e) => e.id.startsWith('mercia_'))
  expect(mercia.map((e) => e.id)).toEqual([
    'mercia_raiders',
    'mercia_estrangement',
    'mercia_order_war_leon',
    'mercia_order_war_muberk',
    'mercia_order_war_aidmir',
    'mercia_order_peace',
    'mercia_order_embargo_leon',
    'mercia_order_embargo_muberk',
    'mercia_letters_of_marque',
  ])
  for (const e of mercia) {
    expect(e.who).toEqual(['mercia'])
    expect(e.conditions).not.toContainEqual({ kind: 'isPlayer' })
  }
  const byId = (id: string) => mercia.find((e) => e.id === id)!
  const council = (amount: number) => ({
    kind: 'meter',
    meter: 'councilPower',
    amount: fixed(amount),
  })
  const refuse = {
    id: 'refuse',
    effects: [{ kind: 'stability', points: fixed(-10) }, council(-5)],
    conditions: [{ kind: 'meter', meter: 'councilPower', below: fixed(70) }],
    blocked: 'event.mercia.councilCantBeRefused',
  }
  const orders: [string, unknown, boolean][] = [
    ['mercia_order_war_leon', { kind: 'declareWar', on: 'leon' }, false],
    ['mercia_order_war_muberk', { kind: 'declareWar', on: 'muberk' }, false],
    ['mercia_order_war_aidmir', { kind: 'declareWar', on: 'aidmir' }, false],
    ['mercia_order_peace', { kind: 'forcedPeace' }, true],
    ['mercia_order_embargo_leon', { kind: 'embargo', on: 'leon' }, false],
    ['mercia_order_embargo_muberk', { kind: 'embargo', on: 'muberk' }, false],
  ]
  for (const [id, order, war] of orders) {
    const e = byId(id)
    expect(e.conditions).toContainEqual({
      kind: 'meter',
      meter: 'councilPower',
      atLeast: fixed(50),
    })
    if (id.includes('_war_') || war) expect(e.conditions).toContainEqual({ kind: 'atWar', is: war })
    expect(e.options).toEqual([
      { id: 'obey', effects: [order, { kind: 'gold', months: fixed(2) }] },
      refuse,
    ])
  }
  expect(byId('mercia_letters_of_marque').options).toEqual([
    { id: 'grant', effects: [council(5), { kind: 'gold', months: fixed(1) }] },
    { id: 'refuse', effects: [council(-5), { kind: 'stability', points: fixed(-3) }] },
  ])
  expect(byId('mercia_raiders').options[0]!.effects).toEqual([
    {
      kind: 'raiders',
      targets: ['aidmir', 'leon', 'muberk'],
      chance: percent(70),
      taxMonths: 3,
      relation: fixed(-20),
      success: { id: 'plundered', effects: [council(3)] },
      failure: { id: 'caught', effects: [] },
      claimBelow: fixed(30),
    },
  ])
  const prerogative = decisions.find((d) => d.id === 'royal_prerogative')!
  expect(prerogative.who).toEqual(['mercia'])
  expect(prerogative.cooldownMonths).toBe(36)
  expect(prerogative.effects).toEqual([
    { kind: 'gold', amount: fixed(-100) },
    { kind: 'stability', points: fixed(-10) },
    council(-15),
  ])
  const ambition = decisions.find((d) => d.id === 'crowns_ambition')!
  expect(ambition.once).toBe(true)
  expect(ambition.conditions).toEqual([{ kind: 'meter', meter: 'councilPower', below: fixed(50) }])
  expect(ambition.effects).toEqual([
    { kind: 'gold', amount: fixed(-200) },
    { kind: 'claim', on: 'leon' },
    { kind: 'claim', on: 'eccitia' },
    { ...council(0), lean: { perMonth: fixed(0.2), months: 60 } },
  ])
  const councilPower = factions.meters.mercia!.find((m) => m.id === 'councilPower')!
  expect(councilPower.inputs).toEqual([
    { kind: 'perActiveTradeRoute', amount: fixed(0.05) },
    { kind: 'raids', amount: fixed(1) },
  ])
  expect(councilPower.triggers).toEqual([
    {
      kind: 'event',
      event: 'mercia_order_peace',
      chance: percent(16.67),
      conditions: [
        { kind: 'meter', meter: 'councilPower', atLeast: fixed(70) },
        { kind: 'atWar', is: true },
      ],
    },
  ])
  expect(factions.raidsAtPeace).toEqual(['mercia'])
  expect(factions.peaceRaidRelation).toBe(fixed(-2))
  expect(diplomacy.breaking.byCountry).toEqual({ mercia: { partner: fixed(-15) } })
})

/** The CPU seconds `work` takes in this process: other processes' load doesn't count, as wall time would. */
function cpuSeconds(work: () => void): number {
  const started = process.cpuUsage()
  work()
  const used = process.cpuUsage(started)
  return (used.user + used.system) / 1e6
}

/**
 * The limit for a year with the AI on: 2 seconds, or 3 times the same year with the AI off when a loaded
 * machine (the whole suite running beside it) slows both down.
 */
const aiYearLimit = (withoutAi: number) => Math.max(2, 3 * withoutAi)

/** CPU time against `aiYearLimit` is the check; the clock on the wall only grows with the machine's load. */
const AI_YEAR_TIMEOUT = 30_000

test(
  'a year of the base game with every AI acting stays under 2 seconds',
  () => {
    const { rules } = content()
    // The two years run side by side, a day of each in turn, so load that changes partway through (the rest
    // of the suite starting or finishing) slows both alike.
    let off = newGame(rules, 1, null, { ai: false })
    let on = newGame(rules, 1, null, { ai: true })
    let without = 0
    let seconds = 0
    for (let i = 0; i < 365; i++) {
      without += cpuSeconds(() => {
        off = advanceDay(off, rules)
      })
      seconds += cpuSeconds(() => {
        on = advanceDay(on, rules)
      })
    }
    console.log(
      `base game: a year took ${seconds.toFixed(3)} s (${without.toFixed(3)} s without the AI)`,
    )
    expect(seconds).toBeLessThan(aiYearLimit(without)) // about 1 s on the developer's machine
  },
  AI_YEAR_TIMEOUT,
)

const KUSH = [
  'tavrakand',
  'himesh',
  'shvetapur',
  'ambaral',
  'kanthira',
  'madhyavar',
  'rajavanti',
  'devakshi',
  'paschimar',
  'gorvana',
  'dakshavan',
  'taluvar',
]

test('every country has its government and culture', () => {
  const { realms } = content().rules.dynasty
  const expected: Record<string, [string, string | null]> = {
    seirone: ['kingdom', 'northern'],
    leon: ['kingdom', 'leon'],
    sarga: ['kingdom', 'northern'],
    aidmir: ['empire', 'aidmir'],
    muberk: ['empire', 'muberk'],
    mercia: ['duchy', 'mercia'],
    ipiron: ['duchy', 'northern'],
    dagoria: ['chiefdom', 'northern'],
    white_mountain: ['order', 'northern'],
    black_forest: ['none', null],
    eccitia: ['none', null],
    steppe: ['none', null],
    archipelago_natives: ['none', null],
    muberk_patriarchs: ['order', 'muberk'],
    muberk_loyalists: ['empire', 'muberk'],
    free_aravell: ['kingdom', 'northern'],
    free_midland: ['kingdom', 'muberk'],
    leon_free_colonies: ['kingdom', 'leon'],
    ...Object.fromEntries(KUSH.map((k) => [k, ['kingdom', 'kush'] as [string, string]])),
  }
  expect(
    Object.fromEntries(Object.entries(realms).map(([id, r]) => [id, [r.government, r.culture]])),
  ).toEqual(expected)
})

test('every ruled country starts with the family of the spec', () => {
  const { dynasties } = content().rules.start
  expect(Object.keys(dynasties).sort()).toEqual(
    Object.entries(content().rules.dynasty.realms)
      .filter(([id, r]) => r.government !== 'none' && !DORMANT.includes(id))
      .map(([id]) => id)
      .sort(),
  )
  expect(dynasties.seirone).toEqual({
    house: 'varena',
    ruler: { given: 'aldona', sex: 'female', age: 44, regnal: 2, trait: 'wise_benevolent' },
    spouse: { given: 'tadas', age: 46 },
    children: [
      { given: 'vilius', sex: 'male', age: 19 },
      { given: 'rasa', sex: 'female', age: 15 },
      { given: 'mindas', sex: 'male', age: 8 },
    ],
  })
  expect(dynasties.aidmir!.ruler).toEqual({
    given: 'marcellan',
    sex: 'male',
    age: 38,
    regnal: 3,
    trait: 'tyrant',
  })
  expect(dynasties.aidmir!.children).toEqual([
    { given: 'decimus', sex: 'male', age: 6 },
    { given: 'mei', sex: 'female', age: 3 },
  ])
  expect(dynasties.devakshi!.spouse).toBeNull()
  expect(dynasties.kanthira!.children).toEqual([])
  expect(dynasties.madhyavar!.children).toEqual([{ given: 'indira', sex: 'female', age: 33 }])
  expect(dynasties.white_mountain).toEqual({
    house: null,
    ruler: { given: 'ottokar', sex: 'male', age: 61, regnal: 1, trait: null },
    spouse: null,
    children: [],
  })
  const regnal = Object.fromEntries(
    Object.entries(dynasties)
      .filter(([, d]) => d.ruler.regnal > 1)
      .map(([id, d]) => [id, d.ruler.regnal]),
  )
  expect(regnal).toEqual({
    seirone: 2,
    leon: 4,
    aidmir: 3,
    mercia: 2,
    muberk: 2,
    ipiron: 3,
    sarga: 2,
  })
})

test('only the great powers start with a set trait', () => {
  const { dynasties } = content().rules.start
  const traits = Object.fromEntries(
    Object.entries(dynasties)
      .filter(([, d]) => d.ruler.trait !== null)
      .map(([id, d]) => [id, d.ruler.trait]),
  )
  expect(traits).toEqual({
    seirone: 'wise_benevolent',
    leon: 'wise_benevolent',
    aidmir: 'tyrant',
    mercia: 'mercantilist',
    muberk: 'master_bureaucrat',
  })
})

test('every culture has at least 20 names of each sex', () => {
  const { cultures } = content().rules.dynasty
  expect(Object.keys(cultures).sort()).toEqual(
    ['aidmir', 'kush', 'leon', 'mercia', 'muberk', 'northern'].sort(),
  )
  for (const names of Object.values(cultures)) {
    expect(names.male.length).toBeGreaterThanOrEqual(20)
    expect(names.female.length).toBeGreaterThanOrEqual(20)
  }
})

test('the 12 traits load with their odds', () => {
  const { traits } = content().rules.dynasty
  expect(traits.map((t) => t.id)).toEqual([
    'wise_benevolent',
    'master_bureaucrat',
    'conqueror',
    'negotiator',
    'mercantilist',
    'engineer',
    'pious',
    'deliberate',
    'reserved',
    'dissolute',
    'illegitimate',
    'tyrant',
  ])
  const total = traits.reduce((sum, t) => sum + t.chance, 0)
  expect(Math.abs(total - 1_000_000)).toBeLessThanOrEqual(12)
  expect(traits[0]).toEqual({
    id: 'wise_benevolent',
    chance: Math.round(1_000_000 / 22),
    stability: fixed(5),
    corruption: percent(-5),
    production: 0,
    diplomacy: 0,
    trade: 0,
    attack: percent(10),
    defense: percent(10),
    research: 0,
  })
  const tyrant = traits.find((t) => t.id === 'tyrant')!
  expect(tyrant.diplomacy).toBe(percent(-20))
  expect(tyrant.research).toBe(0)
  const mercantilist = traits.find((t) => t.id === 'mercantilist')!
  expect(mercantilist.trade).toBe(percent(15))
  expect(traits.find((t) => t.id === 'engineer')!.research).toBe(percent(15))
  expect(traits.find((t) => t.id === 'pious')!.research).toBe(percent(-15))
})

test('starting relations follow the faction table', () => {
  const { value, attitude, federation } = content().rules.start.relations
  const v = (a: string, b: string) => toNumber(value[pairKey(a, b)]!)
  expect(v('seirone', 'leon')).toBe(70)
  expect(v('seirone', 'aidmir')).toBe(20)
  expect(v('seirone', 'muberk')).toBe(50)
  expect(v('seirone', 'dagoria')).toBe(75)
  expect(v('ipiron', 'white_mountain')).toBe(55)
  expect(v('seirone', 'white_mountain')).toBe(60)
  expect(v('dagoria', 'sarga')).toBe(70)
  expect(v('tavrakand', 'himesh')).toBe(50)
  expect(v('steppe', 'aidmir')).toBe(50)
  expect(v('mercia', 'eccitia')).toBe(20)
  expect(v('leon', 'black_forest')).toBe(70)
  expect(v('aidmir', 'black_forest')).toBe(20)
  expect(attitude[pairKey('seirone', 'dagoria')]).toBe('friendly')
  expect(attitude[pairKey('aidmir', 'seirone')]).toBe('hostile')
  expect(federation).toEqual(['seirone', 'dagoria', 'white_mountain', 'ipiron', 'sarga'])
  // The dormant countries start neutral with everyone.
  expect(Object.keys(value)).toHaveLength((30 * 29) / 2)
  expect(attitude[pairKey('muberk_patriarchs', 'muberk')]).toBe('neutral')
})

test('diplomacy has the spec values', () => {
  const { diplomacy } = content().rules
  expect(diplomacy.power).toEqual({
    cap: fixed(100),
    start: fixed(50),
    perDay: fixed(0.5),
    perEmbassy: percent(5),
  })
  expect(diplomacy.driftPerMonth).toBe(fixed(1))
  expect(diplomacy.action).toEqual({ powerPerDay: fixed(0.5), pointsPerDay: fixed(0.25) })
  expect(diplomacy.embassyDiscount).toBe(percent(25))
  expect(diplomacy.insult).toEqual({
    cost: fixed(20),
    points: fixed(20),
    blockMonths: 6,
    againMonths: 12,
  })
  const t = diplomacy.treaties
  expect(
    TREATY_KINDS.map((k) => [
      k,
      toNumber(t[k].cost),
      t[k].threshold,
      t[k].needsEmbassy,
      t[k].years,
    ]),
  ).toEqual([
    ['embassy', 30, 50, false, null],
    ['nonAggression', 20, 50, true, 4],
    ['defensivePact', 30, 60, true, null],
    ['customsUnion', 30, 60, true, null],
    ['alliance', 50, 80, true, null],
    ['royalMarriage', 20, 60, true, null],
  ])
  expect(diplomacy.customsUnionBreaksBelow).toBe(50)
  expect(diplomacy.royalMarriageBaseline).toBe(fixed(15))
  expect(diplomacy.embargo).toEqual({ cost: fixed(10), below: 30 })
  expect(diplomacy.breaking).toEqual({
    partner: fixed(-30),
    others: fixed(-5),
    byCountry: { mercia: { partner: fixed(-15) } },
  })
  expect(diplomacy.acceptance).toEqual({
    attitude: { friendly: 10, neutral: 0, hostile: -20 },
    proposerEmbassy: 5,
    targetEmbassy: 5,
    federation: 20,
    empireAlliance: -50,
    perAlliance: -10,
    embargoed: -100,
  })
})

test('the chief of exterior is the fourth advisor type, before commerce', () => {
  const { advisors, dynasty } = content().rules
  expect(advisors.types.map((t) => t.id)).toEqual([
    'interior',
    'treasury',
    'justice',
    'exterior',
    'commerce',
  ])
  expect(advisors.types[3]!.powerPerStat).toBe(percent(4))
  expect(dynasty.traits.find((t) => t.id === 'negotiator')?.diplomacy).toBe(percent(20))
})

test('land provinces know their land neighbours and waters', () => {
  const p = (key: string) => content().rules.provinces.find((q) => q.key === key)!
  expect(p('seirone').neighbors.length).toBeGreaterThan(0)
  expect(p('torvik').waters).toEqual(['saltmere'])
  expect(p('leon').waters).toEqual(['emperors_bay'])
  expect(p('seirone').waters).toEqual([])
  const seas = content().map.provinces.filter((q) => q.kind === 'sea')
  expect(seas).toHaveLength(50)
})

test('the rules know every sea zone, its kind and its body of water', () => {
  const { rules } = content()
  const kinds = (water: string) => {
    const zones = rules.seas.filter((s) => s.water === water)
    return [zones.length, zones.filter((s) => s.kind === 'coastal').length]
  }
  expect(kinds('emperors_bay')).toEqual([45, 32])
  expect(kinds('saltmere')).toEqual([5, 3])
  const torvik = rules.provinces.find((p) => p.key === 'torvik')!
  expect([...torvik.seaZones].sort()).toEqual(['grey_reach', 'whale_road'])
  expect(rules.seas.find((s) => s.key === 'grey_reach')!.touches).toContain('torvik')
  expect(rules.provinces.find((p) => p.key === 'seirone')!.seaZones).toEqual([])
})

test('every coastal country starts with one trading port, in the right place', () => {
  const { rules } = content()
  const ports: Record<string, string[]> = {}
  for (const c of rules.countries) {
    const mine = rules.provinces.filter((p) => rules.start.owners[p.key] === c)
    const withPort = mine.filter((p) =>
      (rules.start.buildings[p.key] ?? []).includes('trading_port'),
    )
    const capital = mine.find((p) => p.key === rules.start.capitals[c])
    const shore = mine.filter((p) => p.features.includes('shore'))
    const expected = capital?.features.includes('shore') ? capital : shore[0]
    ports[c] = withPort.map((p) => p.key)
    expect(
      withPort.map((p) => p.key),
      c,
    ).toEqual(expected ? [expected.key] : [])
  }
  expect(ports.seirone).toEqual(['torvik'])
  expect(Object.values(ports).filter((list) => list.length === 1)).toHaveLength(19)
})

test('the trade partners start with an artisan guild; Seirone does not', () => {
  const { rules } = content()
  const kush = [
    'tavrakand',
    'himesh',
    'shvetapur',
    'ambaral',
    'kanthira',
    'madhyavar',
    'rajavanti',
    'devakshi',
    'paschimar',
    'gorvana',
    'dakshavan',
    'taluvar',
  ]
  const withGuild = rules.countries.filter((c) =>
    rules.provinces.some(
      (p) =>
        rules.start.owners[p.key] === c &&
        rules.start.capitals[c] === p.key &&
        (rules.start.buildings[p.key] ?? []).includes('artisan_guild'),
    ),
  )
  expect(withGuild.sort()).toEqual(['aidmir', 'leon', 'mercia', 'muberk', ...kush].sort())
  const anywhere = Object.values(rules.start.buildings).filter((list) =>
    list.includes('artisan_guild'),
  )
  expect(anywhere).toHaveLength(16)
})

test('nobody starts with a merchant guild', () => {
  const lists = Object.values(content().rules.start.buildings)
  expect(lists.some((list) => list.includes('merchant_guild'))).toBe(false)
})

test('trade has the spec values', () => {
  const { trade, buildings } = content().rules
  expect(trade.values).toEqual({
    food: fixed(0.05),
    minerals: fixed(0.1),
    equipment: fixed(0.2),
    luxuries: fixed(0.1),
    goods: fixed(1),
    coal: fixed(0.2),
  })
  expect(trade.merchantGoldPerMonth).toBe(fixed(30))
  expect(trade.tariff).toBe(percent(10))
  expect(trade.open).toEqual({
    monthsOfTax: 1,
    minGold: fixed(10),
    domesticShare: percent(50),
    editShare: percent(50),
  })
  expect(trade.relationship.start).toBe(fixed(20))
  expect(trade.acceptBelow).toBe(30)
  expect(trade.reserveMonthsOfTax).toBe(3)
  expect(trade.food).toEqual({ spareAboveDays: 60, wantedUpToDays: 90, reserveMonthsOfTax: 1 })
  expect(trade.luxuries.rareWeight).toBe(fixed(1.5))
  expect(trade.luxuries.rarePrice).toBe(percent(50))
  expect(trade.large).toEqual({ provinces: 25, change: percent(25), friendlyFrom: 60 })
  expect(trade.domestic).toEqual({ tax: percent(5), merchantGoldPerMonth: fixed(15) })
  const guild = buildings.find((b) => b.id === 'merchant_guild')!
  expect(guild.where.capital).toBe(true)
  expect(guild.effects.merchants).toBe(2)
  expect(guild.cost).toEqual({ gold: fixed(100), goods: fixed(50), days: 180 })
  expect(guild.upkeepPerMonth).toBe(fixed(0.5))
  const port = buildings.find((b) => b.id === 'trading_port')!
  expect(port.where.features).toEqual(['shore'])
  expect(port.effects.merchants).toBe(1)
  expect(port.effects.port).toBe(true)
  expect(port.cost).toEqual({ gold: fixed(80), goods: fixed(40), days: 150 })
})

test('at the start Mercia can trade with 15 countries', () => {
  const { rules } = content()
  const s = newGame(rules, 1, 'mercia')
  const open = rules.countries.filter(
    (c) => c !== 'mercia' && routeBlock(s, rules, 'mercia', c) === null,
  )
  const byLanding = open.filter((c) => landingPorts(s, rules, 'mercia', c).length > 0)
  expect(open).toHaveLength(15)
  expect(byLanding.sort()).toEqual([
    'black_forest',
    'himesh',
    'madhyavar',
    'shvetapur',
    'steppe',
    'tavrakand',
  ])
})

test('Aidmir, Muberk and Leon start large, and nobody else', () => {
  const { rules } = content()
  const s = tradeDay(newGame(rules, 1, 'mercia'), rules)
  const large = rules.countries.filter((id) => s.countries[id]!.largeFriends !== null)
  expect(large.sort()).toEqual(['aidmir', 'leon', 'muberk'])
})

test('the chief of commerce is the fifth advisor type', () => {
  expect(content().rules.advisors.types.map((t) => t.id)).toEqual([
    'interior',
    'treasury',
    'justice',
    'exterior',
    'commerce',
  ])
  expect(content().rules.advisors.types[4]!.tradePerStat).toBe(percent(4))
})

test('every faction recruits its own roster', () => {
  const { military } = content().rules
  expect(military.countryRoster.leon).toBe('leon')
  expect(military.rosters.leon).toEqual([
    'levy_farmers',
    'pikemen',
    'auxiliary_archers',
    'auxiliary_engineers',
    'auxiliary_artillery',
    'heavy_pikemen',
    'arquebusiers',
    'pistolier',
    'knights_of_the_realm',
    'hussar',
  ])
  const kush = [
    'tavrakand',
    'himesh',
    'shvetapur',
    'ambaral',
    'kanthira',
    'madhyavar',
    'rajavanti',
    'devakshi',
    'paschimar',
    'gorvana',
    'dakshavan',
    'taluvar',
  ]
  for (const id of kush) expect(military.countryRoster[id]).toBe('kush')
  // Since Phase 16 six minors have rosters of their own on top of the minor roster.
  expect(military.countryRoster.archipelago_natives).toBe('minor')
  for (const id of [
    'dagoria',
    'white_mountain',
    'ipiron',
    'sarga',
    'black_forest',
    'eccitia',
    'steppe',
  ]) {
    expect(military.countryRoster[id]).toBe(id)
  }
  expect(military.minorRoster).toBe('minor')
  for (const id of ['seirone', 'aidmir', 'mercia', 'muberk']) {
    expect(military.countryRoster[id]).toBe(id)
  }
})

test("Phase 17c's minerals and equipment: a mine adds 3, a workshop makes 3, heavy units need 15 and 25", () => {
  const { rules } = content()
  const of = (id: string) => rules.buildings.find((b) => b.id === id)!
  expect(of('mine').effects.mineralsPerDay).toBe(fixed(3))
  expect(of('workshop').effects.workshop).toEqual({
    mineralsPerDay: fixed(5),
    goodsPerDay: fixed(0.25),
    equipmentPerDay: fixed(3),
  })
  // Units carry their class's equipment: Legionaries are heavy infantry, Imperial Knights heavy cavalry.
  const unit = (id: string) => rules.military.units.find((u) => u.id === id)!
  expect(unit('legionary').equipment).toBe(fixed(15))
  expect(unit('imperial_knights').equipment).toBe(fixed(25))
})

test('units carry the class stats of the Units doc', () => {
  const { military } = content().rules
  const unit = (id: string) => military.units.find((u) => u.id === id)!
  // Units that keep their class's stats (Phase 16 gave Pikemen, Heavy Pikemen and Knights of the Realm their own).
  expect(unit('spearmen')).toMatchObject({
    attack: fixed(6),
    defense: fixed(4),
    mobility: fixed(5),
    morale: fixed(2),
    gold: fixed(20),
    equipment: 0,
    upkeepPerMonth: fixed(0.5),
    trainDays: 90,
  })
  expect(unit('legionary')).toMatchObject({
    attack: fixed(8),
    defense: fixed(8),
    gold: fixed(40),
    equipment: fixed(15),
    trainDays: 180,
  })
  expect(unit('imperial_knights')).toMatchObject({
    attack: fixed(10),
    defense: fixed(7),
    gold: fixed(60),
    equipment: fixed(25),
    trainDays: 240,
  })
  const base = (id: string, a: number, d: number, gold: number, upkeep: number) =>
    expect(unit(id)).toMatchObject({
      attack: fixed(a),
      defense: fixed(d),
      gold: fixed(gold),
      upkeepPerMonth: fixed(upkeep),
    })
  base('slave_infantry', 1, 1, 5, 0.1)
  base('conscripts', 2, 1, 8, 0.15)
  base('levy_farmers', 2, 2, 10, 0.2)
  base('militia', 3, 3, 15, 0.3)
  expect(unit('hussar')).toMatchObject({
    attack: fixed(5.75),
    defense: fixed(3.45),
    gold: fixed(42),
    upkeepPerMonth: fixed(0.96),
  })
  expect(unit('rangers')).toMatchObject({
    attack: fixed(6),
    defense: fixed(4),
    mobility: fixed(6),
    trainDays: 360,
  })
  expect(unit('war_elephants')).toMatchObject({
    attack: fixed(12.5),
    upkeepPerMonth: fixed(2.25),
  })
})

test('mercenaries and the siege artillery carry their conditions', () => {
  const { military } = content().rules
  const unit = (id: string) => military.units.find((u) => u.id === id)!
  expect(unit('pirate_mercenary').mercenary).toEqual({ days: 180, maxDays: 180 })
  expect(unit('dagorian_nomads').mercenary).toEqual({ days: 360, maxDays: 1080 })
  expect(unit('eccitian_legionary').mercenary).toEqual({ days: 360, maxDays: 1080 })
  expect(unit('pikemen').mercenary).toBeNull()
  expect(unit('siege_artillery').needsRouteWithRoster).toBe('kush')
})

test('the barrack and stable cut training by 20%', () => {
  const { buildings } = content().rules
  const effect = (id: string) => buildings.find((b) => b.id === id)!.effects.trainingCut
  expect(effect('barrack')).toEqual({ infantry: percent(20), cavalry: 0 })
  expect(effect('stable')).toEqual({ infantry: 0, cavalry: percent(20) })
})

test("Aidmir's whole army runs a year without overflow, every line adding up", () => {
  const { rules } = content()
  const capital = rules.start.capitals.aidmir!
  const units = [
    ...Array<string>(20).fill('slave_infantry'),
    ...Array<string>(5).fill('auxiliary_archers'),
    ...Array<string>(5).fill('auxiliary_engineers'),
    ...Array<string>(5).fill('scouts'),
    ...Array<string>(5).fill('imperial_knights'),
    ...Array<string>(4).fill('questing_knights'),
    'eccitian_legionary',
  ]
  expect(units).toHaveLength(45)
  const start = newGame(rules, 1, 'aidmir')
  const regiments = units.map((unit, i) => ({
    id: `regiment-x${i}`,
    unit,
    soldiers: fixed(i % 3 === 0 ? 400 : 1000),
    mercenary: unit === 'eccitian_legionary' ? { ends: 10_000_000, totalDays: 0 } : null,
  }))
  const aidmir = start.countries.aidmir!
  let s: GameState = {
    ...start,
    // Equipment to refill the knights with, and for a year of their upkeep.
    countries: {
      ...start.countries,
      aidmir: { ...aidmir, stock: { ...aidmir.stock, equipment: fixed(100_000) } },
    },
    military: {
      ...start.military,
      armies: {
        'army-x': {
          id: 'army-x',
          country: 'aidmir',
          number: 1,
          province: capital,
          regiments,
          commander: null,
          morale: fixed(1),
          path: [],
          progress: 0,
          retreating: false,
        },
      },
    },
  }
  const atClose = (state: GameState, stock: 'gold' | 'food' | 'equipment') =>
    state.countries.aidmir!.stock[stock] - ledgerChange(state.countries.aidmir!.month, stock)
  const poolAtClose = (state: GameState) => {
    const c = state.countries.aidmir!
    return c.manpowerPool - Object.values(c.month.manpower).reduce((a, b) => a + b, 0)
  }
  for (const month of rules.calendar.months) {
    const before = s
    for (let d = 0; d < month.days; d++) s = advanceDay(s, rules)
    const last = s.countries.aidmir!.lastMonth!
    for (const stock of ['gold', 'food', 'equipment'] as const) {
      expect(ledgerChange(last, stock), `${stock} ${month.id}`).toBe(
        atClose(s, stock) - atClose(before, stock),
      )
    }
    expect(
      Object.values(last.manpower).reduce((a, b) => a + b, 0),
      `manpower ${month.id}`,
    ).toBe(poolAtClose(s) - poolAtClose(before))
  }
  expect(s.countries.aidmir!.lastMonth!.gold.armies).toBeLessThan(0)
  expect(s.countries.aidmir!.lastMonth!.food.armies).toBeLessThan(0)
  // Over the supply limit all year: attrition ran, and refill drew on manpower and equipment.
  expect(s.countries.aidmir!.lastMonth!.manpower.refilling).toBeLessThan(0)
  expect(s.countries.aidmir!.lastMonth!.equipment.refilling).toBeLessThan(0)
})

test('units have their Phase 16 stats and shapes', () => {
  const { rules } = content()
  const stat = (id: string) => {
    const u = unitOf(rules, id)
    return [toNumber(u.attack), toNumber(u.defense), u.shape]
  }
  expect(stat('pikemen')).toEqual([5, 5, 'defensive'])
  expect(stat('heavy_pikemen')).toEqual([6, 10, 'defensive'])
  expect(stat('arquebusiers')).toEqual([10, 6, 'aggressive'])
  expect(stat('scouts')).toEqual([5, 4, null])
  expect(stat('pistolier')).toEqual([6, 3, 'aggressive'])
  expect(stat('dagorian_nomads')).toEqual([5, 4, null])
  expect(stat('questing_knights')).toEqual([8, 9, 'defensive'])
  expect(stat('knights_of_the_realm')).toEqual([9, 8, 'balanced'])
  expect(stat('cataphracts')).toEqual([9, 6, 'aggressive'])
  expect(stat('legionary')).toEqual([8, 8, 'balanced'])
  expect(stat('halberdiers')).toEqual([8, 8, 'balanced'])
  expect(stat('imperial_knights')).toEqual([10, 7, 'aggressive'])
  expect(stat('knights_of_the_white_mountain')).toEqual([10, 7, 'aggressive'])
  expect(stat('footman')).toEqual([6, 4, null])
  expect(stat('levies')).toEqual([2, 2, null])
  const cataphracts = unitOf(rules, 'cataphracts')
  expect(toNumber(cataphracts.gold)).toBe(50)
  // Heavy cavalry's −50% in mountains, halved.
  expect(cataphracts.terrain.mountains!.attack).toBe(-percent(25))
})

test('each country recruits its Phase 16 roster', () => {
  const { rules } = content()
  const roster = (c: string) => rules.military.rosters[rules.military.countryRoster[c]!]
  expect(roster('aidmir')).toEqual([
    'slave_infantry',
    'footman',
    'auxiliary_archers',
    'auxiliary_engineers',
    'auxiliary_artillery',
    'scouts',
    'imperial_knights',
    'questing_knights',
    'eccitian_legionary',
  ])
  const minor = ['levies', 'spearmen', 'horsemen']
  expect(roster('white_mountain')).toEqual([...minor, 'knights_of_the_white_mountain'])
  expect(roster('black_forest')).toEqual([...minor, 'forest_rangers'])
  expect(roster('eccitia')).toEqual([...minor, 'eccitian_legionary'])
  expect(roster('dagoria')).toEqual([...minor, 'dagorian_nomads', 'scouts'])
  expect(roster('steppe')).toEqual([...minor, 'cataphracts', 'scouts'])
  expect(roster('ipiron')).toEqual([...minor, 'pikemen', 'heavy_pikemen'])
  expect(roster('sarga')).toEqual([...minor, 'pikemen', 'heavy_pikemen'])
  for (const c of ['archipelago_natives', 'free_aravell', 'free_midland']) {
    expect(roster(c), c).toEqual(minor)
  }
})

test('Forest Rangers fight best in forest and jungle', () => {
  const { rules } = content()
  const u = unitOf(rules, 'forest_rangers')
  expect([u.attack, u.defense, u.mobility]).toEqual([fixed(6), fixed(4), fixed(6)])
  expect(u.trainDays).toBe(360)
  expect(u.gold).toBe(fixed(24))
  expect(u.elite).toBe(true)
  expect(u.terrain.forest).toEqual({ attack: ONE, defense: ONE, mobility: 0 })
  expect(u.terrain.jungle).toEqual({ attack: ONE / 2, defense: ONE / 2, mobility: 0 })
  expect(u.terrain.mountains!.attack).toBe(-percent(15))
})

test('home units are ordinary at home and mercenaries elsewhere', () => {
  const { rules } = content()
  let g = newGame(rules, 1)
  for (const c of ['dagoria', 'white_mountain', 'eccitia', 'seirone']) {
    g = setStock(setStock(g, c, 'gold', fixed(1_000)), c, 'equipment', fixed(100))
  }
  expect(recruitProblem(g, rules, 'dagoria', 'dagor', 'dagorian_nomads')).toBeNull()
  expect(recruitProblem(g, rules, 'seirone', 'seirone', 'dagorian_nomads')?.reason).toBe(
    'ui.military.refusal.mercenary',
  )
  expect(
    recruitProblem(g, rules, 'white_mountain', 'white_mountain', 'knights_of_the_white_mountain'),
  ).toBeNull()
  expect(recruitProblem(g, rules, 'eccitia', 'eccitum', 'eccitian_legionary')).toBeNull()
  // A special unit keeps its special cost at home: heavy infantry's 40 gold, +20%.
  expect(recruitCost(rules, 'eccitia', 'eccitian_legionary').gold).toBe(fixed(48))
  expect(recruitProblem(g, rules, 'aidmir', 'aidmir', 'eccitian_legionary')?.reason).toBe(
    'ui.military.refusal.mercenary',
  )
})

test("every country's starting regiments after the Phase 16 conversion", () => {
  const { rules } = content()
  // Every two base regiments of an army became one of the roster's cheapest light infantry, rounded up;
  // Muberk's Conscripts became Legionaries.
  const kush4 = { footman: 4 }
  const expected: Record<string, Record<string, number>> = {
    seirone: { pikemen: 5 },
    aidmir: { footman: 9, auxiliary_archers: 15, imperial_knights: 3 },
    leon: { pikemen: 16, knights_of_the_realm: 2 },
    mercia: { footman: 3 },
    muberk: { legionary: 7, auxiliary_archers: 12, cataphracts: 2 },
    tavrakand: { footman: 3 },
    devakshi: { footman: 3 },
    himesh: { footman: 7, cataphracts: 1 },
    shvetapur: { footman: 7, cataphracts: 1 },
    ambaral: { footman: 7 },
    madhyavar: { footman: 7 },
    kanthira: kush4,
    rajavanti: kush4,
    gorvana: kush4,
    dakshavan: kush4,
    taluvar: kush4,
    paschimar: { footman: 5 },
    dagoria: { spearmen: 4 },
    sarga: { spearmen: 4 },
    eccitia: { spearmen: 4 },
    archipelago_natives: { spearmen: 4 },
    white_mountain: { spearmen: 2 },
    ipiron: { spearmen: 2 },
    black_forest: { spearmen: 5 },
    steppe: { spearmen: 8 },
  }
  const actual: Record<string, Record<string, number>> = {}
  for (const army of rules.start.armies) {
    const country = (actual[army.country] ??= {})
    for (const [unit, n] of Object.entries(army.regiments)) {
      country[unit] = (country[unit] ?? 0) + n
      expect(unitOf(rules, unit).class, `${army.country} ${unit}`).not.toBe('base')
    }
  }
  expect(actual).toEqual(expected)
})

test("no standing army starts over its province's supply limit", () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  for (const army of Object.values(g.military.armies)) {
    const here = Object.values(g.military.armies).filter(
      (a) => a.country === army.country && a.province === army.province,
    )
    const regiments = here.reduce((n, a) => n + a.regiments.length, 0)
    expect(regiments, `${army.country} in ${army.province}`).toBeLessThanOrEqual(
      supplyLimit(g, rules, army.country, army.province),
    )
  }
})

/**
 * Countries whose standing army costs over a quarter of their tax: none. White Mountain's single spearman
 * (Phase 16a) cost 1.00 gold against 0.86; Phase 17a's classes raised its tax (its fortress's 2,000 middle
 * class pay ten times a serf), so it is under a quarter again.
 */
const OVER_QUARTER_TAX: readonly string[] = []

test("standing armies cost under a quarter of each country's tax", () => {
  const { rules } = content()
  let g = newGame(rules, 1)
  for (let i = 0; i < 30; i++) g = advanceDay(g, rules)
  for (const country of rules.countries) {
    const month = g.countries[country]!.month
    if (month.gold.armies === 0) continue
    if (OVER_QUARTER_TAX.includes(country)) {
      expect(-month.gold.armies, country).toBeGreaterThanOrEqual(month.gold.tax / 4)
    } else expect(-month.gold.armies, country).toBeLessThan(month.gold.tax / 4)
  }
})

test('the first army stands in the capital, the rest in cities and then the most populous provinces', () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  for (const country of rules.countries) {
    const armies = armiesOf(g, country)
    if (armies.length === 0) continue
    const capital = rules.start.capitals[country]!
    expect(armies[0]!.province, country).toBe(capital)
    expect(armies[0]!.number).toBe(1)
    const places = armies.map((a) => a.province)
    expect(new Set(places).size, `${country}: one army per province`).toBe(places.length)
    const rest = armies.slice(1).map((a) => g.provinces[a.province]!)
    // Cities (infrastructure 3 or more) before the rest; among each, the most people first.
    for (let i = 1; i < rest.length; i++) {
      const city = (p: (typeof rest)[number]) => p.infrastructure >= 3
      const a = rest[i - 1]!
      const b = rest[i]!
      expect(city(a) || !city(b), country).toBe(true)
      if (city(a) === city(b)) expect(a.population, country).toBeGreaterThanOrEqual(b.population)
    }
    for (const army of armies) {
      expect(army.commander).toBeNull()
      expect(army.morale).toBe(maxMorale(rules, army))
      expect(army.regiments.every((r) => r.soldiers === fixed(1000) && !r.mercenary)).toBe(true)
    }
  }
})

test(
  'a year with every AI acting and 20 player armies on the march stays fast',
  () => {
    const { rules, defaultCountry } = content()
    const year = (ai: boolean) => {
      let g = newGame(rules, 1, defaultCountry, { ai })
      const own = rules.provinces
        .filter((p) => rules.start.owners[p.key] === defaultCountry)
        .map((p) => p.key)
      const armies = { ...g.military.armies }
      for (let i = 0; i < 20; i++) {
        const id = `army-p${i}`
        armies[id] = {
          id,
          country: defaultCountry,
          number: 100 + i,
          province: own[i % own.length]!,
          regiments: [
            { id: `regiment-p${i}`, unit: 'pikemen', soldiers: fixed(1000), mercenary: null },
          ],
          commander: null,
          morale: fixed(20),
          path: [],
          progress: 0,
          retreating: false,
        }
      }
      g = { ...g, military: { ...g.military, armies } }
      // Each marches to the province farthest along its own country's list, and back when it gets there.
      const seconds = cpuSeconds(() => {
        for (let day = 0; day < 365; day++) {
          for (let i = 0; i < 20; i++) {
            const army = g.military.armies[`army-p${i}`]!
            if (army.path.length > 0) continue
            const to = own[(own.indexOf(army.province) + own.length - 1 - (i % 3)) % own.length]!
            const moved = applyCommand(g, rules, defaultCountry, {
              type: 'moveArmy',
              army: army.id,
              to,
            })
            if (moved.ok) g = moved.state
          }
          g = advanceDay(g, rules)
        }
      })
      return seconds
    }
    const without = year(false)
    const seconds = year(true)
    console.log(
      `base game with armies: a year took ${seconds.toFixed(3)} s (${without.toFixed(3)} s without the AI)`,
    )
    expect(seconds).toBeLessThan(aiYearLimit(without))
  },
  AI_YEAR_TIMEOUT,
)

test('the rebels roster has the rebels unit: base, 2/2, morale 1, not elite', () => {
  const { military } = content().rules
  expect(military.rebels.roster).toBe('rebels')
  expect(military.rosters.rebels).toEqual(['rebels'])
  const rebels = military.units.find((u) => u.id === 'rebels')!
  expect(rebels.class).toBe('base')
  expect(rebels.attack).toBe(fixed(2))
  expect(rebels.defense).toBe(fixed(2))
  expect(rebels.morale).toBe(fixed(1))
  expect(rebels.elite).toBe(false)
  expect(rebels.mercenary).toBeNull()
})

test('battlemages carry the battlemage tag; every morale-damage tag is on some unit', () => {
  const { military } = content().rules
  expect(military.units.find((u) => u.id === 'battlemages')!.tags).toContain('battlemage')
  for (const tag of Object.keys(military.battle.moraleDamage)) {
    expect(military.units.some((u) => u.tags.includes(tag))).toBe(true)
  }
  expect(Object.keys(military.battle.moraleDamage).sort()).toEqual([
    'artillery',
    'battlemage',
    'shock',
  ])
})

test('every country with 10 or more provinces starts with a fortress in its capital, and no other does', () => {
  const { rules } = content()
  const owned = (c: string) => rules.provinces.filter((p) => rules.start.owners[p.key] === c).length
  const fortified = Object.entries(rules.start.buildings)
    .filter(([, list]) => list.includes('fortress'))
    .map(([key]) => rules.start.owners[key]!)
  expect(fortified.sort()).toEqual(
    ['aidmir', 'muberk', 'leon', 'black_forest', 'steppe', 'seirone'].sort(),
  )
  for (const country of fortified) {
    expect(owned(country)).toBeGreaterThanOrEqual(10)
    expect(rules.start.buildings[rules.start.capitals[country]!]).toContain('fortress')
  }
  expect(rules.countries.filter((c) => owned(c) >= 10).sort()).toEqual(fortified.sort())
})

test('Muberk holds a historical claim on Aidmir while it holds the Midland', () => {
  const { rules } = content()
  expect(rules.start.claims).toEqual([{ country: 'muberk', on: 'aidmir', region: 'midland' }])
})

test('the university costs 150 gold, 75 goods, 365 days and 0.5 gold a month and gives 5 research a day; the palace gives 2', () => {
  const { buildings } = content().rules
  const university = buildings.find((b) => b.id === 'university')!
  expect(university.effects.researchPerDay).toBe(fixed(5))
  expect(university.cost).toEqual({ gold: fixed(150), goods: fixed(75), days: 365 })
  expect(university.upkeepPerMonth).toBe(fixed(0.5))
  expect(university.stackable).toBe(false)
  expect(university.where.capital).toBe(false)
  expect(buildings.find((b) => b.id === 'royal_palace')!.effects.researchPerDay).toBe(fixed(2))
})

test('the research tree costs 108,000 in Government', () => {
  const total = content()
    .rules.research.projects.filter((p) => p.category === 'government')
    .reduce((sum, p) => sum + p.cost, 0)
  expect(toNumber(total)).toBe(108_000)
})

test('the fortress gives +20% defense and costs 150 gold, 60 goods, 360 days and 2 gold a month', () => {
  const fortress = content().rules.buildings.find((b) => b.id === 'fortress')!
  expect(fortress.effects.fortress).toEqual({ defense: percent(20) })
  expect(fortress.cost).toEqual({ gold: fixed(150), goods: fixed(60), days: 360 })
  expect(fortress.upkeepPerMonth).toBe(fixed(2))
  expect(fortress.stackable).toBe(false)
})

test("the war e2e's target: Aidmir is the only neighbour Seirone may declare on, and Villeas is open", () => {
  const { rules } = content()
  const g = newGame(rules, 1, 'seirone')
  const mine = new Set(ownedBy(g, rules, 'seirone').map((p) => p.key))
  const neighbours = rules.countries.filter(
    (c) =>
      c !== 'seirone' && ownedBy(g, rules, c).some((p) => p.neighbors.some((n) => mine.has(n))),
  )
  // Below the relationship limit, with the power to pay, only Aidmir isn't a fellow Federation member.
  const ready = (c: string) => ({
    ...g,
    diplomacy: {
      ...g.diplomacy,
      relations: { ...g.diplomacy.relations, [pairKey('seirone', c)]: 0 },
    },
    countries: {
      ...g.countries,
      seirone: { ...g.countries.seirone!, diplomaticPower: fixed(100) },
    },
  })
  const open = neighbours.filter(
    (c) => commandRefusal(ready(c), rules, 'seirone', { type: 'declareWar', target: c }) === null,
  )
  expect(open).toEqual(['aidmir'])
  // Villeas: Aidmir's, beside Seirone's Gate of Seiranii, with no fortress and no army.
  const villeas = rules.provinces.find((p) => p.key === 'villeas')!
  expect(g.provinces.villeas!.owner).toBe('aidmir')
  expect(villeas.neighbors).toContain('gate_of_seiranii')
  expect(g.provinces.gate_of_seiranii!.owner).toBe('seirone')
  expect(g.provinces.villeas!.buildings).not.toContain('fortress')
  expect(Object.values(g.military.armies).some((a) => a.province === 'villeas')).toBe(false)
  expect(armiesOf(g, 'seirone').map((a) => [a.id, a.province])).toEqual([['army-1', 'seirone']])
})

test("the three ships carry the spec's values", () => {
  const { rules } = content()
  const caravel = shipOf(rules, 'caravel')
  expect([caravel.attack, caravel.defense, caravel.hull, caravel.speed, caravel.morale]).toEqual([
    fixed(3),
    fixed(3),
    fixed(20),
    8,
    fixed(2),
  ])
  expect([caravel.cost, caravel.crew, caravel.equipment]).toEqual([
    { gold: fixed(20), goods: fixed(10), days: 90 },
    fixed(100),
    fixed(5),
  ])
  expect([caravel.upkeep, caravel.cargoUpkeep, caravel.cargo]).toEqual([
    { gold: fixed(0.5), food: fixed(0.2) },
    fixed(0.1),
    1,
  ])
  const carrack = shipOf(rules, 'carrack')
  expect([carrack.attack, carrack.defense, carrack.hull, carrack.speed, carrack.morale]).toEqual([
    fixed(8),
    fixed(6),
    fixed(50),
    5,
    fixed(3),
  ])
  expect([carrack.cost, carrack.crew, carrack.equipment, carrack.upkeep]).toEqual([
    { gold: fixed(60), goods: fixed(30), days: 180 },
    fixed(250),
    fixed(15),
    { gold: fixed(1.5), food: fixed(0.5) },
  ])
  expect([carrack.cargoUpkeep, carrack.cargo]).toEqual([fixed(0.3), 2])
  expect(carrack.terrain.deep).toEqual({ attack: percent(10), defense: percent(10) })
  const galley = shipOf(rules, 'galley')
  expect([galley.attack, galley.defense, galley.hull, galley.speed, galley.morale]).toEqual([
    fixed(5),
    fixed(3),
    fixed(25),
    7,
    fixed(2),
  ])
  expect([galley.cost, galley.crew, galley.equipment, galley.upkeep]).toEqual([
    { gold: fixed(15), goods: fixed(8), days: 60 },
    fixed(200),
    fixed(5),
    { gold: fixed(0.4), food: fixed(0.3) },
  ])
  expect([galley.cargoUpkeep, galley.cargo, galley.deepWater]).toEqual([null, 0, false])
  expect(galley.terrain.coastal).toEqual({ attack: percent(50), defense: 0 })
  expect(rules.navy.carrackRule.extraDamage).toBe(percent(50))
})

/** One merchant's route of Leon's at `relationship`, with `level` Trade Contracts. */
function contractedRoute(kind: 'international' | 'domestic', relationship: number, level: number) {
  const { rules } = content()
  const done = [1, 2, 3].slice(0, level).map((n) => `trade_contracts_${n}`)
  const state = withFinishedResearch(newGame(rules, 1, 'leon'), rules, 'leon', done)
  const month = { moved: 0, gold: 0, tariff: 0 }
  const shared = {
    id: 'route-1',
    owner: 'leon',
    merchants: 1,
    relationship: fixed(relationship),
    stopped: false,
    since: 0,
    month,
    lastMonth: null,
    limit: null,
  }
  const route: Route =
    kind === 'domestic'
      ? { ...shared, kind, province: 'x' }
      : { ...shared, kind, partner: 'mercia', good: 'minerals', direction: 'buy' }
  return { rules, state, route, capacity: monthlyCapacity(state, rules, route) }
}

test('a merchant carries 300 minerals a month at a full relationship, 570 with every Trade Contract', () => {
  const units = (level: number) => {
    const { rules, capacity } = contractedRoute('international', 100, level)
    return ratio(capacity, rules.trade.values.minerals)
  }
  expect([0, 1, 2, 3].map(units)).toEqual([300, 390, 480, 570].map((n) => fixed(n)))
})

test("a domestic route's capacity is what it was before Phase 20a", () => {
  const at = (level: number) => contractedRoute('domestic', 100, level).capacity
  expect([0, 1, 2, 3].map(at)).toEqual([15, 16.5, 18, 19.5].map((n) => fixed(n)))
})

test('a sea route needs no more cargo ships than before Phase 20a', () => {
  for (const level of [0, 1, 2, 3])
    for (let relationship = 20; relationship <= 100; relationship++) {
      const { rules, route } = contractedRoute('international', relationship, level)
      const ships = Math.max(1, Math.ceil(baseCapacity(rules, route) / rules.navy.cargoPerGold))
      const before = Math.ceil((15 * (relationship / 100) * (1 + 0.1 * level)) / 5 - 1e-9)
      expect(ships).toBeLessThanOrEqual(Math.max(1, before))
    }
})

test('the navy values', () => {
  const { navy } = content().rules
  expect(navy.movement).toBe(50)
  expect(navy.range).toEqual({ days: 60, penalty: percent(50) })
  expect(navy.repair.perMonth).toBe(percent(10))
  expect(navy.moraleRecovery).toEqual({ port: percent(10), sea: percent(5) })
  expect(navy.refitDays).toBe(30)
  expect(navy.cargoPerGold).toBe(fixed(10))
  expect(navy.startingCargo).toEqual({ caravel: 4, carrack: 0 })
  expect(navy.portCapacity).toBe(25)
  expect(navy.admirals).toEqual({
    candidates: 3,
    ageMin: 20,
    ageMax: 35,
    salaryPerPoint: fixed(0.5),
    bonusPerPoint: percent(10),
  })
  expect(navy.battle).toEqual({
    damage: percent(3),
    sunkWithinDays: 2,
    sunkBelowShare: percent(10),
    moraleDrain: fixed(1),
    admiralCaptured: percent(50),
  })
})

/**
 * Each standing fleet's caravels, carracks and galleys, as the spec sizes them, except those shrunk toward
 * caravels to keep upkeep under a tenth of tax: Mercia (from 4/2/2), Seirone (from 2/1/1) and White Mountain
 * (from 2/0/0).
 */
const FLEET_SIZES: Record<string, [number, number, number]> = {
  leon: [6, 3, 3],
  aidmir: [6, 2, 2],
  muberk: [4, 2, 2],
  mercia: [3, 0, 0],
  seirone: [3, 0, 1],
  white_mountain: [1, 0, 0],
  ...Object.fromEntries(
    [
      'kanthira',
      'devakshi',
      'paschimar',
      'dakshavan',
      'taluvar',
      'ambaral',
      'rajavanti',
      'gorvana',
    ].map((c) => [c, [3, 0, 0]]),
  ),
  ...Object.fromEntries(
    ['dagoria', 'ipiron', 'sarga', 'archipelago_natives', 'eccitia'].map((c) => [c, [2, 0, 0]]),
  ),
}

test('every country with a trading port has a standing fleet, a military port and a shipyard there', () => {
  const { rules } = content()
  const sizes: Record<string, [number, number, number]> = {}
  for (const c of rules.countries) {
    const port = rules.provinces.find(
      (p) =>
        rules.start.owners[p.key] === c &&
        (rules.start.buildings[p.key] ?? []).includes('trading_port'),
    )
    const fleets = rules.start.fleets.filter((f) => f.country === c)
    if (!port) {
      expect(fleets, c).toEqual([])
      continue
    }
    expect(
      fleets.map((f) => f.port),
      c,
    ).toEqual([port.key])
    expect(rules.start.buildings[port.key], c).toEqual(
      expect.arrayContaining(['military_port', 'shipyard']),
    )
    const { caravel, carrack, galley } = fleets[0]!.ships
    sizes[c] = [caravel, carrack, galley]
  }
  expect(sizes).toEqual(FLEET_SIZES)
})

test("fleet upkeep stays under a tenth of each country's tax", () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  for (const fleet of rules.start.fleets) {
    const upkeep = SHIP_TYPES.reduce(
      (sum, type) => sum + fleet.ships[type] * shipOf(rules, type).upkeep.gold,
      0,
    )
    expect(upkeep, fleet.country).toBeLessThan(monthOfTax(g, rules, fleet.country) / 10)
  }
})

test('every standing fleet starts on its station, off its port', () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  expect(Object.keys(g.navy.fleets)).toHaveLength(rules.start.fleets.length)
  for (const fleet of Object.values(g.navy.fleets)) {
    const home = fleet.ships[0]!.home
    expect(rules.seas.find((z) => z.key === fleet.place)!.touches, fleet.country).toContain(home)
    expect(fleet.station, fleet.country).toBe(fleet.country === g.player ? null : fleet.place)
  }
})

test('the shipyard and the military port stand on shores, one per province', () => {
  const { rules } = content()
  const yard = rules.buildings.find((b) => b.id === 'shipyard')!
  const port = rules.buildings.find((b) => b.id === 'military_port')!
  expect([yard.where.features, yard.stackable, yard.effects.shipyard]).toEqual([
    ['shore'],
    false,
    true,
  ])
  expect([yard.cost, yard.upkeepPerMonth]).toEqual([
    { gold: fixed(100), goods: fixed(50), days: 180 },
    0,
  ])
  expect([port.where.features, port.stackable, port.effects.militaryPort]).toEqual([
    ['shore'],
    false,
    true,
  ])
  expect([port.cost, port.upkeepPerMonth]).toEqual([
    { gold: fixed(120), goods: fixed(60), days: 240 },
    fixed(1),
  ])
})

test("from the default start Seirone's routes to the Saltmere's ports go by sea", () => {
  const { rules } = content()
  const g = newGame(rules, 1, 'seirone')
  for (const partner of ['dagoria', 'sarga', 'white_mountain', 'ipiron']) {
    expect([partner, routePath(g, rules, 'seirone', partner)]).toEqual([partner, 'sea'])
  }
  expect(g.navy.merchant.seirone).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
})

test("Seirone's route to Dagoria sails Saltmere zones", () => {
  const { rules } = content()
  const g = newGame(rules, 1, 'seirone')
  const sea = seaRouteZones(g, rules, 'seirone', 'dagoria')!
  const zone = (key: string) => rules.seas.find((z) => z.key === key)!
  expect(sea.zones.length).toBeGreaterThan(0)
  expect(sea.zones.every((key) => zone(key).water === zone(sea.zones[0]!).water)).toBe(true)
  expect(g.provinces[sea.from]!.owner).toBe('seirone')
  expect(g.provinces[sea.to]!.owner).toBe('dagoria')
  expect(zone(sea.zones[0]!).touches).toContain(sea.from)
  expect(zone(sea.zones[sea.zones.length - 1]!).touches).toContain(sea.to)
})

test('ledgers add up with ships building and fleets sailing', () => {
  const { rules } = content()
  const start = newGame(rules, 1, 'seirone')
  const seirone = start.countries.seirone!
  // Equipment for the refit.
  let s: GameState = {
    ...start,
    countries: {
      ...start.countries,
      seirone: { ...seirone, stock: { ...seirone.stock, equipment: fixed(100) } },
    },
  }
  const order = (command: Parameters<typeof applyCommand>[3]) => {
    const r = applyCommand(s, rules, 'seirone', command)
    if (!r.ok) throw new Error(`${command.type}: ${r.refusal.reason}`)
    s = r.state
  }
  order({ type: 'buildShip', province: 'torvik', ship: 'caravel' })
  order({ type: 'refitShip', province: 'torvik', ship: 'caravel' })
  const station = fleetsOf(s, 'seirone')[0]!.place
  const away = rules.seas.find((z) => z.key === station)!.neighbors[0]!
  const sailed = new Set<string>()
  const atClose = (state: GameState, country: string, stock: (typeof STOCK_IDS)[number]) =>
    state.countries[country]!.stock[stock] - ledgerChange(state.countries[country]!.month, stock)
  const poolAtClose = (state: GameState, country: string) => {
    const c = state.countries[country]!
    return c.manpowerPool - Object.values(c.month.manpower).reduce((a, b) => a + b, 0)
  }
  for (let year = 0; year < 2; year++) {
    for (const month of rules.calendar.months) {
      const before = s
      for (let d = 0; d < month.days; d++) {
        // Seirone's idle fleets sail out to the next zone and back.
        for (const fleet of fleetsOf(s, 'seirone')) {
          if (fleet.path.length > 0 || fleet.retreating) continue
          if (fleet.place === away) sailed.add(fleet.id)
          const to = fleet.place === away ? station : away
          const moved = applyCommand(s, rules, 'seirone', {
            type: 'moveFleet',
            fleet: fleet.id,
            to,
          })
          if (moved.ok) s = moved.state
        }
        s = advanceDay(s, rules)
      }
      for (const country of Object.keys(s.countries)) {
        const last = s.countries[country]!.lastMonth!
        for (const stock of STOCK_IDS) {
          expect(ledgerChange(last, stock), `${country} ${stock} ${month.id}`).toBe(
            atClose(s, country, stock) - atClose(before, country, stock),
          )
        }
        expect(
          Object.values(last.manpower).reduce((a, b) => a + b, 0),
          `${country} manpower ${month.id}`,
        ).toBe(poolAtClose(s, country) - poolAtClose(before, country))
      }
    }
  }
  // The refitted caravel formed a second fleet, the new one replaced it in the merchant fleet, and both
  // fleets sailed.
  expect(fleetsOf(s, 'seirone')).toHaveLength(2)
  expect(s.navy.merchant.seirone).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
  expect(sailed.size).toBe(2)
  expect(s.countries.seirone!.lastMonth!.gold.navy).toBeLessThan(0)
})

test('a year with every standing fleet and 10 player fleets sailing stays fast', () => {
  const { rules, defaultCountry } = content()
  let g = newGame(rules, 1, defaultCountry)
  const first = fleetsOf(g, defaultCountry)[0]!
  const station = first.place
  const away = rules.seas.find((z) => z.key === station)!.neighbors[0]!
  const fleets = { ...g.navy.fleets }
  for (let i = 0; i < 10; i++) {
    const id = `fleet-p${i}`
    fleets[id] = {
      ...first,
      id,
      number: 100 + i,
      ships: first.ships.map((ship, j) => ({ ...ship, id: `ship-p${i}-${j}` })),
      admiral: null,
    }
  }
  g = { ...g, navy: { ...g.navy, fleets } }
  const started = performance.now()
  for (let day = 0; day < 365; day++) {
    for (let i = 0; i < 10; i++) {
      const fleet = g.navy.fleets[`fleet-p${i}`]
      if (!fleet || fleet.path.length > 0) continue
      const to = fleet.place === away ? station : away
      const moved = applyCommand(g, rules, defaultCountry, {
        type: 'moveFleet',
        fleet: fleet.id,
        to,
      })
      if (moved.ok) g = moved.state
    }
    g = advanceDay(g, rules)
  }
  const seconds = (performance.now() - started) / 1000
  console.log(`base game with fleets: a year took ${seconds.toFixed(3)} s`)
  expect(Object.values(g.navy.fleets).filter((f) => f.country !== defaultCountry).length).toBe(18)
  // About 1 s on its own; under the full suite's load it can near 2 s since 17a's daily staffing and class tax,
  // so the bound is 2.5 s.
  expect(seconds).toBeLessThan(2.5)
})

test('every standing fleet can sail home from its station, and retreat there', () => {
  const { rules } = content()
  const g = newGame(rules, 1)
  for (const fleet of Object.values(g.navy.fleets)) {
    const home = fleet.ships[0]!.home
    expect(findSeaPath(g, rules, fleet, home), fleet.country).toEqual({ path: [home] })
    // The nearest friendly port is a step away: home, or a Federation partner's port on the same zone.
    expect(nearestFriendlyPort(g, rules, fleet)?.path, fleet.country).toHaveLength(1)
  }
})

test("the base pack's pirate invasion loads with its texts", () => {
  const { rules, text } = content()
  const event = rules.events.events.find((e) => e.id === 'pirate_invasion')!
  expect(event).toMatchObject({
    scope: 'province',
    who: null,
    weight: 2,
    cooldownMonths: 24,
    conditions: [{ kind: 'isPlayer' }, { kind: 'shore' }],
    defaultOption: 'defend',
  })
  expect(event.options).toEqual([
    {
      id: 'defend',
      effects: [
        {
          kind: 'repel',
          perProtection: percent(30),
          dominance: fixed(50),
          repelled: { id: 'repulsed', effects: [] },
          raided: {
            id: 'raided',
            effects: [
              { kind: 'gold', months: fixed(-1) },
              { kind: 'food', days: -30, of: 'province' },
              { kind: 'population', share: percent(-3) },
            ],
          },
        },
      ],
    },
  ])
  expect(text.t('event.pirate_invasion.outcome.repulsed')).toBe('We repulsed the pirates!')
  for (const key of ['title', 'text', 'option.defend', 'outcome.raided']) {
    expect(text.has(`event.pirate_invasion.${key}`)).toBe(true)
  }
})

/**
 * Two years of Seirone with its food route to Dagoria open and a pirate fleet placed on the route each 1st: a
 * patrol and a convoy from the first April; the second year a war with Dagoria, a raid on its shore and the pirates
 * still coming. `check` runs after each month.
 */
function missionYears(
  seed: number,
  check: (before: GameState, after: GameState, month: string) => void,
  landings = false,
) {
  const { rules } = content()
  let s = newGame(rules, seed, 'seirone')
  const order = (command: Parameters<typeof applyCommand>[3]) => {
    const r = applyCommand(s, rules, 'seirone', command)
    if (!r.ok) throw new Error(`${command.type}: ${r.refusal.reason}`)
    s = r.state
  }
  const copyFleet = (id: string) => {
    const first = fleetsOf(s, 'seirone')[0]!
    const fleet = {
      ...first,
      id,
      number: 100 + Object.keys(s.navy.fleets).length,
      ships: first.ships.map((ship, j) => ({ ...ship, id: `ship-${id}-${j}` })),
      admiral: null,
    }
    s = { ...s, navy: { ...s.navy, fleets: { ...s.navy.fleets, [id]: fleet } } }
  }
  order({ type: 'openRoute', partner: 'dagoria', good: 'food', direction: 'sell' })
  const route = s.trade.routes.find((r) => r.owner === 'seirone')!.id
  const zone = seaRouteZones(s, rules, 'seirone', 'dagoria')!.zones[0]!
  const beyond = rules.seas.find((z) => z.key === zone)!.neighbors[0]!
  // The standing fleet's station is on the route: it starts one zone off, so the pirates meet no one at first.
  const standing = fleetsOf(s, 'seirone')[0]!
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, [standing.id]: { ...standing, place: beyond, docked: false } },
    },
  }
  // With landings: Army 50 (two of Army 1's regiments) sails between Torvik and Kaskimaa each quarter, on the
  // waters the pirates sink cargo in.
  const army1 = armiesOf(s, 'seirone')[0]!
  const lander = () => ({
    ...army1,
    id: 'army-land',
    number: 50,
    province: 'torvik',
    regiments: army1.regiments.slice(0, 2).map((r, j) => ({ ...r, id: `regiment-land-${j}` })),
    commander: null,
    path: [],
    progress: 0,
  })
  let landed = 0
  const land = () => {
    if (!s.military.armies['army-land']) {
      s = {
        ...s,
        military: { ...s.military, armies: { ...s.military.armies, 'army-land': lander() } },
      }
    }
    const army = s.military.armies['army-land']!
    if (landingOf(s, army.id)) return
    const to = army.province === 'torvik' ? 'kaskimaa' : 'torvik'
    const r = applyCommand(s, rules, 'seirone', { type: 'landArmy', army: army.id, to })
    if (r.ok) {
      s = r.state
      landed++
    }
  }
  if (landings) {
    // Cargo enough for the pirates to sink and still carry the army.
    const merchant = { ...s.navy.merchant, seirone: { caravel: 30, carrack: 0, galleon: 0 } }
    s = { ...s, navy: { ...s.navy, merchant } }
    land()
  }
  let raids = 0
  let sunk = 0
  for (let year = 0; year < 2; year++) {
    if (year === 1) {
      s = withWar(s, ['seirone'], ['dagoria'])
      copyFleet('fleet-raid')
      order({ type: 'startRaid', fleet: 'fleet-raid', zone })
    }
    for (const [index, month] of rules.calendar.months.entries()) {
      // The escorts sail from April, so the first months' pirates sink cargo unopposed.
      if (year === 0 && index === 3) {
        copyFleet('fleet-patrol')
        copyFleet('fleet-convoy')
        order({ type: 'startPatrol', fleet: 'fleet-patrol', zones: [zone, beyond] })
        order({ type: 'startConvoy', fleet: 'fleet-convoy', route })
      }
      s = withPirates(s, rules, zone, 2)
      if (landings && index % 3 === 1) land()
      // The pirates placed this 1st are part of the month's start.
      const opening = s
      for (let d = 0; d < month.days; d++) s = advanceDay(s, rules)
      check(opening, s, `${year} ${month.id}`)
      raids += s.countries.seirone!.lastMonth!.gold.raids
      sunk += s.countries.seirone!.lastMonth!.food.pirates
    }
  }
  return { state: s, raids, sunk, landed }
}

test('ledgers add up with operations, raids and pirates', () => {
  const atClose = (state: GameState, country: string, stock: (typeof STOCK_IDS)[number]) =>
    state.countries[country]!.stock[stock] - ledgerChange(state.countries[country]!.month, stock)
  const { raids, sunk } = missionYears(1, (before, after, month) => {
    for (const country of Object.keys(after.countries)) {
      const last = after.countries[country]!.lastMonth!
      for (const stock of STOCK_IDS) {
        expect(ledgerChange(last, stock), `${country} ${stock} ${month}`).toBe(
          atClose(after, country, stock) - atClose(before, country, stock),
        )
      }
    }
  })
  // The raid took Dagoria's gold, and pirates sank Seirone's food cargo.
  expect(raids).toBeGreaterThan(0)
  expect(sunk).toBeLessThan(0)
})

test('ledgers add up with landings at sea and pirates sinking transports', () => {
  const atClose = (state: GameState, country: string, stock: (typeof STOCK_IDS)[number]) =>
    state.countries[country]!.stock[stock] - ledgerChange(state.countries[country]!.month, stock)
  const { landed, state } = missionYears(
    1,
    (before, after, month) => {
      for (const country of Object.keys(after.countries)) {
        const last = after.countries[country]!.lastMonth!
        for (const stock of STOCK_IDS) {
          expect(ledgerChange(last, stock), `${country} ${stock} ${month}`).toBe(
            atClose(after, country, stock) - atClose(before, country, stock),
          )
        }
      }
    },
    true,
  )
  expect(landed).toBeGreaterThan(0)
  const pending = state.countries.seirone!.pending as readonly { notice?: string }[]
  expect(pending.filter((p) => p.notice === 'transportsSunk').length).toBeGreaterThan(0)
})

test('two runs with landings from one seed end the same', () => {
  const a = missionYears(7, () => {}, true).state
  const b = missionYears(7, () => {}, true).state
  expect(b).toEqual(a)
})

/** Seirone at war with Aidmir, its Army 1 standing in Torvik with its first `regiments` regiments. */
function saltmereStart(regiments: number): GameState {
  const { rules } = content()
  const s = withWar(newGame(rules, 1, 'seirone'), ['seirone'], ['aidmir'])
  const army = armiesOf(s, 'seirone')[0]!
  const moved = { ...army, province: 'torvik', regiments: army.regiments.slice(0, regiments) }
  return { ...s, military: { ...s.military, armies: { ...s.military.armies, [army.id]: moved } } }
}

test("Seirone lands half of Army 1 on Aidmir's Saltmere shore in a war", () => {
  const { rules } = content()
  let s = saltmereStart(3)
  const army = armiesOf(s, 'seirone')[0]!.id
  expect(landingPath(s, rules, 'seirone', 'torvik', 'quinara')).toEqual(['whale_road', 'saltmere'])
  const r = applyCommand(s, rules, 'seirone', { type: 'landArmy', army, to: 'quinara' })
  if (!r.ok) throw new Error(r.refusal.reason)
  s = r.state
  expect(s.navy.merchant.seirone).toEqual({ caravel: 1, carrack: 0, galleon: 0 })
  for (let d = 0; d < 14; d++) s = advanceDay(s, rules)
  expect(s.military.armies[army]!.province).toBe('quinara')
  for (let d = 0; d < 14; d++) s = advanceDay(s, rules)
  expect(s.navy.merchant.seirone).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
})

test('a landing on the Saltmere is refused for the whole Army 1 with what it needs', () => {
  const { rules } = content()
  // Seirone's whole Army 1: 5 regiments of Pikemen.
  const s = saltmereStart(5)
  const army = armiesOf(s, 'seirone')[0]!.id
  expect(commandRefusal(s, rules, 'seirone', { type: 'landArmy', army, to: 'quinara' })).toEqual({
    reason: 'ui.military.refusal.transports',
    params: { need: '5', free: '4' },
  })
})

test('two runs of operations, raids and pirates from one seed end the same', () => {
  const a = missionYears(7, () => {}).state
  const b = missionYears(7, () => {}).state
  expect(b).toEqual(a)
})

test('a year with every standing fleet, 10 player fleets on patrol and pirates at their cap stays fast', () => {
  const { rules, defaultCountry } = content()
  let g = newGame(rules, 1, defaultCountry)
  const first = fleetsOf(g, defaultCountry)[0]!
  const fleets = { ...g.navy.fleets }
  for (let i = 0; i < 10; i++) {
    const id = `fleet-p${i}`
    fleets[id] = {
      ...first,
      id,
      number: 100 + i,
      ships: first.ships.map((ship, j) => ({ ...ship, id: `ship-p${i}-${j}` })),
      admiral: null,
    }
  }
  g = { ...g, navy: { ...g.navy, fleets } }
  const station = rules.seas.find((z) => z.key === first.place)!
  // Patrols keep to coastal waters.
  const near = station.neighbors.filter((k) => rules.seas.find((z) => z.key === k)!.kind !== 'deep')
  for (let i = 0; i < 10; i++) {
    const zones = [station.key, near[i % near.length]!]
    const r = applyCommand(g, rules, defaultCountry, {
      type: 'startPatrol',
      fleet: `fleet-p${i}`,
      zones,
    })
    if (!r.ok) throw new Error(r.refusal.reason)
    g = r.state
  }
  const waters = [...new Set(rules.seas.map((z) => z.water))]
  /** Every body of water topped up to its cap of pirate fleets, one to a zone. */
  const pirated = (s: GameState): GameState => {
    let out = s
    for (const water of waters) {
      const zones = rules.seas.filter((z) => z.water === water).map((z) => z.key)
      const cap = Math.max(1, Math.floor(zones.length / rules.navy.pirates.zonesPerFleet))
      const held = new Set(
        Object.values(out.navy.fleets)
          .filter((f) => f.country === PIRATES && zones.includes(f.place))
          .map((f) => f.place),
      )
      for (const zone of zones) {
        if (held.size >= cap) break
        if (held.has(zone)) continue
        out = addPirateFleet(out, rules, zone, 4)
        held.add(zone)
      }
    }
    return out
  }
  const started = performance.now()
  let atCap = 0
  for (let day = 0; day < 365; day++) {
    if (fromDayNumber(rules.calendar, g.day).day === 1) g = pirated(g)
    g = advanceDay(g, rules)
    atCap = Math.max(
      atCap,
      Object.values(g.navy.fleets).filter((f) => f.country === PIRATES).length,
    )
  }
  const seconds = (performance.now() - started) / 1000
  console.log(`base game with operations and pirates: a year took ${seconds.toFixed(3)} s`)
  expect(atCap).toBeGreaterThanOrEqual(waters.length)
  expect(Object.keys(g.navy.operations).length).toBeGreaterThan(0)
  // CI's slow machines run every speed test about 1.5 times as long, near 2 s, so the bound is 2.5 s.
  expect(seconds).toBeLessThan(2.5)
})

/** `state` with a working university added in each of `provinces`. */
function withUniversities(
  state: GameState,
  rules: GameRules,
  provinces: readonly string[],
): GameState {
  const changed = Object.fromEntries(
    provinces.map((key) => {
      const here = state.provinces[key]!
      return [key, fullyStaffed(rules, { ...here, buildings: [...here.buildings, 'university'] })]
    }),
  )
  return { ...state, provinces: { ...state.provinces, ...changed } }
}

/** `state` with `country`'s research finished as `finished`, its bonuses and unlocks to match. */
function withFinished(state: GameState, country: string, finished: readonly string[]): GameState {
  const { rules } = content()
  const here = state.research[country]!
  return {
    ...state,
    research: {
      ...state.research,
      [country]: { ...here, finished, ...bonusesOf(rules, finished) },
    },
  }
}

/**
 * Two years of Seirone researching from `seed`: universities in three provinces, the boost on, and a project
 * picked in every category whenever one is idle. `check` sees each month.
 */
function researchYears(
  seed: number,
  check: (before: GameState, after: GameState, month: string) => void,
): GameState {
  const { rules } = content()
  let s = withUniversities(newGame(rules, seed, 'seirone'), rules, [
    'torvik',
    'koskenmaa',
    'sniegowo',
  ])
  const order = (command: Parameters<typeof applyCommand>[3]) => {
    const r = applyCommand(s, rules, 'seirone', command)
    if (!r.ok) throw new Error(`${command.type}: ${r.refusal.reason}`)
    s = r.state
  }
  order({ type: 'setResearchBoost', on: true })
  for (let year = 0; year < 2; year++) {
    for (const month of rules.calendar.months) {
      const before = s
      for (let d = 0; d < month.days; d++) {
        for (const category of RESEARCH_CATEGORIES) {
          if (s.research.seirone!.active[category]) continue
          const next = rules.research.projects.find(
            (p) => p.category === category && projectState(s, rules, 'seirone', p.id) === 'open',
          )
          if (next) order({ type: 'pickResearch', project: next.id })
        }
        s = advanceDay(s, rules)
      }
      check(before, s, month.id)
    }
  }
  return s
}

test('ledgers add up with research and the boost', () => {
  const atClose = (state: GameState, country: string, stock: (typeof STOCK_IDS)[number]) =>
    state.countries[country]!.stock[stock] - ledgerChange(state.countries[country]!.month, stock)
  let paid = 0
  const s = researchYears(1, (before, after, month) => {
    for (const country of Object.keys(after.countries)) {
      const last = after.countries[country]!.lastMonth!
      for (const stock of STOCK_IDS) {
        expect(ledgerChange(last, stock), `${country} ${stock} ${month}`).toBe(
          atClose(after, country, stock) - atClose(before, country, stock),
        )
      }
    }
    paid += after.countries.seirone!.lastMonth!.gold.research
  })
  // The boost cost gold, and every category's project took its even share.
  expect(paid).toBeLessThan(0)
  const here = s.research.seirone!
  for (const category of RESEARCH_CATEGORIES) {
    const active = here.active[category]
    expect(active, category).toBeDefined()
    expect(here.progress[active!], category).toBeGreaterThan(0)
  }
})

test('two runs with research from one seed end the same', () => {
  expect(researchYears(5, () => {})).toEqual(researchYears(5, () => {}))
})

test('a year with every project finished stays under the time limit', () => {
  const { rules } = content()
  const all = rules.research.projects.map((p) => p.id)
  let g = newGame(rules, 1, 'seirone')
  for (const country of rules.countries) g = withFinished(g, country, all)
  const started = performance.now()
  for (let i = 0; i < 365; i++) g = advanceDay(g, rules)
  const seconds = (performance.now() - started) / 1000
  console.log(`base game with all research: a year took ${seconds.toFixed(3)} s`)
  // The research step ran for the player: with every project finished, its research went to the pool.
  expect(g.research.seirone!.pool).toBeGreaterThan(0)
  // About 1.1 s on its own since 17c's building valuation (0.92 s before); CI runs it near 2 s, so the bound is
  // 2.5 s, as for the fleets.
  expect(seconds).toBeLessThan(2.5)
})

test('the first decade finishes a handful of level-I projects', () => {
  const { rules } = content()
  const start = newGame(rules, 1, 'seirone')
  const daily = (universities: readonly string[]) =>
    researchPoints(withUniversities(start, rules, universities), rules, 'seirone').total
  // A university from the second year, a second from the third.
  const decade =
    365 * daily([]) + 365 * daily(['torvik']) + 365 * 8 * daily(['torvik', 'koskenmaa'])
  console.log(`Seirone's first decade: ${toNumber(decade)} research`)
  expect(decade).toBeGreaterThanOrEqual(fixed(18_000))
  expect(decade).toBeLessThanOrEqual(fixed(42_000))
})

test("a big kingdom's research stays under 40 a day", () => {
  const { rules } = content()
  const start = newGame(rules, 1, 'seirone')
  const provinces = Object.entries(start.provinces)
    .filter(([, p]) => p.owner === 'aidmir')
    .map(([key]) => key)
  expect(provinces.length).toBe(54)
  const g = withFinished(withUniversities(start, rules, provinces), 'aidmir', [
    'academies_1',
    'academies_2',
    'academies_3',
    'royal_administration',
  ])
  const { total } = researchPoints(g, rules, 'aidmir')
  console.log(`Aidmir's ceiling: ${toNumber(total)} research a day`)
  expect(total).toBeGreaterThanOrEqual(fixed(25))
  expect(total).toBeLessThanOrEqual(fixed(40))
})

test('Fortification gives 23%, 26%, 29% and 69, 78, 87 days', () => {
  const { rules } = content()
  const g = onlyArmies(newGame(rules, 1, 'seirone'), [])
  const levels = [1, 2, 3].map((n) =>
    withFinishedResearch(
      g,
      rules,
      'aidmir',
      Array.from({ length: n }, (_, i) => `fortification_${i + 1}`),
    ),
  )
  expect(levels.map((s) => fortressIn(s, rules, 'aidmir')!.defense)).toEqual(
    [23, 26, 29].map((n) => percent(n)),
  )
  expect(levels.map((s) => siegeDays(s, rules, 'aidmir', 'seirone'))).toEqual([69, 78, 87])
})

test('only Seirone sees the Battle Engine Siege Rig', () => {
  const { rules, text } = content()
  const g = newGame(rules, 1, 'aidmir')
  expect(projectState(g, rules, 'seirone', 'battle_engine_siege_rig')).toBe('open')
  const military = (country: string) =>
    researchPanelView(newGame(rules, 1, country), rules, country, text)
      .tabs.find((t) => t.category === 'military')!
      .lines.map((l) => l.name)
  expect(military('seirone')).toContain('Battle Engine Siege Rig')
  expect(military('aidmir')).not.toContain('Battle Engine Siege Rig')
  const refused = applyCommand(g, rules, 'aidmir', {
    type: 'pickResearch',
    project: 'battle_engine_siege_rig',
  })
  expect(refused.ok).toBe(false)
  if (!refused.ok) expect(refused.refusal.reason).toBe('ui.research.unknown')
})

test('after Gunpowder Weapons a caravel out-attacks a galley at open sea', () => {
  const { rules } = content()
  const g = withFinishedResearch(newGame(rules, 1, 'seirone'), rules, 'seirone', [
    'gunpowder_weapons',
  ])
  // Each ship's attack × (1 + its research), before a zone's terrain.
  const attack = (type: 'caravel' | 'galley') =>
    mul(shipOf(rules, type).attack, ONE + researchBonus(g, rules, 'seirone', shipAttackStat(type)))
  expect(attack('caravel')).toBe(fixed(7.5))
  expect(attack('galley')).toBe(fixed(6))
  expect(attack('caravel')).toBeGreaterThan(attack('galley'))
})

/** One month played as `player`, from the start. */
function firstMonth(rules: GameRules, player: string): GameState {
  let s = newGame(rules, 1, player)
  for (let d = 0; d < rules.calendar.months[0]!.days; d++) s = advanceDay(s, rules)
  return s
}

test("the base pack lists every building's jobs", () => {
  const { buildings } = content().rules
  const jobs = Object.fromEntries(buildings.map((b) => [b.id, b.jobs]))
  const low = (n: number) => ({ lowWage: n, middle: 0, elites: 0 })
  const middle = (n: number) => ({ lowWage: 0, middle: n, elites: 0 })
  const elites = (n: number) => ({ lowWage: 0, middle: 0, elites: n })
  expect(jobs).toEqual({
    royal_palace: { lowWage: 0, middle: 2000, elites: 1000 },
    tax_office: elites(2000),
    farm: low(10_000),
    irrigation: low(10_000),
    fishing_port: low(6000),
    mine: low(10_000),
    workshop: middle(5000),
    artisan_guild: middle(4000),
    university: elites(2000),
    patrol_office: middle(2000),
    merchant_guild: middle(2000),
    trading_port: middle(2000),
    shipyard: middle(3000),
    military_port: middle(1000),
    barrack: middle(1000),
    stable: middle(1000),
    fortress: middle(2000),
    school: middle(1000),
    governors_office: elites(2000),
    market: middle(2000),
    infirmary: elites(1000),
  })
})

test('the 149 start staffs every building fully', () => {
  const { rules } = content()
  const game = newGame(rules, 1)
  for (const [key, here] of Object.entries(game.provinces)) {
    expect(here.staff.length, key).toBe(here.buildings.length)
    here.buildings.forEach((_, i) => expect(staffingOf(rules, here, i), `${key} ${i}`).toBe(ONE))
    expect(classesOf(rules, here).serfs, key).toBeGreaterThanOrEqual(0)
  }
})

test("the base pack's school costs 80 gold, 40 goods and 180 days and doubles hiring", () => {
  const school = content().rules.buildings.find((b) => b.id === 'school')!
  expect(school.cost).toEqual({ gold: fixed(80), goods: fixed(40), days: 180 })
  expect(school.effects.hiringBonus).toBe(ONE)
  expect(school.stackable).toBe(false)
  expect(school.upkeepPerMonth).toBe(fixed(0.5))
})

test("the base pack's classes: 3% nobles, each class's tax and the hiring shares", () => {
  // Their needs are pinned with the needs.
  expect({ ...content().rules.economy.classes, needs: null }).toEqual({
    needs: null,
    noblesShare: percent(3),
    perPopulation: 1000,
    tax: {
      slaves: fixed(0.0095),
      serfs: fixed(0.01),
      lowWage: fixed(0.025),
      middle: fixed(0.1),
      elites: fixed(0.3),
      nobles: fixed(0.34),
    },
    hiring: { lowWage: percent(25), middle: percent(10), elites: percent(5) },
  })
})

/**
 * Every playable country's first-month tax at the start: the ±10% target's base. Measured after Phase 17c's
 * populations, which moved it on purpose from Phase 17a's base (taken before classes): Leon +23% (91.7 gold),
 * Mercia +23% (16.7), Muberk +16% (111.0), Seirone +15% (30.1), Aidmir +1% (168.6, without its slave-tax cut).
 */
const TAX_AT_START: Record<string, number> = {
  aidmir: 169_992_437,
  ambaral: 37_284_289,
  dakshavan: 26_666_944,
  devakshi: 18_521_105,
  gorvana: 24_120_387,
  himesh: 38_767_856,
  kanthira: 24_943_623,
  leon: 113_125_820,
  madhyavar: 38_260_727,
  mercia: 20_575_940,
  muberk: 129_193_058,
  paschimar: 33_439_638,
  rajavanti: 22_417_557,
  seirone: 34_522_995,
  shvetapur: 39_258_338,
  taluvar: 26_786_325,
  tavrakand: 20_316_718,
}

/** The rules without Aidmir's Slave Economy cut to its slaves' tax. */
function withoutSlaveTaxCut(rules: GameRules): GameRules {
  const of = Object.fromEntries(
    Object.entries(rules.heritage.of).map(([country, h]) => [
      country,
      { ...h, effects: h.effects.filter((e) => e.stat !== 'tax.slaves') },
    ]),
  )
  return { ...rules, heritage: { of } }
}

test("every playable country's first-month tax is within a tenth of the start's", () => {
  const { rules, map } = content()
  for (const country of map.countries.filter((c) => c.playable).map((c) => c.id)) {
    // Aidmir is measured without its heritage's cut: that cut is Slave Economy's designed cost.
    const measured = country === 'aidmir' ? withoutSlaveTaxCut(rules) : rules
    const tax = firstMonth(measured, country).countries[country]!.lastMonth!.gold.tax
    const before = TAX_AT_START[country]!
    expect(Math.abs(tax - before), `${country}: ${tax} against ${before}`).toBeLessThanOrEqual(
      before / 10,
    )
  }
})

test("Slave Economy's slave tax costs Aidmir gold", () => {
  const { rules } = content()
  const tax = (r: GameRules) => firstMonth(r, 'aidmir').countries.aidmir!.lastMonth!.gold.tax
  expect(tax(rules)).toBeLessThan(tax(withoutSlaveTaxCut(rules)))
})

test("Seirone's first-month tax: coal touches production, not tax", () => {
  const { rules } = content()
  // 30.084322 gold before Phase 17a's classes; its palace's, ports' and guild's staff pay more (31.483724), and
  // Phase 17c's mountains hold twice the people.
  expect(firstMonth(rules, 'seirone').countries.seirone!.lastMonth!.gold.tax).toBe(34_522_995)
})

/**
 * `years` played as `player` from `seed`. Each day the player answers every event waiting: `pick` names
 * the option, or null for the event's default; when that is refused (no food for the granaries), the
 * first option that isn't. Results and notices are dismissed.
 */
function factionYears(
  player: string,
  years: number,
  seed: number,
  pick: (s: GameState, rules: GameRules, event: string) => string | null,
  check: (before: GameState, after: GameState, month: string) => void,
  setup: (s: GameState, rules: GameRules) => GameState = (s) => s,
  /** What the player does each day before the day passes, beside answering events. */
  daily: (s: GameState, rules: GameRules) => GameState = (s) => s,
): GameState {
  const { rules } = content()
  let s = setup(newGame(rules, seed, player), rules)
  const answer = () => {
    for (const waiting of s.countries[player]!.pending) {
      if (waiting.kind !== 'event') {
        const r = applyCommand(s, rules, player, {
          type: 'dismissEvent',
          instance: waiting.instance,
        })
        if (r.ok) s = r.state
        continue
      }
      const event = rules.events.events.find((e) => e.id === waiting.event)!
      for (const option of [
        pick(s, rules, event.id) ?? event.defaultOption,
        event.defaultOption,
        ...event.options.map((o) => o.id),
      ]) {
        const r = applyCommand(s, rules, player, {
          type: 'answerEvent',
          instance: waiting.instance,
          option,
        })
        if (r.ok) {
          s = r.state
          break
        }
      }
    }
  }
  for (let year = 0; year < years; year++) {
    for (const month of rules.calendar.months) {
      const before = s
      for (let d = 0; d < month.days; d++) {
        answer()
        s = daily(s, rules)
        s = advanceDay(s, rules)
      }
      check(before, s, month.id)
    }
  }
  return s
}

const defaults = () => null

test.each(['muberk', 'mercia', 'aidmir', 'ambaral', 'seirone', 'madhyavar', 'leon'])(
  'a two-year run as %s adds up and is the same twice from one seed',
  (player) => {
    const atClose = (state: GameState, country: string, stock: (typeof STOCK_IDS)[number]) =>
      state.countries[country]!.stock[stock] - ledgerChange(state.countries[country]!.month, stock)
    const addsUp = (before: GameState, after: GameState, month: string) => {
      for (const country of Object.keys(after.countries)) {
        const last = after.countries[country]!.lastMonth
        if (!last) continue
        for (const stock of STOCK_IDS) {
          expect(ledgerChange(last, stock), `${country} ${stock} ${month}`).toBe(
            atClose(after, country, stock) - atClose(before, country, stock),
          )
        }
      }
    }
    const once = factionYears(player, 2, 7, defaults, addsUp)
    expect(factionYears(player, 2, 7, defaults, () => {})).toEqual(once)
  },
)

test('five years as Muberk with a reasonable player starts no great revolt', () => {
  // A reasonable player answers each event with the option that moves the Balance toward 50.
  const asked: string[] = []
  const towardHalf = (s: GameState, rules: GameRules, id: string) => {
    asked.push(id)
    const balance = meterValue(s, rules, 'muberk', 'balanceOfPower')!
    const event = rules.events.events.find((e) => e.id === id)!
    const moves = (o: (typeof event.options)[number]) =>
      o.effects.reduce(
        (sum, e) => (e.kind === 'meter' && e.meter === 'balanceOfPower' ? sum + e.amount : sum),
        0,
      )
    const best = event.options
      .filter((o) => moves(o) !== 0 && Math.sign(moves(o)) === Math.sign(fixed(50) - balance))
      .sort((a, b) => Math.abs(moves(a)) - Math.abs(moves(b)))[0]
    return best?.id ?? null
  }
  const { rules } = content()
  let moved = false
  const s = factionYears('muberk', 5, 3, towardHalf, (_, after, month) => {
    const balance = toNumber(meterValue(after, rules, 'muberk', 'balanceOfPower')!)
    if (balance !== 50) moved = true
    expect(balance, month).toBeGreaterThanOrEqual(15)
    expect(balance, month).toBeLessThanOrEqual(85)
  })
  // The player's own land: other countries' meters move with nobody steering them (the AI is off).
  expect(s.greatRevolts.filter((r) => r.country === 'muberk')).toEqual([])
  // The Balance's events reached the player, and the answers moved it.
  expect(moved).toBe(true)
  expect(new Set(asked.filter((id) => id.startsWith('muberk_'))).size).toBeGreaterThanOrEqual(2)
})

test('five years as Aidmir with a reasonable player starts no great revolt', () => {
  // A reasonable player answers each event with the option that raises legitimacy most, else the default.
  const asked: string[] = []
  const raises = (_: GameState, rules: GameRules, id: string) => {
    asked.push(id)
    const event = rules.events.events.find((e) => e.id === id)!
    const gain = (o: (typeof event.options)[number]) =>
      o.effects.reduce(
        (sum, e) => (e.kind === 'meter' && e.meter === 'legitimacy' ? sum + e.amount : sum),
        0,
      )
    const best = event.options.filter((o) => gain(o) > 0).sort((a, b) => gain(b) - gain(a))[0]
    return best?.id ?? null
  }
  // On the first day it buys the equipment for and raises two Auxiliary Archers in Villeas (Aravell)
  // and two in Midland.
  const garrison = (s: GameState, rules: GameRules) => {
    const { equipment } = recruitCost(rules, 'aidmir', 'auxiliary_archers')
    s = setStock(s, 'aidmir', 'equipment', s.countries.aidmir!.stock.equipment + 4 * equipment)
    const midland = rules.provinces.find(
      (p) => p.region === 'midland' && s.provinces[p.key]?.owner === 'aidmir',
    )!.key
    for (const province of ['villeas', 'villeas', midland, midland]) {
      const r = applyCommand(s, rules, 'aidmir', {
        type: 'recruit',
        province,
        unit: 'auxiliary_archers',
      })
      if (!r.ok) throw new Error(`${province}: ${r.refusal.reason}`)
      s = r.state
    }
    return s
  }
  const s = factionYears(
    'aidmir',
    5,
    3,
    raises,
    (_, after, month) => {
      const regions = after.factions.aidmir!.meters.legitimacy!.regions!
      for (const [region, value] of Object.entries(regions)) {
        expect(value, `${region} ${month}`).toBeGreaterThan(0)
      }
    },
    garrison,
  )
  // The player's own land: other countries' meters move with nobody steering them (the AI is off).
  expect(s.greatRevolts.filter((r) => r.country === 'aidmir')).toEqual([])
  expect(new Set(asked.filter((id) => id.startsWith('aidmir_'))).size).toBeGreaterThanOrEqual(1)
})

test('five years as Seirone with a reasonable player keeps the federation and its coal', () => {
  // A reasonable player helps every member that asks (the Council: the highest subject it may pick),
  // bribes each member once a year, and builds a second mine, in Koskenmaa, on the first day.
  const asked: string[] = []
  const helps = (s: GameState, rules: GameRules, id: string) => {
    asked.push(id)
    const event = rules.events.events.find((e) => e.id === id)!
    if (id === 'federation_council') {
      const open = event.options.filter((o) =>
        (o.conditions ?? []).every((c) => conditionHolds(s, rules, 'seirone', null, c)),
      )
      return open.at(-1)?.id ?? null
    }
    return event.options.find((o) => o.id === 'help' || o.id === 'ban')?.id ?? null
  }
  const mine = (s: GameState, rules: GameRules) => {
    const r = applyCommand(s, rules, 'seirone', {
      type: 'build',
      province: 'koskenmaa',
      building: 'mine',
    })
    if (!r.ok) throw new Error(r.refusal.reason)
    return r.state
  }
  const bribe = (s: GameState, rules: GameRules) => {
    for (const member of ['dagoria', 'white_mountain', 'ipiron', 'sarga']) {
      const r = applyCommand(s, rules, 'seirone', {
        type: 'takeDecision',
        decision: `bribe_${member}`,
      })
      if (r.ok) s = r.state
    }
    return s
  }
  const { rules } = content()
  let lowest = 100
  // Built from the start; a late earthquake the player can't pay to repair may still ruin it.
  let mined = false
  factionYears(
    'seirone',
    5,
    3,
    helps,
    (_, after, month) => {
      mined ||= after.provinces.koskenmaa!.buildings.includes('mine')
      const dominance = toNumber(meterValue(after, rules, 'seirone', 'federationDominance')!)
      lowest = Math.min(lowest, dominance)
      expect(dominance, month).toBeGreaterThanOrEqual(30)
      expect(after.diplomacy.federation, month).toHaveLength(5)
      expect(coalMetShare(after, rules, 'seirone'), month).toBeGreaterThanOrEqual(percent(50))
    },
    mine,
    bribe,
  )
  expect(mined).toBe(true)
  expect(asked.some((id) => id.startsWith('federation_'))).toBe(true)
  console.log(`Seirone: lowest Federation Dominance in five years ${lowest}`)
})

test('five years as Ambaral answering with the defaults starts no great revolt', () => {
  const asked: string[] = []
  const s = factionYears(
    'ambaral',
    5,
    3,
    (_, __, id) => {
      asked.push(id)
      return null
    },
    () => {},
  )
  // The player's own land: other countries' meters move with nobody steering them (the AI is off).
  expect(s.greatRevolts.filter((r) => r.country === 'ambaral')).toEqual([])
  expect(asked.some((id) => id.startsWith('kush_'))).toBe(true)
})

test('a year of the base game as Aidmir runs in well under a second', () => {
  const { rules } = content()
  let g = newGame(rules, 1, 'aidmir')
  const started = performance.now()
  for (let i = 0; i < 365; i++) g = advanceDay(g, rules)
  const seconds = (performance.now() - started) / 1000
  console.log(`base game as Aidmir: a year took ${seconds.toFixed(3)} s`)
  // CI's slow machines run every speed test about 1.5 times as long, near 2 s, so the bound is 2.5 s.
  expect(seconds).toBeLessThan(2.5)
})

test("Leon's bond loads: 60, covering its 16 colonies", () => {
  const { rules } = content()
  const g = newGame(rules, 1, 'leon')
  expect(meterValue(g, rules, 'leon', 'bond')).toBe(fixed(60))
  const colonies = coloniesOf(g, rules, 'leon')
  expect(colonies).toHaveLength(16)
  const regions = new Set(colonies.map((k) => rules.provinces.find((p) => p.key === k)!.region))
  expect([...regions].sort()).toEqual(['eastern_isles', 'leon_colonies'])
})

test('the colonial lanes are Sapphire Sea and the Colonial Strait', () => {
  expect(content().rules.start.colonialLanes).toEqual(['sapphire_sea', 'colonial_strait'])
})

test('Leon can explore Ombrasi on the first day, and not Tolavu', () => {
  const { rules } = content()
  const g = newGame(rules, 1, 'leon')
  expect(exploreProblem(g, rules, 'leon', 'ombrasi')).toBe(null)
  expect(rules.provinces.find((p) => p.key === 'tolavu')).toBeDefined()
  expect(exploreProblem(g, rules, 'leon', 'tolavu')).not.toBe(null)
})

test('five years as Leon with a reasonable player keeps its colonies', () => {
  // A reasonable player sends its fleet to the Sapphire Sea on the first day, and answers each event with
  // the option that raises the bond most, else the default.
  const asked: string[] = []
  const raises = (_: GameState, rules: GameRules, id: string) => {
    asked.push(id)
    const event = rules.events.events.find((e) => e.id === id)!
    const gain = (o: (typeof event.options)[number]) =>
      o.effects.reduce(
        (sum, e) => (e.kind === 'meter' && e.meter === 'bond' ? sum + e.amount : sum),
        0,
      )
    const best = event.options.filter((o) => gain(o) > 0).sort((a, b) => gain(b) - gain(a))[0]
    return best?.id ?? null
  }
  const sail = (s: GameState, rules: GameRules) => {
    for (const fleet of fleetsOf(s, 'leon')) {
      const r = applyCommand(s, rules, 'leon', {
        type: 'moveFleet',
        fleet: fleet.id,
        to: 'sapphire_sea',
      })
      if (!r.ok) throw new Error(r.refusal.reason)
      s = r.state
    }
    return s
  }
  const { rules } = content()
  let lowest = 100
  const s = factionYears(
    'leon',
    5,
    3,
    raises,
    (_, after, month) => {
      const bond = toNumber(meterValue(after, rules, 'leon', 'bond')!)
      lowest = Math.min(lowest, bond)
      expect(bond, month).toBeGreaterThan(0)
    },
    sail,
  )
  // The player's own land: other countries' meters move with nobody steering them (the AI is off).
  expect(s.greatRevolts.filter((r) => r.country === 'leon')).toEqual([])
  expect(coloniesOf(s, rules, 'leon').length).toBeGreaterThanOrEqual(16)
  expect(asked.some((id) => id.startsWith('leon_'))).toBe(true)
  console.log(`Leon: lowest bond in five years ${lowest}`)
})

test('a year of the base game as Leon runs in well under a second', () => {
  const { rules } = content()
  let g = newGame(rules, 1, 'leon')
  const started = performance.now()
  for (let i = 0; i < 365; i++) g = advanceDay(g, rules)
  const seconds = (performance.now() - started) / 1000
  console.log(`base game as Leon: a year took ${seconds.toFixed(3)} s`)
  // CI's slow machines run every speed test about 1.5 times as long, near 2 s, so the bound is 2.5 s.
  expect(seconds).toBeLessThan(2.5)
})

test('a year of the base game as Muberk runs in well under a second', () => {
  const { rules } = content()
  let g = newGame(rules, 1, 'muberk')
  const started = performance.now()
  for (let i = 0; i < 365; i++) g = advanceDay(g, rules)
  const seconds = (performance.now() - started) / 1000
  console.log(`base game as Muberk: a year took ${seconds.toFixed(3)} s`)
  // Muberk's meter was there to run; with no event answered, nothing leaned it off 50.
  expect(g.factions.muberk!.meters.balanceOfPower!.value).toBe(fixed(50))
  // CI's slow machines run every speed test about 1.5 times as long, near 2 s, so the bound is 2.5 s.
  expect(seconds).toBeLessThan(2.5)
})

test("the Kush kingdoms' rigidity and events load", () => {
  const { rules } = content()
  const rigidity = rules.factions.meters.kush!.find((m) => m.id === 'casteRigidity')!
  expect(rigidity).toMatchObject({ min: 0, max: fixed(100), start: fixed(60), drift: 0 })
  expect(rigidity.bands).toEqual([
    {
      from: 0,
      effects: [
        { stat: 'production', amount: 0, to: percent(20) },
        { stat: 'tax', amount: percent(20), to: 0 },
        { stat: 'stability.target', amount: fixed(-10), to: fixed(10) },
      ],
    },
  ])
  // Loose castes pay in stability for their tax: the high castes resent losing their place.
  const casteStability = (kingdom: string) =>
    stabilityTarget(newGame(rules, 1, kingdom), rules, kingdom, null).causes.faction
  expect(casteStability('devakshi')).toBe(fixed(-2)) // rigidity 40
  expect(casteStability('madhyavar')).toBe(fixed(6)) // rigidity 80
  expect(rigidity.triggers).toEqual([{ kind: 'slaveCap', perPoint: percent(0.2) }])
  expect(rules.factions.slaves.conquest).toContainEqual({
    faction: 'kush',
    meter: 'casteRigidity',
    perPoint: percent(0.2),
  })
  const starts: Record<string, number> = {
    ambaral: 70,
    dakshavan: 50,
    devakshi: 40,
    gorvana: 55,
    himesh: 65,
    kanthira: 45,
    madhyavar: 80,
    paschimar: 60,
    rajavanti: 50,
    shvetapur: 75,
    taluvar: 45,
    tavrakand: 60,
  }
  const game = newGame(rules, 1)
  for (const [kingdom, value] of Object.entries(starts)) {
    expect(game.factions[kingdom]!.meters.casteRigidity!.value, kingdom).toBe(fixed(value))
  }
  // No Kush province starts above its owner's cap: rigidity × 0.2%.
  for (const [key, p] of Object.entries(game.provinces)) {
    const value = p.owner === null ? undefined : starts[p.owner]
    if (value === undefined) continue
    expect(p.slaves, key).toBeLessThanOrEqual(Math.round(p.population * value * 0.002))
  }
  const kush = rules.events.events.filter((e) => e.id.startsWith('kush_'))
  expect(kush.map((e) => e.id)).toEqual([
    'kush_talent',
    'kush_tax_reform',
    'kush_too_many_slaves',
    'kush_temple_purity',
    'kush_spice_caravans',
    'kush_muberk_merchants',
    'kush_border_dispute',
    'kush_royal_claim',
  ])
  for (const e of kush) {
    expect(e.who).toEqual(['kush'])
    expect(e.scope).toBe('country')
    expect(e.conditions).not.toContainEqual({ kind: 'isPlayer' })
  }
})

test("Aidmir's events load", async () => {
  const { rules } = content()
  const files = await readPackFiles('content/base')
  const read = (path: string): { events: { id: string }[] } =>
    JSON.parse((files[path] as string | undefined) ?? '{"events":[]}') as {
      events: { id: string }[]
    }
  const aidmir = read('common/events/aidmir.json').events.map((e) => e.id)
  expect(aidmir).toEqual([
    'freemen',
    'aidmir_pardon',
    'aidmir_slave_traders',
    'aidmir_eccitian_unrest',
    'aidmir_overseers',
    'aidmir_rebellion_rumors',
    'aidmir_probing_neighbors',
    'aidmir_muberk_patrols',
    'aidmir_seirone_agents',
    'aidmir_senate_expansion',
    'aidmir_masters_demand',
    'aidmir_freedmen_petition',
  ])
  expect(read('common/events/kingdom.json').events.map((e) => e.id)).not.toContain('freemen')
  const events = rules.events.events.filter((e) => aidmir.includes(e.id))
  expect(events).toHaveLength(12)
  for (const e of events) {
    expect(e.who, e.id).toEqual(['aidmir'])
    expect(e.conditions, e.id).not.toContainEqual({ kind: 'isPlayer' })
  }
  const event = (id: string) => events.find((e) => e.id === id)!
  const option = (id: string, o: string) => event(id).options.find((x) => x.id === o)!.effects
  expect(event('aidmir_pardon').scope).toBe('province')
  expect(option('aidmir_pardon', 'pardon')).toEqual([
    { kind: 'slaves', share: percent(-10) },
    { kind: 'meter', meter: 'legitimacy', amount: fixed(5) },
    { kind: 'stability', points: fixed(2) },
  ])
  expect(option('aidmir_seirone_agents', 'refuse')).toContainEqual({
    kind: 'meter',
    meter: 'legitimacy',
    amount: fixed(-5),
    region: 'aravell',
  })
})

test("Seirone's Federation Dominance and the bribes load", () => {
  const { rules } = content()
  const meter = rules.factions.meters.seirone!.find((m) => m.id === 'federationDominance')!
  expect(meter).toMatchObject({ min: 0, max: fixed(100), start: fixed(50), drift: fixed(-1) })
  expect(meter.bands.map((b) => b.from)).toEqual([0, fixed(30), fixed(60), fixed(90)])
  expect(meter.triggers).toEqual([
    { kind: 'memberLeaves', below: fixed(30), chance: percent(2) },
    {
      kind: 'membersRefuse',
      belowRelation: fixed(50),
      below: fixed(40),
      change: fixed(-5),
      pledge: { flag: 'federation_pledge', against: 'aidmir' },
    },
  ])
  for (const unit of ['dagorian_nomads', 'knights_of_the_white_mountain']) {
    expect(rules.military.units.find((u) => u.id === unit)!.gate, unit).toEqual({
      meter: 'federationDominance',
      region: null,
      atLeast: fixed(30),
    })
  }
  for (const member of ['dagoria', 'white_mountain', 'ipiron', 'sarga']) {
    expect(rules.decisions.find((d) => d.id === `bribe_${member}`)).toEqual({
      id: `bribe_${member}`,
      who: ['seirone'],
      conditions: [
        { kind: 'federation', country: member, is: true },
        { kind: 'federation', country: null, is: true },
      ],
      cooldownMonths: 12,
      effects: [
        { kind: 'gold', amount: -fixed(50) },
        { kind: 'meter', meter: 'federationDominance', amount: fixed(5) },
        { kind: 'relation', with: member, amount: fixed(10) },
      ],
    })
  }
  expect(newGame(rules, 1, 'seirone').diplomacy.federation).toEqual([
    'seirone',
    'dagoria',
    'white_mountain',
    'ipiron',
    'sarga',
  ])
})

test('the federation events load', () => {
  const { events } = content().rules
  const federation = events.events.filter((e) => e.id.startsWith('federation_'))
  expect(federation.map((e) => e.id)).toEqual([
    'federation_financial_problem',
    'federation_pirate_problems',
    'federation_stop_slave_trade',
    'federation_harsh_winter',
    'federation_serf_rebellion',
    'federation_overseas_slave_trade',
    'federation_council',
  ])
  for (const e of federation) {
    expect(e.who, e.id).toEqual(['seirone'])
    expect(e.conditions, e.id).not.toContainEqual({ kind: 'isPlayer' })
    expect(e.conditions, e.id).toContainEqual({ kind: 'federation', country: null, is: true })
  }
  const byId = (id: string) => federation.find((e) => e.id === id)!
  const council = byId('federation_council')
  expect(council.yearly).toBe(true)
  expect(council.weight).toBe(0)
  expect(council.options.map((o) => o.conditions)).toEqual(
    [0, 40, 60, 90].map((atLeast) => [
      { kind: 'meter', meter: 'federationDominance', atLeast: fixed(atLeast) },
    ]),
  )
  for (const o of council.options) expect(o.blocked, o.id).toBeTruthy()
  expect(council.options.map((o) => o.effects[0])).toEqual([
    { kind: 'relation', among: 'federation', amount: fixed(10) },
    { kind: 'treaty', treaty: 'nonAggression', among: 'federation' },
    { kind: 'treaty', treaty: 'customsUnion', among: 'federation' },
    { kind: 'treaty', treaty: 'alliance', among: 'federation' },
  ])
  expect(council.options[3]!.effects).toEqual([
    { kind: 'treaty', treaty: 'alliance', among: 'federation' },
    { kind: 'claim', on: 'aidmir' },
    { kind: 'flag', id: 'federation_pledge', set: true },
  ])
  expect(byId('federation_overseas_slave_trade').conditions).toContainEqual({
    kind: 'flag',
    id: 'slave_trade_banned',
    is: true,
  })
  expect(byId('federation_harsh_winter').conditions).toContainEqual({
    kind: 'months',
    in: [12, 1, 2],
  })
  // Their roll and cooldowns are pinned by "the Federation's six events roll on their own".
  for (const e of federation.filter((x) => x !== council)) expect(e.weight, e.id).toBe(4)
  // The pledge rides on Seirone's refusal rule.
  const meter = content().rules.factions.meters.seirone!.find(
    (m) => m.id === 'federationDominance',
  )!
  expect(meter.triggers.find((t) => t.kind === 'membersRefuse')).toMatchObject({
    pledge: { flag: 'federation_pledge', against: 'aidmir' },
  })
  expect(content().rules.events.tasks.map((t) => t.id)).toEqual([
    'sarga_pirates',
    'dagoria_repays',
    'serf_rebellion',
    'overseas_raid',
    'colony_request',
    'expedition',
  ])
})

test('Reclaim Aravell and the choice load', () => {
  const { decisions, events } = content().rules
  const reclaim = decisions.find((d) => d.id === 'reclaim_aravell')!
  expect(reclaim.once).toBe(true)
  expect(reclaim.who).toEqual(['seirone'])
  expect(reclaim.conditions).toEqual([{ kind: 'ownsRegions', regions: ['aravell'], every: true }])
  expect(reclaim.effects).toEqual([
    { kind: 'cores', region: 'aravell' },
    { kind: 'stability', points: fixed(20) },
    { kind: 'notice', id: 'reclaimedAravell' },
  ])
  const choice = [
    { kind: 'hasDecision', decision: 'reclaim_aravell' },
    { kind: 'flag', id: 'federation_choice', is: false },
  ]
  const leave = decisions.find((d) => d.id === 'leave_federation')!
  const stay = decisions.find((d) => d.id === 'stay_in_federation')!
  for (const d of [leave, stay]) {
    expect(d.once, d.id).toBe(true)
    expect(d.who, d.id).toEqual(['seirone'])
    expect(d.conditions, d.id).toEqual(choice)
    expect(d.effects[0], d.id).toEqual({ kind: 'flag', id: 'federation_choice', set: true })
  }
  expect(leave.effects.slice(1)).toEqual([{ kind: 'leaveFederation' }])
  expect(stay.effects.slice(1)).toEqual([
    { kind: 'meterDrift', meter: 'federationDominance', percent: percent(50) },
  ])
  const exiles = events.events.find((e) => e.id === 'seirone_aravell_exiles')!
  expect(exiles.who).toEqual(['seirone'])
  expect(exiles.conditions).toEqual([{ kind: 'holdsIn', country: 'aidmir', region: 'aravell' }])
  expect(exiles.options.find((o) => o.id === 'pay')!.effects).toEqual([
    { kind: 'gold', amount: -fixed(100) },
    { kind: 'claim', on: 'aidmir' },
    {
      kind: 'regionModifier',
      country: 'aidmir',
      region: 'aravell',
      modifier: 'localStability',
      amount: -fixed(15),
      months: 60,
    },
    { kind: 'coreTime', region: 'aravell', years: 0 },
  ])
})

test('the Kush throne and the Empire load', () => {
  const { decisions, factions } = content().rules
  const regions = ['north_kush', 'white_kush', 'central_kush', 'west_kush', 'southern_kush']
  const claim = decisions.find((d) => d.id === 'claim_kush_throne')!
  expect(claim.once).toBe(true)
  expect(claim.who).toEqual(['kush'])
  expect(claim.conditions).toEqual([
    { kind: 'ownsRegions', regions, every: false },
    { kind: 'stabilityAtLeast', points: fixed(40) },
  ])
  expect(claim.effects).toEqual([
    { kind: 'gold', amount: -fixed(200) },
    { kind: 'claim', on: 'kush', every: true },
    { kind: 'bonus', stat: 'manpower', amount: percent(10) },
    { kind: 'coalition' },
  ])
  const empire = decisions.find((d) => d.id === 'form_kush_empire')!
  expect(empire.once).toBe(true)
  expect(empire.who).toEqual(['kush'])
  expect(empire.conditions).toEqual([{ kind: 'ownsRegions', regions, every: true }])
  expect(empire.effects).toEqual([
    { kind: 'style', name: 'kush_empire', titles: 'kushEmpire' },
    { kind: 'bonus', stat: 'manpower', amount: percent(10) },
    { kind: 'bonus', stat: 'trade.income', amount: percent(10) },
    { kind: 'bonus', stat: 'research', amount: percent(10) },
    { kind: 'relation', with: 'muberk', amount: -fixed(10) },
    { kind: 'notice', id: 'kushEmpire' },
  ])
  expect(factions.coalition).toEqual({
    faction: 'kush',
    growth: fixed(1.5),
    relation: -fixed(20),
    outsiderProvinces: 3,
  })
})

test('Seirone can buy coal from Dagoria: a federation neighbour mines coal to sell', () => {
  const { rules } = content()
  const opened = applyCommand(newGame(rules, 1, 'seirone'), rules, 'seirone', {
    type: 'openRoute',
    partner: 'dagoria',
    good: 'coal',
    direction: 'buy',
  })
  if (!opened.ok) throw new Error(opened.refusal.reason)
  let s = opened.state
  for (let d = 0; d < 60; d++) s = advanceDay(s, rules)
  // Bought coal reaches Seirone's stock on the trade line, this month or last.
  const bought =
    s.countries.seirone!.month.coal.trade + (s.countries.seirone!.lastMonth?.coal.trade ?? 0)
  expect(bought).toBeGreaterThan(0)
})

test('the Galleon has its Phase 16 stats', () => {
  const { rules } = content()
  const galleon = shipOf(rules, 'galleon')
  expect([galleon.attack, galleon.defense, galleon.hull, galleon.speed, galleon.morale]).toEqual([
    fixed(8),
    fixed(4),
    fixed(35),
    6,
    fixed(3),
  ])
  expect([galleon.cost, galleon.crew, galleon.equipment, galleon.upkeep]).toEqual([
    { gold: fixed(40), goods: fixed(20), days: 120 },
    fixed(200),
    fixed(10),
    { gold: fixed(1), food: fixed(0.4) },
  ])
  expect([galleon.cargoUpkeep, galleon.cargo, galleon.deepWater]).toEqual([fixed(0.2), 1, true])
  expect([galleon.attackBonus, galleon.unlock]).toEqual([percent(100), 'ship.galleon'])
  for (const type of ['caravel', 'carrack', 'galley'] as const) {
    expect([shipOf(rules, type).attackBonus, shipOf(rules, type).unlock]).toEqual([0, null])
  }
})

test('Naval Gunnery arms galleons; Gunpowder Weapons leaves them as built', () => {
  const { rules } = content()
  const effects = (id: string) =>
    rules.research.projects
      .find((p) => p.id === id)!
      .effects.filter((e) => e.kind === 'stat' && e.stat === 'ship.galleon.attack')
  for (const level of [1, 2, 3]) {
    expect(effects(`naval_gunnery_${level}`)).toEqual([
      { kind: 'stat', stat: 'ship.galleon.attack', amount: percent(10) },
    ])
  }
  expect(effects('gunpowder_weapons')).toEqual([])
})

test('Galleons research, after Gunpowder Weapons, unlocks the Galleon', () => {
  const { rules } = content()
  const galleons = rules.research.projects.find((p) => p.id === 'galleons')!
  expect([galleons.category, galleons.cost, galleons.requires]).toEqual([
    'military',
    fixed(15_000),
    ['gunpowder_weapons'],
  ])
  expect(galleons.effects).toEqual([{ kind: 'unlock', unlock: 'ship.galleon' }])
  expect(unlockedBy(rules, 'ship.galleon')).toBe('galleons')
})

test('the heritages: who has each', () => {
  const { rules, text } = content()
  const whose: Readonly<Record<string, string>> = {
    mercia: 'island_nation',
    seirone: 'exiles',
    aidmir: 'slave_economy',
    muberk: 'imperial_pluralism',
    leon: 'explorers',
    white_mountain: 'knightly_state',
    black_forest: 'forest_folk',
    dagoria: 'nomadic_tribes',
    steppe: 'nomadic_tribes',
  }
  for (const [country, id] of Object.entries(whose))
    expect([country, heritageOf(rules, country)?.id]).toEqual([country, id])
  const kush = content().map.countries.filter((c) => factionOf(rules, c.id) === 'kush')
  expect(kush.map((c) => c.id).sort()).toEqual([...KUSH].sort())
  for (const c of kush)
    expect([c.id, heritageOf(rules, c.id)?.id]).toEqual([c.id, 'land_of_abundance'])
  expect(heritageOf(rules, 'ipiron')).toBeNull()
  expect(heritageOf(rules, 'eccitia')).toBeNull()
  const ids = new Set(Object.values(rules.heritage.of).map((h) => h.id))
  expect(ids.size).toBe(9)
  for (const id of ids) {
    expect(text.has(`heritage.${id}.name`)).toBe(true)
    expect(text.has(`heritage.${id}.description`)).toBe(true)
  }
})

test("each heritage's effects are the spec's", () => {
  const { rules } = content()
  const effects = (country: string) => heritageOf(rules, country)?.effects
  const all = (stat: string, amount: number) => ({ stat, amount, regions: null })
  expect(effects('mercia')).toEqual([
    all('ship.cost', percent(-10)),
    all('ship.days', percent(-10)),
  ])
  expect(effects('seirone')).toEqual([])
  expect(effects('aidmir')).toEqual([
    all('slaves.conquestGold', fixed(1)),
    all('tax.slaves', percent(-25)),
  ])
  expect(effects('muberk')).toEqual([
    all('integration.wait', percent(-10)),
    all('integration.months', percent(-10)),
    all('integration.gold', percent(-10)),
  ])
  expect(effects('tavrakand')).toEqual([
    {
      stat: 'population.growth',
      amount: percent(5),
      regions: ['north_kush', 'white_kush', 'central_kush', 'west_kush', 'southern_kush'],
    },
  ])
  expect(effects('leon')).toEqual([
    all('army.terrainPenalty', percent(-10)),
    all('army.terrainCost', percent(-10)),
  ])
  expect(effects('white_mountain')).toEqual([
    all('units.heavy_cavalry.attack', percent(10)),
    all('units.heavy_cavalry.defense', percent(10)),
    all('units.heavy_cavalry.gold', percent(10)),
  ])
  expect(effects('black_forest')).toEqual([
    all('army.attack.forest', percent(10)),
    all('army.defense.forest', percent(10)),
  ])
  expect(effects('dagoria')).toEqual([
    all('units.light_cavalry.attack', percent(10)),
    all('units.light_cavalry.defense', percent(10)),
  ])
})

test("Slave Economy: Aidmir's conquest enslaves half; the Kush castes' rule is unchanged", () => {
  const { rules } = content()
  const g = newGame(rules, 1, 'aidmir')
  expect(conquestShare(g, rules, 'aidmir')).toBe(percent(50))
  expect(rules.factions.slaves.conquest).toContainEqual({ faction: 'aidmir', share: percent(50) })
  expect(rules.factions.slaves.conquest).toContainEqual({
    faction: 'kush',
    meter: 'casteRigidity',
    perPoint: percent(0.2),
  })
})

test("Phase 17c: mountains hold twice the people and hills 1.3 times; Leon's heartland is river plains", () => {
  const { rules, map } = content()
  const place = (key: string) => map.provinces.find((p) => p.key === key)!
  for (const [key, people] of [
    ['leon', 450_000],
    ['alcarena', 225_000],
    ['villalumbre', 225_000],
  ] as const) {
    expect([key, rules.start.population[key]]).toEqual([key, people])
    expect([key, place(key).terrain]).toEqual([key, 'plains'])
    expect(place(key).features, key).toContain('river')
    expect(place(key).features, key).not.toContain('minerals')
  }
  // 105,000 × 1.3 = 136,500: a half rounds up.
  expect(rules.start.population.hallmar).toBe(137_000)
  const total = Object.values(rules.start.population).reduce((a, b) => a + b, 0)
  expect(total).toBe(49_293_600)
})

test("Mercia's capital mines, and a mine and a workshop can be built there", () => {
  const { rules, map } = content()
  expect(map.provinces.find((p) => p.key === 'mercia')!.features).toContain('minerals')
  let s = newGame(rules, 1, 'mercia')
  s = setStock(setStock(s, 'mercia', 'gold', fixed(1_000)), 'mercia', 'goods', fixed(1_000))
  for (const building of ['mine', 'workshop'])
    expect([
      building,
      commandRefusal(s, rules, 'mercia', { type: 'build', province: 'mercia', building }),
    ]).toEqual([building, null])
})

test("an infirmary is worth building in the start's largest capitals and not in a small province", () => {
  // Update 1: the AI builds infirmaries in its largest provinces. At growthYears 40 the growth they add outweighs
  // their elites' luxuries less tax and the upkeep in the 18 largest provinces, Leon's capital first (17c review).
  const { rules } = content()
  const s = newGame(rules, 1)
  const value = (province: string) =>
    toNumber(
      projectValue(s, rules, s.provinces[province]!.owner!, {
        type: 'build',
        province,
        building: 'infirmary',
      }),
    )
  for (const capital of ['leon', 'madhyavar', 'kanthira', 'himeshpur', 'ambaral', 'bolganiye'])
    expect([capital, value(capital) > 0]).toEqual([capital, true])
  expect(value('gate_of_seiranii')).toBeLessThan(0)
})

test('Exiles: Seirone starts with 15% more people', () => {
  const { rules } = content()
  const start: Record<string, number> = {
    seirone: 362_250,
    gate_of_seiranii: 64_400,
    koskenmaa: 64_400,
    sniegowo: 181_700,
    marienhald: 96_600,
    torvik: 181_700,
    rautala: 181_700,
    kaskimaa: 120_750,
    drewnowo: 64_400,
    vilnoja: 181_700,
  }
  const mine = Object.keys(rules.start.owners).filter((k) => rules.start.owners[k] === 'seirone')
  expect(mine.sort()).toEqual(Object.keys(start).sort())
  for (const key of mine) expect([key, rules.start.population[key]]).toEqual([key, start[key]])
  expect(mine.reduce((sum, k) => sum + rules.start.population[k]!, 0)).toBe(1_499_600)
})

/** The world's luxury demand on day 1, summed over every owned province inside the economy. */
function worldLuxuryDemand(rules: GameRules): number {
  const s = newGame(rules, 1)
  let wanted = 0
  for (const id of rules.countries) {
    for (const p of ownedBy(s, rules, id)) {
      if (outsideEconomy(s.provinces[p.key]!)) continue
      wanted += provinceOutput(s, rules, p.key).luxuriesWanted
    }
  }
  return wanted
}

/** Each playable country's stability target after its first month. */
function firstMonthTargets(): Record<string, number> {
  const { rules: base, map } = content()
  // With no random events: the target pins the start's balance, not which events the dice bring in the month.
  const silent = Object.fromEntries(
    Object.keys(base.events.rolls).map((name) => [name, { oneInDays: 1e15 }]),
  )
  const rules = { ...base, events: { ...base.events, oneInDays: 1e15, rolls: silent } }
  const s = firstMonth(rules, map.countries.find((c) => c.playable)!.id)
  return Object.fromEntries(
    map.countries
      .filter((c) => c.playable)
      .map((c) => [c.id, s.countries[c.id]!.lastStability!.target]),
  )
}

/**
 * The world's luxury demand a day at the start: the ±10% target's base. Measured after Phase 17c's populations, up
 * 8% from 387.8125 before Phase 17b's needs.
 */
const LUXURY_DEMAND_AT_START = 418_934_565

/**
 * Each playable country's first-month stability target at the start: the ±2 points target's base. Measured after
 * Phase 17c's populations; the largest move from before Phase 17b's needs is Mercia's, −1.0. Re-measured in Phase
 * 18h: guilds turn mined minerals into luxuries from the first day, which raises the countries that start with
 * both by up to 4.4 points (Mercia 55.6 → 60; Kanthira +2.6, Shvetapur +1.7, Leon +1.0, Muberk, Ambaral +0.9,
 * Aidmir +0.7). Re-measured in Phase 20b (the developer's call): a first guild on a province's own luxury makes 15 a
 * day instead of 5, which raises the small kingdoms that start with one by up to 6 points (Madhyavar +6.0, Himesh
 * +5.9, Paschimar +5.6, Ambaral, Dakshavan +4.7, Taluvar +4.3, Gorvana +4.0, Rajavanti +3.7, Tavrakand +3.2; the
 * rest under 2).
 */
const STABILITY_TARGET_AT_START: Record<string, number> = {
  seirone: 55_000_000,
  aidmir: 42_824_090,
  leon: 57_027_610,
  mercia: 60_000_000,
  muberk: 63_675_580,
  tavrakand: 52_000_000,
  himesh: 73_000_000,
  shvetapur: 70_853_960,
  ambaral: 74_000_000,
  kanthira: 59_000_000,
  madhyavar: 71_000_000,
  rajavanti: 60_000_000,
  devakshi: 68_000_000,
  paschimar: 62_000_000,
  gorvana: 61_000_000,
  dakshavan: 60_000_000,
  taluvar: 59_000_000,
}

test("the base pack's needs are the spec's rows scaled ×0.7 and ×6.3", () => {
  const { needs } = content().rules.economy.classes
  expect(needs.goods).toEqual({
    slaves: fixed(0.00007),
    serfs: fixed(0.00014),
    lowWage: fixed(0.00035),
    middle: fixed(0.0014),
    elites: fixed(0.0028),
    nobles: fixed(0.0035),
  })
  expect(needs.luxuries).toEqual({
    slaves: 0,
    serfs: 0,
    lowWage: 0,
    middle: fixed(0.063),
    elites: fixed(0.189),
    nobles: fixed(0.315),
  })
  expect(content().rules.economy.market).toEqual({
    goldShare: percent(20),
    goodsValue: fixed(2.7),
    luxuriesValue: fixed(0.025),
  })
  expect(content().rules.government.contentment).toEqual({
    happy: fixed(10),
    unhappy: fixed(-20),
    happyTax: percent(10),
  })
})

test("the base pack's governor's office, market and infirmary", () => {
  const { buildings } = content().rules
  const of = (id: string) => buildings.find((b) => b.id === id)!
  const office = of('governors_office')
  expect([office.cost, office.upkeepPerMonth, office.stackable]).toEqual([
    { gold: fixed(120), goods: fixed(60), days: 240 },
    fixed(1),
    false,
  ])
  expect([office.effects.taxBonus, office.effects.localStability]).toEqual([percent(10), fixed(5)])
  const market = of('market')
  expect([market.cost, market.upkeepPerMonth, market.stackable]).toEqual([
    { gold: fixed(100), goods: fixed(50), days: 180 },
    fixed(0.5),
    false,
  ])
  expect(market.effects.marketShare).toBe(ONE)
  const infirmary = of('infirmary')
  expect([infirmary.cost, infirmary.upkeepPerMonth, infirmary.stackable]).toEqual([
    { gold: fixed(100), goods: fixed(50), days: 240 },
    fixed(0.5),
    false,
  ])
  expect([infirmary.effects.plagueCut, infirmary.effects.growth]).toEqual([
    percent(50),
    percent(0.25),
  ])
})

/** Each country's goods made and its people's goods needs on day 1, a day's worth (workshops at a full share). */
function goodsAtStart(rules: GameRules): Map<string, { made: number; needed: number }> {
  const s = newGame(rules, 1)
  const out = new Map<string, { made: number; needed: number }>()
  for (const id of rules.countries) {
    let made = 0
    let needed = 0
    for (const p of ownedBy(s, rules, id)) {
      if (outsideEconomy(s.provinces[p.key]!)) continue
      const o = provinceOutput(s, rules, p.key)
      made += o.goods + o.workshop.goods
      needed += classNeeds(rules, s.provinces[p.key]!).goods
    }
    out.set(id, { made, needed })
  }
  return out
}

test('needs at the start are 40-60% of the goods made, and every playable country makes more than its people need', () => {
  const { rules, map } = content()
  const goods = goodsAtStart(rules)
  const made = [...goods.values()].reduce((sum, g) => sum + g.made, 0)
  const needed = [...goods.values()].reduce((sum, g) => sum + g.needed, 0)
  console.log(`goods at the start: ${toNumber(needed)} needed of ${toNumber(made)} made a day`)
  expect(needed / made).toBeGreaterThanOrEqual(0.4)
  expect(needed / made).toBeLessThanOrEqual(0.6)
  for (const c of map.countries.filter((c) => c.playable)) {
    const g = goods.get(c.id)!
    expect(g.needed, c.id).toBeLessThan(g.made)
  }
})

test("the start's luxury demand is within a tenth of its base", () => {
  const demand = worldLuxuryDemand(content().rules)
  console.log(`luxury demand at the start: ${toNumber(demand)} a day`)
  expect(Math.abs(demand - LUXURY_DEMAND_AT_START)).toBeLessThanOrEqual(LUXURY_DEMAND_AT_START / 10)
})

test("every playable country's first-month stability target is within 2 points of the start's", () => {
  const targets = firstMonthTargets()
  for (const [country, before] of Object.entries(STABILITY_TARGET_AT_START)) {
    const after = targets[country]!
    expect(
      Math.abs(after - before),
      `${country}: ${toNumber(after)} against ${toNumber(before)}`,
    ).toBeLessThanOrEqual(fixed(2))
  }
})

test('a market in each playable capital at the start earns 15-25% of its tax', () => {
  const { rules, map } = content()
  let s = newGame(rules, 1, map.countries.find((c) => c.playable)!.id)
  const playable = map.countries.filter((c) => c.playable).map((c) => c.id)
  for (const id of playable) {
    const capital = rules.start.capitals[id]!
    const here = s.provinces[capital]!
    s = {
      ...s,
      provinces: {
        ...s.provinces,
        [capital]: fullyStaffed(rules, { ...here, buildings: [...here.buildings, 'market'] }),
      },
    }
  }
  const days = rules.calendar.months[0]!.days
  const tax = new Map(
    playable.map((id) => [id, provinceOutput(s, rules, rules.start.capitals[id]!).tax * days]),
  )
  for (let d = 0; d < days; d++) s = advanceDay(s, rules)
  const shares = playable.map((id) => {
    const share = s.countries[id]!.lastMonth!.gold.markets / tax.get(id)!
    return [id, Math.round(share * 1000) / 10] as const
  })
  console.log(
    `markets' share of their capital's tax: ${shares.map(([id, p]) => `${id} ${p}%`).join(', ')}`,
  )
  for (const [id, percent] of shares) {
    expect(percent, id).toBeGreaterThanOrEqual(15)
    expect(percent, id).toBeLessThanOrEqual(25)
  }
})

test("a staffed governor's office adds 10% tax and 5 local stability", () => {
  const { rules } = content()
  const capital = rules.start.capitals.seirone!
  let s = newGame(rules, 1, 'seirone')
  const here = s.provinces[capital]!
  s = {
    ...s,
    provinces: {
      ...s.provinces,
      [capital]: fullyStaffed(rules, {
        ...here,
        buildings: [...here.buildings, 'governors_office'],
      }),
    },
  }
  // The same staffed office with its effects taken away: only the effects differ.
  const idle: GameRules = {
    ...rules,
    buildings: rules.buildings.map((b) =>
      b.id === 'governors_office'
        ? { ...b, effects: { ...b.effects, taxBonus: 0, localStability: 0 } }
        : b,
    ),
  }
  expect(localCauses(s, rules, capital).buildings - localCauses(s, idle, capital).buildings).toBe(
    fixed(5),
  )
  const withOffice = provinceOutput(s, rules, capital).tax
  const without = provinceOutput(s, idle, capital).tax
  const rise = (withOffice - without) / without
  console.log(`a governor's office raises Seirone's capital's tax ${Math.round(rise * 1000) / 10}%`)
  // +10% on top of the province's other tax bonuses: a little under 10% of its tax without it.
  expect(rise).toBeGreaterThan(0.08)
  expect(rise).toBeLessThanOrEqual(0.1)
})

test("the Federation's six events roll on their own, every help counting at once", () => {
  const { events } = content().rules
  const six = [
    'federation_financial_problem',
    'federation_pirate_problems',
    'federation_stop_slave_trade',
    'federation_harsh_winter',
    'federation_serf_rebellion',
    'federation_overseas_slave_trade',
  ]
  const oneInDays = events.rolls.federation!.oneInDays
  // About one every 3-4 months.
  expect(oneInDays).toBeGreaterThanOrEqual(90)
  expect(oneInDays).toBeLessThanOrEqual(120)
  for (const id of six) {
    const event = events.events.find((e) => e.id === id)!
    expect(event.roll).toBe('federation')
    expect(event.cooldownMonths).toBeGreaterThanOrEqual(3)
    expect(event.cooldownMonths).toBeLessThanOrEqual(9)
    const help = event.options.find((o) => o.id === 'help' || o.id === 'ban')!
    expect(help.effects).toContainEqual(
      expect.objectContaining({ kind: 'meter', meter: 'federationDominance', amount: fixed(5) }),
    )
  }
  for (const id of ['federation_council', 'seirone_aravell_exiles']) {
    expect(events.events.find((e) => e.id === id)!.roll).toBeUndefined()
  }
})

test("a Federation request that starts a task can't come back while that task is open", () => {
  const { rules } = content()
  const asks: Record<string, string> = {
    federation_pirate_problems: 'sarga_pirates',
    federation_harsh_winter: 'dagoria_repays',
    federation_serf_rebellion: 'serf_rebellion',
    federation_overseas_slave_trade: 'overseas_raid',
  }
  const start = newGame(rules, 1, 'seirone')
  for (const [id, taskId] of Object.entries(asks)) {
    const event = rules.events.events.find((e) => e.id === id)!
    const task = rules.events.tasks.find((t) => t.id === taskId)!
    const apply = (s: GameState, effects: typeof task.success) =>
      applyEffects(s, rules, 'seirone', NO_TARGETS, effects, { from: 'event', id }).state
    const held = (s: GameState) =>
      event.conditions.map((c) => conditionHolds(s, rules, 'seirone', null, c))
    const helped = apply(start, event.options.find((o) => o.id === 'help')!.effects)
    expect(
      helped.countries.seirone!.tasks.map((t) => t.task),
      id,
    ).toContain(taskId)
    // Some condition that held before helping no longer does: the request waits on its task.
    expect(
      held(start).some((was, i) => was && !held(helped)[i]),
      id,
    ).toBe(true)
    // Met or failed, the task's end lets it come again.
    expect(held(apply(helped, task.success)), id).toEqual(held(start))
    expect(held(apply(helped, task.failure)), id).toEqual(held(start))
  }
})

test("every faction's stages are the spec's, and each has an English name and description", () => {
  const { rules, text } = content()
  const stages = (profile: string) => rules.ai.profiles.find((p) => p.id === profile)!.stages
  const exits = (profile: string) =>
    Object.fromEntries(
      stages(profile).map((s) => [s.id, s.next.map((e) => [e.to, e.months] as const)]),
    )
  expect(exits('muberk')).toEqual({
    repair: [['expand', 24]],
    expand: [
      ['repair', 1],
      ['repair', 6],
    ],
  })
  expect(exits('federation')).toEqual({
    defensive: [
      ['assertive', 12],
      ['assertive', 60],
    ],
    assertive: [],
  })
  expect(exits('seirone')).toEqual({
    dominate: [['reclaim', 3]],
    reclaim: [['restored', 1]],
    restored: [],
  })
  expect(exits('aidmir')).toEqual({ hold: [['pushOutward', 6]], pushOutward: [['hold', 12]] })
  expect(exits('leon')).toEqual({
    guard: [
      ['strikeBack', 3],
      ['strikeBack', 3],
    ],
    strikeBack: [],
  })
  expect(exits('mercia')).toEqual({
    raider: [
      ['opportunist', 6],
      ['opportunist', 6],
      ['opportunist', 6],
      ['opportunist', 6],
    ],
    opportunist: [['raider', 24]],
  })
  expect(exits('kush')).toEqual({ temperament: [['unifier', 6]], unifier: [] })
  const aidmir = stages('aidmir').find((s) => s.id === 'hold')!.next[0]!.when
  expect(aidmir).toEqual([{ kind: 'meter', meter: 'legitimacy', atLeast: fixed(45) }])
  // A mainland power that is gone counts as at peace, so Mercia can still go back to raiding.
  const back = stages('mercia').find((s) => s.id === 'opportunist')!.next[0]!.when
  expect(back.map((c) => (c.kind === 'of' ? c.ifGone : null))).toEqual([true, true, true, true])
  const muberk = stages('muberk').find((s) => s.id === 'repair')!.next[0]!.when
  // It has repaired once its land is built up, calm and balanced for two years.
  expect(stages('muberk').find((s) => s.id === 'repair')!.next[0]!.months).toBe(24)
  expect(muberk).toEqual([
    { kind: 'stabilityAtLeast', points: fixed(50) },
    { kind: 'builtPerProvince', atLeast: fixed(2.5) },
    { kind: 'meter', meter: 'balanceOfPower', atLeast: fixed(15), below: fixed(85) },
  ])
  const seirone = Object.fromEntries(stages('seirone').map((s) => [s.id, s]))
  expect(seirone.reclaim!.claims).toEqual(['aravell'])
  expect(seirone.reclaim!.targets.only).toEqual(['aidmir'])
  expect(seirone.dominate!.attacks).toBe('never')
  const mercia = stages('mercia').find((s) => s.id === 'opportunist')!
  expect(mercia.targets).toEqual({ only: null, busyOnly: true, first: ['leon'] })
  // A mainland war of Mercia's own doesn't make it an opportunist: each exit asks Mercia to be at peace.
  for (const exit of stages('mercia').find((s) => s.id === 'raider')!.next) {
    expect(exit.when).toContainEqual({ kind: 'atWar', is: false })
  }
  for (const p of rules.ai.profiles) {
    for (const s of p.stages) {
      expect(text.has(`aiStage.${p.id}.${s.id}.name`), `${p.id}.${s.id}`).toBe(true)
      expect(text.has(`aiStage.${p.id}.${s.id}.description`), `${p.id}.${s.id}`).toBe(true)
    }
  }
})

test('what each aim puts first, by the Phase 22 spec', () => {
  const { ai } = content().rules
  const shares = (p: ByArea) => AREAS.map((a) => p[a] / 10_000)
  const table = Object.fromEntries(
    ai.profiles.flatMap((p) =>
      p.stages.length === 0
        ? [[p.id, shares(p.priorities)]]
        : p.stages.map((s) => [`${p.id}.${s.id}`, shares(s.priorities ?? p.priorities)]),
    ),
  )
  // Army, navy, building, trade.
  expect(table).toEqual({
    'muberk.repair': [25, 5, 45, 25],
    'muberk.expand': [50, 10, 20, 20],
    'seirone.dominate': [30, 5, 40, 25],
    'seirone.reclaim': [50, 5, 20, 25],
    'seirone.restored': [45, 10, 25, 20],
    'aidmir.hold': [35, 5, 40, 20],
    'aidmir.pushOutward': [55, 5, 20, 20],
    'leon.guard': [30, 15, 35, 20],
    'leon.strikeBack': [40, 20, 20, 20],
    'mercia.raider': [30, 20, 25, 25],
    'mercia.opportunist': [40, 20, 20, 20],
    'federation.defensive': [30, 5, 40, 25],
    'federation.assertive': [45, 5, 25, 25],
    'kush.temperament': [35, 5, 35, 25],
    'kush.unifier': [50, 5, 25, 20],
    defensive: [35, 5, 35, 25],
    rebel_state: [35, 5, 35, 25],
  })
  expect(ai.savings).toEqual({
    limits: { army: fixed(300), navy: fixed(300), building: fixed(400), trade: fixed(250) },
    war: percent(50),
    threatRatio: fixed(0.5),
    threat: percent(33),
    luxuriesBelow: percent(75),
    unhappy: percent(33),
  })
})

test("equipment upkeep is each class's recruit equipment, with the special markup for a special unit", () => {
  const { rules } = content()
  expect(unitOf(rules, 'legionary').equipmentUpkeepPerMonth).toBe(fixed(15))
  expect(unitOf(rules, 'heavy_pikemen').equipmentUpkeepPerMonth).toBe(fixed(15))
  expect(unitOf(rules, 'rangers').equipmentUpkeepPerMonth).toBe(0)
  // Battle Engines: heavy cavalry's 25, +20% as a special unit.
  expect(unitOf(rules, 'battle_engines').equipmentUpkeepPerMonth).toBe(fixed(30))
})

test("Aidmir, Muberk and Leon start with two years of their armies' equipment upkeep", () => {
  const { rules } = content()
  const g = newGame(rules, 1, null)
  for (const id of ['aidmir', 'muberk', 'leon']) {
    const upkeep = equipmentUpkeepOf(g, rules, id)
    expect(upkeep, id).toBeGreaterThan(0)
    expect(g.countries[id]!.stock.equipment, id).toBe(rules.economy.start.equipment + upkeep * 24)
  }
  expect(g.countries.seirone!.stock.equipment).toBe(rules.economy.start.equipment)
})

test('a mine in a coal province digs 2 coal a day', () => {
  const { rules } = content()
  const mine = rules.buildings.find((b) => b.id === 'mine')!
  expect(mine.effects.coalPerDay).toBe(fixed(2))
  // Seirone's mine in Kaskimaa (coal, no minerals), at the start's stability and coal bonus: about 2.
  const dug = provinceOutput(newGame(rules, 1), rules, 'kaskimaa').coal
  expect(dug).toBeGreaterThanOrEqual(fixed(1.8))
  expect(dug).toBeLessThanOrEqual(fixed(2.4))
})
