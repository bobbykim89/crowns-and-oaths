import { expect, test } from 'vitest'
import { textProvinceName } from './event-view'
import { contentInLanguage } from '../data/content/load-content'
import { loadBaseContentWith } from '../../tests/support/base-content'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  applyCommand,
  cedeProvince,
  classesOf,
  emptyLedger,
  fixed,
  ledgerChange,
  monthsToDays,
  newGame,
  percent,
  provinceOutput,
  toNumber,
  withManpower,
  type GameRules,
  type GameState,
  type Ledger,
} from '../sim'
import {
  addArmy,
  normal,
  runDays,
  setRevolt,
  setStability,
  setStock,
  testRules,
  withAdvisor,
  withBuildings,
  withWorkingBuildings,
  withModifier,
  withProvince,
  withJobs,
  withLastMonth,
  withStaffed,
  withRules,
  withRulerTrait,
  withFinishedResearch,
  casteRules,
  withColonies,
  withMeter,
  withRegionValue,
  seironeRules,
} from '../sim/test-rules'
import {
  nonCoresView,
  provinceEconomyView,
  countryClassesView,
  topBarView,
  type StatView,
  type TooltipRow,
} from './economy-view'

const { rules: base, text } = await loadBaseContent()

const fmt = (fixed: number, decimals: number) => text.number(toNumber(fixed), { decimals })
const fmtSigned = (fixed: number, decimals: number) =>
  text.number(toNumber(fixed), { decimals, signed: true })
/** The total a tooltip's title shows, to 1 decimal. */
const shown = (fixed: number) => Math.round(toNumber(fixed) * 10) / 10
/** A row's value back as a number: "+15.2" → 15.2, "−3.0" → -3. */
const sumRows = (rows: readonly TooltipRow[]) =>
  rows.reduce((sum, r) => sum + Number(r.value.replace(/,/g, '')), 0)

const stat = (g: GameState, id: StatView['id']) =>
  topBarView(g, testRules(), 'north', text).find((s) => s.id === id)!

test('before a month ends, the change is this month so far', () => {
  const g = runDays(normal(newGame(testRules(), 1)), 10)
  expect(stat(g, 'gold').breakdown!.title).toMatch(/this month so far$/)
})

test("after a month, the stat shows the stock and last month's change, and its rows add up", () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  const north = g.countries.north!
  const gold = stat(g, 'gold')
  const change = ledgerChange(north.lastMonth!, 'gold')
  expect(gold.text).toBe(`Gold ${fmt(north.stock.gold, 0)} ${fmtSigned(change, 1)}`)
  expect(gold.breakdown!.title).toBe(`Gold · ${fmtSigned(change, 1)} last month`)
  expect(gold.direction).toBe('up')
  expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(shown(change), 10)
  expect(gold.breakdown!.rows.map((r) => r.label)).toEqual(['Tax (3 provinces)', 'Corruption'])
  expect(gold.breakdown!.notes).toEqual(['Tax comes from population.'])
  expect(gold.breakdown!.article).toBe('gold-and-tax')
})

test("food's tooltip adds up and notes the harvest and the store", () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  const food = stat(g, 'food')
  expect(sumRows(food.breakdown!.rows)).toBeCloseTo(
    shown(ledgerChange(g.countries.north!.lastMonth!, 'food')),
    10,
  )
  expect(food.breakdown!.rows[0]!.label).toBe('Farming (3 provinces)')
  expect(food.breakdown!.notes[0]).toBe('Harvest this year: Normal')
  expect(food.breakdown!.notes[1]).toMatch(/^Stored: [\d,]+ of [\d,]+$/)
  expect(food.breakdown!.notes.at(-1)).toBe('Running short lowers stability.')
  expect(food.breakdown!.article).toBe('food')
})

test('luxuries show the share of demand met', () => {
  const none = stat(runDays(normal(newGame(testRules(), 1)), 31), 'luxuries')
  expect(none.text).toBe('Luxuries 0%')
  expect(none.direction).toBe('none')
  const guild = withBuildings(normal(newGame(testRules(), 1)), 'a', [
    'royal_palace',
    'artisan_guild',
  ])
  const met = stat(runDays(guild, 31), 'luxuries')
  expect(met.text).toBe('Luxuries 100%')
  expect(met.breakdown!.article).toBe('luxuries')
})

test('minerals, goods and equipment link to their article', () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  for (const id of ['minerals', 'goods', 'equipment'] as const) {
    expect(stat(g, id).breakdown!.article).toBe('minerals-and-goods')
  }
})

test('rows that are 0 for the month are left out', () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  expect(stat(g, 'equipment').breakdown!.rows).toEqual([])
  expect(stat(g, 'equipment').direction).toBe('none')
})

test('manpower shows in the top bar with why', () => {
  const manpower = stat(newGame(testRules(), 1), 'manpower')
  expect(manpower).toMatchObject({ greyed: false, text: 'Manpower 17,750 / 17,750' })
  expect(manpower.breakdown!.notes).toContain('5% of 355,000 people can be drafted')
  expect(manpower.breakdown!.article).toBe('manpower')
})

test("manpower's tooltip multiplies out to the manpower shown", () => {
  const s = withManpower(setStability(newGame(testRules(), 1), 'north', 56_432_100), testRules())
  const manpower = stat(s, 'manpower')
  // The pool refills on the 1st; the maximum moves with stability at once.
  expect(manpower.text).toBe('Manpower 17,750 / 20,022')
  expect(manpower.breakdown!.notes).toContain('5.64% of 355,000 people can be drafted')
})

test('the gold, food, equipment and manpower tooltips gain the army lines', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const ledger = emptyLedger()
  const month = {
    ...ledger,
    gold: {
      ...ledger.gold,
      tax: fixed(40),
      armies: fixed(-6),
      commanders: fixed(-2),
      recruiting: fixed(-20),
      mercenaries: fixed(-30),
    },
    food: { ...ledger.food, farming: fixed(90), eaten: fixed(-60), armies: fixed(-12) },
    equipment: {
      ...ledger.equipment,
      workshops: fixed(8),
      recruiting: fixed(-5),
      refilling: fixed(-1),
    },
    manpower: {
      ...ledger.manpower,
      refill: fixed(150),
      recruiting: fixed(-2000),
      refilling: fixed(-300),
      disbanded: fixed(1000),
      cut: fixed(-50),
    },
  }
  const s: GameState = {
    ...g,
    countries: {
      ...g.countries,
      north: { ...north, lastMonth: month, manpowerPool: fixed(9_400) },
    },
  }
  const labels = (id: StatView['id']) => stat(s, id).breakdown!.rows.map((r) => r.label)
  expect(labels('gold')).toEqual([
    'Tax (3 provinces)',
    'Recruiting',
    'Mercenaries',
    'Armies',
    'Commanders',
  ])
  expect(labels('food')).toEqual(['Farming (3 provinces)', 'Eaten (355,000 people)', 'Armies'])
  expect(labels('equipment')).toEqual(['Workshops', 'Recruiting', 'Refilling'])

  const manpower = stat(s, 'manpower')
  expect(manpower.text).toBe('Manpower 9,400 / 17,750')
  expect(manpower.breakdown!.rows).toEqual([
    { label: 'Refill', value: '+150' },
    { label: 'Recruited', value: '-2,000' },
    { label: 'Refilled regiments', value: '-300' },
    { label: 'Disbanded', value: '+1,000' },
    { label: 'Over the maximum', value: '-50' },
  ])
  expect(manpower.breakdown!.notes[0]).toBe('Pool: 9,400 of 17,750 can be drafted now')
  expect(manpower.breakdown!.notes).not.toContain('Recruiting arrives in Phase 9.')
})

test('the tooltips gain the navy lines', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const l = emptyLedger()
  const month = {
    ...l,
    gold: {
      ...l.gold,
      tax: fixed(40),
      navy: fixed(-3),
      admirals: fixed(-1),
      merchantFleet: fixed(-2),
      shipbuilding: fixed(-20),
      repairs: fixed(-4),
    },
    food: { ...l.food, farming: fixed(90), navy: fixed(-2) },
    goods: { ...l.goods, made: fixed(10), shipbuilding: fixed(-10), events: fixed(-20) },
    equipment: {
      ...l.equipment,
      workshops: fixed(8),
      shipbuilding: fixed(-5),
      refits: fixed(-3),
      repairs: fixed(-1),
    },
    manpower: { ...l.manpower, refill: fixed(150), crews: fixed(-100) },
  }
  const s: GameState = {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: month } },
  }
  const labels = (id: StatView['id']) => stat(s, id).breakdown!.rows.map((r) => r.label)
  expect(labels('gold')).toEqual([
    'Tax (3 provinces)',
    'Navy',
    'Admirals',
    'Merchant fleet',
    'Shipbuilding',
    'Repairs',
  ])
  expect(labels('food')).toEqual(['Farming (3 provinces)', 'Navy'])
  expect(labels('goods')).toEqual(['Made', 'Shipbuilding', 'Events'])
  expect(labels('equipment')).toEqual(['Workshops', 'Shipbuilding', 'Refits', 'Repairs'])
  expect(stat(s, 'manpower').breakdown!.rows).toContainEqual({ label: 'Ship crews', value: '-100' })
})

test("the food tooltip's shortfall counts the soldiers' meals", () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const ledger = emptyLedger()
  // 60 eaten by people, 20 by soldiers, 20 more wanted: 20% short.
  const month = {
    ...ledger,
    food: { ...ledger.food, eaten: fixed(-60), armies: fixed(-20) },
    foodUnmet: fixed(20),
  }
  const s: GameState = {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: month } },
  }
  expect(stat(s, 'food').breakdown!.notes).toContain('Short 20% of what was needed')
})

test('the gold tooltip has an Advisors line that adds up', () => {
  let s = withAdvisor(
    withAdvisor(newGame(testRules(), 1), 'north', 'interior', 3),
    'north',
    'justice',
    2,
  )
  s = runDays(s, 31)
  const gold = stat(s, 'gold')
  expect(gold.breakdown!.rows.map((r) => r.label)).toContain('Advisors')
  expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(
    shown(ledgerChange(s.countries.north!.lastMonth!, 'gold')),
    5,
  )
})

test('the stats come in the top-bar order', () => {
  expect(topBarView(newGame(testRules(), 1), testRules(), 'north', text).map((s) => s.id)).toEqual([
    'gold',
    'food',
    'minerals',
    'equipment',
    'goods',
    'luxuries',
    'manpower',
  ])
})

const province = (g: GameState, key: string) =>
  provinceEconomyView(g, testRules(), key, text, 'north')

test('a capital shows its population, infrastructure, monthly output and palace', () => {
  const v = province(normal(newGame(testRules(), 1)), 'a')!
  expect(v.population.text).toBe('150,000')
  expect(v.infrastructure).toBe('5 / 5')
  expect(v.produces.find((p) => p.id === 'gold')!.text).toBe('+3.4') // (0.12 − 0.0072) × 30
  expect(v.buildings).toEqual({
    slotsText: 'Buildings · 1 of 8 slots',
    names: ['Royal palace'],
    staffing: [null],
    demolish: [
      {
        command: { type: 'demolish', province: 'a', index: 0, building: 'royal_palace' },
        confirm: expect.stringMatching(/^Demolish the Royal palace in /),
        unavailable: null,
      },
    ],
  })
})

test("gold's tooltip lists tax and corruption, adding up, with the corruption rate", () => {
  const gold = province(normal(newGame(testRules(), 1)), 'a')!.produces.find(
    (p) => p.id === 'gold',
  )!
  expect(gold.breakdown!.rows.map((r) => r.label)).toEqual(['Tax', 'Corruption'])
  expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(3.4, 10)
  expect(gold.breakdown!.notes).toEqual(['Corruption takes 6% of tax.'])
  expect(gold.breakdown!.article).toBe('gold-and-tax')
})

test("food shows farming and what the people eat, and its tooltip lists farming's steps", () => {
  const food = province(normal(newGame(testRules(), 1)), 'a')!.produces.find(
    (p) => p.id === 'food',
  )!
  expect(food.text).toMatch(/^\+[\d.]+ \(eats [\d.]+\)$/)
  expect(food.breakdown!.rows[0]!.label).toBe('Base (infrastructure)')
  expect(food.breakdown!.article).toBe('food')
})

test("farming's tooltip has a Stability step when stability isn't 50", () => {
  const food = (g: GameState) =>
    province(g, 'a')!
      .produces.find((p) => p.id === 'food')!
      .breakdown!.rows.map((r) => r.label)
  const g = normal(newGame(testRules(), 1))
  expect(food(g)).not.toContain('Stability')
  expect(food(setStability(g, 'north', fixed(80)))).toContain('Stability')
})

test('minerals show only where the province has them', () => {
  const g = normal(newGame(testRules(), 1))
  expect(province(g, 'b')!.produces.map((p) => p.id)).toContain('minerals')
  expect(province(g, 'a')!.produces.map((p) => p.id)).not.toContain('minerals')
})

test('coal shows only where the province has it', () => {
  const rules = withRules((r) => {
    r.provinces[0]!.features = ['coal']
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'a', ['mine'])
  const ids = (key: string) =>
    provinceEconomyView(g, rules, key, text, 'north')!.produces.map((p) => p.id)
  expect(ids('a')).toContain('coal')
  expect(ids('b')).not.toContain('coal')
})

test('luxuries and equipment show only when the province makes them', () => {
  const g = normal(newGame(testRules(), 1))
  expect(province(g, 'a')!.produces.map((p) => p.id)).toEqual(['gold', 'food', 'goods'])
  const built = withBuildings(g, 'b', ['artisan_guild', 'workshop'])
  expect(province(built, 'b')!.produces.map((p) => p.id)).toEqual([
    'gold',
    'food',
    'minerals',
    'equipment',
    'goods',
    'luxuries',
  ])
})

test("population's tooltip explains last month's change", () => {
  const before = province(normal(newGame(testRules(), 1)), 'b')!
  expect(before.population.breakdown.notes).toEqual(['No month has ended yet.'])
  expect(before.population.breakdown.article).toBe('population')
  const after = province(runDays(normal(newGame(testRules(), 1)), 31), 'b')!
  expect(after.population.breakdown.rows).toContainEqual({ label: 'Grew', value: '+95' })
  expect(after.population.breakdown.rows).toContainEqual({ label: 'Moved in', value: '+9' })
  expect(after.population.breakdown.title).toBe('Population · +104 last month')
})

test('unowned land shows population and buildings, but produces for no one', () => {
  const v = province(normal(newGame(testRules(), 1)), 'd')!
  expect(v.population.text).toBe('150,000')
  expect(v.produces).toEqual([])
})

test('sea zones have no economy', () => {
  expect(province(newGame(testRules(), 1), 'no_such_sea')).toBeNull()
})

test("unowned land's population says it doesn't change, not that no month has ended", () => {
  const v = province(runDays(normal(newGame(testRules(), 1)), 31), 'd')!
  expect(v.population.breakdown.notes).toEqual(["Unowned land doesn't change."])
})

test('a shortage is told as a share of what was needed', () => {
  const g0 = normal(newGame(testRules(), 1))
  const dry = { ...g0, countries: { ...g0.countries } }
  dry.countries.south = {
    ...dry.countries.south!,
    stock: { ...dry.countries.south!.stock, food: 0 },
  }
  const food = topBarView(runDays(dry, 31), testRules(), 'south', text).find(
    (s) => s.id === 'food',
  )!
  expect(food.breakdown!.notes).toContain('Short 100% of what was needed')
})

test('before any day has run, luxuries show 0%, not 100%', () => {
  expect(stat(newGame(testRules(), 1), 'luxuries').text).toBe('Luxuries 0%')
})

test("a province's workshop output follows its own terrain recipe", () => {
  // In hills (b), a workshop makes 10 equipment a day: 300 a month at full share.
  const rules = withRules((r) => {
    const workshop = r.buildings.find((b) => b.id === 'workshop')!
    workshop.inTerrain = {
      ...workshop.inTerrain,
      hills: {
        workshop: { mineralsPerDay: fixed(5), goodsPerDay: fixed(10), equipmentPerDay: fixed(10) },
      },
    }
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'b', ['workshop'])
  const v = provinceEconomyView(g, rules, 'b', text, 'north')!
  expect(v.produces.find((p) => p.id === 'equipment')!.text).toBe('+300.0')
})

test("gold's tooltip lists upkeep and construction when there are any", () => {
  const g = withBuildings(normal(newGame(testRules(), 1)), 'b', ['tax_office'])
  const r = applyCommand(g, testRules(), 'north', {
    type: 'build',
    province: 'a',
    building: 'farm',
  })
  if (!r.ok) throw new Error(r.refusal.reason)
  const later = runDays(r.state, 31)
  const gold = stat(later, 'gold')
  expect(gold.breakdown!.rows.map((row) => row.label)).toEqual([
    'Tax (3 provinces)',
    'Corruption',
    'Building upkeep (1)',
    'Construction',
  ])
  expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(
    shown(ledgerChange(later.countries.north!.lastMonth!, 'gold')),
    10,
  )
  expect(stat(later, 'goods').breakdown!.rows.map((row) => row.label)).toContain('Construction')
})

test("the player's province lists every building with its cost at this province's speed", () => {
  const v = province(normal(newGame(testRules(), 1)), 'b')!
  expect(v.build!.map((o) => o.building)).toEqual(testRules().buildings.map((b) => b.id))
  expect(v.build!.find((o) => o.building === 'mine')).toEqual({
    building: 'mine',
    name: 'Mine',
    costText: '60 gold · 40 goods · 137 days',
    unavailable: null,
    refusal: null,
  })
})

test("a building the province can't take is greyed with its reason", () => {
  const g = normal(newGame(testRules(), 1))
  expect(province(g, 'e')!.build!.find((o) => o.building === 'farm')!.unavailable).toBe(
    'Not on Shore',
  )
  expect(province(g, 'b')!.build!.find((o) => o.building === 'irrigation')!.unavailable).toBe(
    'Needs River',
  )
  expect(province(g, 'a')!.build!.find((o) => o.building === 'royal_palace')!.unavailable).toBe(
    'Already built here',
  )
})

test('Build is refused with a reason when gold runs short', () => {
  const poor = setStock(normal(newGame(testRules(), 1)), 'north', 'gold', fixed(10))
  const farm = province(poor, 'a')!.build!.find((o) => o.building === 'farm')!
  expect(farm).toMatchObject({ unavailable: null, refusal: 'Not enough gold' })
})

test('a construction shows its name, days left and progress, and greys every Build', () => {
  const r = applyCommand(normal(newGame(testRules(), 1)), testRules(), 'north', {
    type: 'build',
    province: 'a',
    building: 'farm',
  })
  if (!r.ok) throw new Error(r.refusal.reason)
  const v = province(runDays(r.state, 20), 'a')!
  expect(v.construction).toEqual({ name: 'Farm', daysLeftText: '60 days', progress: 0.25 })
  expect(
    v.build!.every((o) => o.unavailable !== null || o.refusal === 'Already building here'),
  ).toBe(true)
  expect(v.raise!.refusal).toBe('Already at the highest level') // the lasting reason comes first
})

test('raising infrastructure shows as the next level under construction', () => {
  const r = applyCommand(normal(newGame(testRules(), 1)), testRules(), 'north', {
    type: 'raiseInfrastructure',
    province: 'b',
  })
  if (!r.ok) throw new Error(r.refusal.reason)
  expect(province(r.state, 'b')!.construction).toEqual({
    name: 'Infrastructure level 2',
    daysLeftText: '164 days',
    progress: 0,
  })
})

test("Raise shows the next level's cost", () => {
  expect(province(normal(newGame(testRules(), 1)), 'b')!.raise).toEqual({
    costText: 'Raise to level 2: 100 gold · 40 goods · 164 days',
    refusal: null,
  })
})

test("another country's province shows no Build list or Raise button", () => {
  const g = normal(newGame(testRules(), 1))
  expect(province(g, 'c')).toMatchObject({ build: null, raise: null, construction: null })
  expect(province(g, 'd')).toMatchObject({ build: null, raise: null, construction: null })
})

test("a province's gold counts its buildings' upkeep, with its own line", () => {
  const g = withBuildings(normal(newGame(testRules(), 1)), 'b', ['tax_office'])
  const gold = province(g, 'b')!.produces.find((p) => p.id === 'gold')!
  expect(gold.breakdown!.rows.map((r) => r.label)).toEqual(['Tax', 'Corruption', 'Upkeep'])
  expect(gold.breakdown!.rows.at(-1)!.value).toBe('-0.5')
  expect(Number(gold.text)).toBeCloseTo(sumRows(gold.breakdown!.rows), 10)
})

test('a province shows its local stability and revolt risk', () => {
  const s = runDays(normal(newGame(testRules(), 1)), 31)
  const e = province(s, 'e')!
  const local = s.provinces.e!.stability
  expect(e.stability!.text).toBe(fmt(local, 0))
  expect(e.stability!.risk).toBe('Revolt risk: none')
  expect(e.stability!.breakdown.title).toBe(`Stability ${fmt(local, 0)}`)
  expect(e.stability!.breakdown.rows.map((r) => r.label)).toEqual([
    'National',
    'Own food shortfall',
  ])
  expect(e.stability!.breakdown.article).toBe('stability')
  expect(e.revolt).toBeNull()
  const guarded = province(withBuildings(s, 'e', ['patrol_office']), 'e')!
  expect(guarded.stability!.breakdown.rows.map((r) => r.label)).toContain('Buildings')
  const low = province(setStability(normal(newGame(testRules(), 1)), 'north', fixed(20)), 'e')!
  expect(low.stability!.text).toBe('20')
  expect(low.stability!.risk).toBe('Revolt risk: 5.0% a month')
})

test('a province in revolt produces nothing and says why', () => {
  const v = province(setRevolt(normal(newGame(testRules(), 1)), 'b'), 'b')!
  expect(v.produces).toEqual([])
  expect(v.revolt).toBe('In revolt: pays and makes nothing until stability reaches 30')
  expect(v.stability!.risk).toBeNull()
})

test('unowned land has no stability', () => {
  const v = province(normal(newGame(testRules(), 1)), 'd')!
  expect(v.stability).toBeNull()
  expect(v.revolt).toBeNull()
})

test("a province's stability rows add up to the stability shown", () => {
  // National 48.6 and a small shortfall (-0.3): 48.3 shows as 48, so the rows must add to 48.
  const s = withProvince(setStability(normal(newGame(testRules(), 1)), 'north', 48_600_000), 'e', {
    shortfall: 15_000,
  })
  const v = province(s, 'e')!.stability!
  expect(v.text).toBe('48')
  expect(sumRows(v.breakdown.rows)).toBe(48)
})

test("last month's salaries are labelled without today's count, so firing doesn't contradict them", () => {
  let s = withAdvisor(
    withAdvisor(newGame(testRules(), 1), 'north', 'interior', 3),
    'north',
    'justice',
    2,
  )
  s = runDays(s, 31)
  for (const advisorType of ['interior', 'justice']) {
    const fired = applyCommand(s, testRules(), 'north', { type: 'fireAdvisor', advisorType })
    if (!fired.ok) throw new Error(fired.refusal.reason)
    s = fired.state
  }
  const labels = stat(s, 'gold').breakdown!.rows.map((r) => r.label)
  expect(labels).toContain('Advisors')
  expect(labels.join()).not.toContain('(0)')
})

test('the gold and food tooltips have an Events line', () => {
  const s = normal(newGame(testRules(), 1))
  const here = s.countries.north!
  const month = {
    ...here.month,
    gold: { ...here.month.gold, events: fixed(-30) },
    food: { ...here.month.food, events: fixed(-12) },
  }
  const after = { ...s, countries: { ...s.countries, north: { ...here, month } } }
  expect(stat(after, 'gold').breakdown!.rows).toContainEqual({ label: 'Events', value: '-30.0' })
  expect(stat(after, 'food').breakdown!.rows).toContainEqual({ label: 'Events', value: '-12.0' })
})

test('the province gold tooltip notes its tax and corruption modifiers', () => {
  let s = normal(newGame(testRules(), 1))
  s = withModifier(s, 'north', {
    from: 'event',
    source: 'bandits',
    kind: 'tax',
    amount: percent(-50),
    province: 'a',
    until: s.day + monthsToDays(testRules(), 6),
  })
  s = withModifier(s, 'north', {
    from: 'event',
    source: 'generous_patron',
    kind: 'corruption',
    amount: percent(5),
    province: null,
    until: s.day + monthsToDays(testRules(), 12),
  })
  // Another province's modifier isn't this one's.
  s = withModifier(s, 'north', {
    from: 'event',
    source: 'bandits',
    kind: 'tax',
    amount: percent(-50),
    province: 'b',
    until: s.day + monthsToDays(testRules(), 6),
  })
  const gold = province(s, 'a')!.produces.find((p) => p.id === 'gold')!.breakdown!
  expect(gold.notes).toEqual([
    expect.stringContaining('Corruption takes'),
    'Bandits on the roads of a -50% · 6 months left',
    'A generous patron +5% · 12 months left',
  ])
})

test('the farming tooltip has an Events line for a farming modifier', () => {
  const start = normal(newGame(testRules(), 1))
  const s = withModifier(start, 'north', {
    from: 'event',
    source: 'bountiful_harvest',
    kind: 'farming',
    amount: percent(50),
    province: 'a',
    until: start.day + monthsToDays(testRules(), 12),
  })
  const food = province(s, 'a')!.produces.find((p) => p.id === 'food')!.breakdown!
  expect(food.rows.map((r) => r.label)).toContain('Events')
  expect(food.notes).toEqual(['A bountiful harvest in a +50% · 12 months left'])
})

test("the top bar's gold tooltip notes the country-wide tax and corruption modifiers", () => {
  const start = normal(newGame(testRules(), 1))
  let s = withModifier(start, 'north', {
    from: 'event',
    source: 'peasant_unrest',
    kind: 'tax',
    amount: percent(-20),
    province: null,
    until: start.day + monthsToDays(testRules(), 12),
  })
  // One province's own modifier belongs to that province's tooltip.
  s = withModifier(s, 'north', {
    from: 'event',
    source: 'bandits',
    kind: 'tax',
    amount: percent(-50),
    province: 'a',
    until: start.day + monthsToDays(testRules(), 6),
  })
  expect(stat(s, 'gold').breakdown!.notes).toEqual([
    'Tax comes from population.',
    'Peasant unrest -20% · 12 months left',
  ])
})

test("the farming tooltip has a Ruler line for an engineer, and the gold tooltip notes the ruler's corruption", () => {
  const engineer = withRulerTrait(normal(newGame(testRules(), 1)), 'north', 'engineer')
  const food = province(engineer, 'a')!.produces.find((p) => p.id === 'food')!
  expect(food.breakdown!.rows.map((r) => r.label)).toContain('Ruler')
  const dissolute = withRulerTrait(normal(newGame(testRules(), 1)), 'north', 'dissolute')
  const gold = province(dissolute, 'a')!.produces.find((p) => p.id === 'gold')!
  expect(gold.breakdown!.notes).toContain('Ruler: Dissolute +5 corruption points')
  // A ruler whose trait changes neither shows no line.
  const plain = province(normal(newGame(testRules(), 1)), 'a')!
  expect(
    plain.produces.find((p) => p.id === 'food')!.breakdown!.rows.map((r) => r.label),
  ).not.toContain('Ruler')
  expect(plain.produces.find((p) => p.id === 'gold')!.breakdown!.notes.join()).not.toContain(
    'Ruler',
  )
})

test('a non-core province shows it, its tax cut and its stability cause', () => {
  const start = normal(newGame(testRules(), 1))
  const integrateOn = start.day + monthsToDays(testRules(), 14)
  const s = withProvince(start, 'b', {
    conquest: { from: 'south', integrateOn, integration: null },
  })
  const v = province(s, 'b')!
  expect(v.core!.text).toBe('Not a core')
  expect(province(start, 'b')!.core).toBeNull()
  const gold = v.produces.find((p) => p.id === 'gold')!.breakdown!
  expect(gold.notes).toContain('Not a core -50%')
  expect(
    province(start, 'b')!.produces.find((p) => p.id === 'gold')!.breakdown!.notes,
  ).not.toContain('Not a core -50%')
  expect(v.stability!.breakdown.rows).toContainEqual({ label: 'Not a core', value: '-10' })
  expect(sumRows(v.stability!.breakdown.rows)).toBe(Number(v.stability!.text))
})

test('an occupied province says by whom and its siege', () => {
  // The base game: Seirone's Koskenmaa, which has no fortress.
  const start = newGame(base, 1, 'seirone')
  const view = (g: GameState) => provinceEconomyView(g, base, 'koskenmaa', text, 'seirone')!
  const occupied = view(withProvince(start, 'koskenmaa', { occupier: 'aidmir' }))
  expect(occupied.occupied).toBe(`Occupied by ${text.t('country.aidmir.name')}`)
  expect(occupied.produces).toEqual([])
  expect(occupied.siege).toBeNull()
  const besieged = view(withProvince(start, 'koskenmaa', { siege: { country: 'aidmir', days: 3 } }))
  expect(besieged.siege).toBe('Siege 3/10')
  expect(besieged.occupied).toBeNull()
  expect(view(start).occupied).toBeNull()
})

test('reparations, ransom and claims show as gold lines', () => {
  const s = normal(newGame(testRules(), 1))
  const here = s.countries.north!
  const month = {
    ...here.month,
    gold: { ...here.month.gold, claims: fixed(-60), reparations: fixed(12), ransom: fixed(-50) },
  }
  const after = { ...s, countries: { ...s.countries, north: { ...here, month } } }
  const rows = stat(after, 'gold').breakdown!.rows
  expect(rows).toContainEqual({ label: 'Claims', value: '-60.0' })
  expect(rows).toContainEqual({ label: 'Reparations', value: '+12.0' })
  expect(rows).toContainEqual({ label: 'Ransom', value: '-50.0' })
})

test("manpower's tooltip counts a non-core province's people at half and an occupied one's not at all", () => {
  const start = normal(newGame(testRules(), 1))
  const integrateOn = start.day + monthsToDays(testRules(), 14)
  const s = withManpower(
    withProvince(
      withProvince(start, 'b', { conquest: { from: 'south', integrateOn, integration: null } }),
      'a',
      {
        occupier: 'south',
      },
    ),
    testRules(),
  )
  const people = s.provinces.e!.population + Math.floor(s.provinces.b!.population / 2)
  const manpower = stat(s, 'manpower')
  expect(manpower.breakdown!.notes).toContain(
    `5% of ${text.number(people, { decimals: 0 })} people can be drafted`,
  )
  expect(manpower.text).toContain(`/ ${text.number(Math.floor(people / 20), { decimals: 0 })}`)
  expect(manpower.breakdown!.notes).toContain('Provinces not a core count half their people.')
  expect(stat(start, 'manpower').breakdown!.notes).not.toContain(
    'Provinces not a core count half their people.',
  )
})

test('the gold tooltip shows Raids and Pirates', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const l = emptyLedger()
  const month = {
    ...l,
    gold: { ...l.gold, tax: fixed(40), raids: fixed(6), pirates: fixed(-2) },
    food: { ...l.food, farming: fixed(90), raids: fixed(5), pirates: fixed(-3) },
    minerals: { ...l.minerals, mined: fixed(9), pirates: fixed(-1) },
    goods: { ...l.goods, made: fixed(10), pirates: fixed(-1) },
    equipment: { ...l.equipment, workshops: fixed(8), pirates: fixed(-1) },
  }
  const s: GameState = {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: month } },
  }
  const labels = (id: StatView['id']) => stat(s, id).breakdown!.rows.map((r) => r.label)
  expect(labels('gold')).toEqual(['Tax (3 provinces)', 'Raids', 'Pirates'])
  expect(labels('food')).toEqual(['Farming (3 provinces)', 'Raids', 'Pirates'])
  expect(labels('minerals')).toEqual(['Mined', 'Pirates'])
  expect(labels('goods')).toEqual(['Made', 'Pirates'])
  expect(labels('equipment')).toEqual(['Workshops', 'Pirates'])
})

// The base game as Seirone, its buildings and research set by hand.
/** Seirone with no player, so its coal adds no notes: research alone changes its outputs. */
const seirone = (key: string, buildings: string[], finished: string[] = []) => {
  const start = newGame(base, 1)
  const here = start.provinces[key]!
  const built = withWorkingBuildings(start, base, key, [...here.buildings, ...buildings])
  return withFinishedResearch(built, base, 'seirone', finished)
}
const produced = (g: GameState, key: string, id: string) =>
  provinceEconomyView(g, base, key, text, 'seirone')!.produces.find((p) => p.id === id)!

test("a province's food tooltip names the research that raises its farm", () => {
  const g = seirone('torvik', ['farm'], ['crop_rotation_1', 'crop_rotation_2'])
  expect(produced(g, 'torvik', 'food').breakdown!.notes).toContain(
    'Crop Rotation II: Farm efficiency +20%',
  )
  expect(produced(seirone('torvik', ['farm']), 'torvik', 'food').breakdown!.notes).not.toContain(
    'Crop Rotation II: Farm efficiency +20%',
  )
})

test("a province's gold tooltip names the research that raises its tax office", () => {
  const g = seirone('torvik', ['tax_office'], ['bureaucracy_1'])
  expect(produced(g, 'torvik', 'gold').breakdown!.notes).toContain(
    'Bureaucracy I: Tax office efficiency +10%',
  )
})

test('minerals, goods, equipment and luxuries get a research line only when research changes them', () => {
  // Seirone's coal, met in full before a month closes, always shows.
  const plain = seirone('koskenmaa', ['mine', 'workshop', 'artisan_guild'])
  for (const id of ['minerals', 'goods', 'equipment', 'luxuries']) {
    expect(produced(plain, 'koskenmaa', id).breakdown!.notes, id).toEqual(['Coal +10%'])
  }
  const g = seirone(
    'koskenmaa',
    ['mine', 'workshop', 'artisan_guild'],
    ['deep_mining_1', 'workshop_methods_1', 'master_artisans_1'],
  )
  expect(produced(g, 'koskenmaa', 'minerals').breakdown!.notes).toEqual([
    'Coal +10%',
    'Deep Mining I: Mine efficiency +10%',
  ])
  for (const id of ['goods', 'equipment']) {
    expect(produced(g, 'koskenmaa', id).breakdown!.notes, id).toEqual([
      'Coal +10%',
      'Workshop Methods I: Workshop efficiency +10%',
    ])
  }
  expect(produced(g, 'koskenmaa', 'luxuries').breakdown!.notes).toEqual([
    'Coal +10%',
    'Master Artisans I: Artisan guild efficiency +20%',
  ])
})

test("the gold tooltip's month has a Research boost line", () => {
  let g = newGame(base, 1, 'seirone')
  const s = g.countries.seirone!
  g = {
    ...g,
    countries: {
      ...g.countries,
      seirone: { ...s, month: { ...s.month, gold: { ...s.month.gold, research: -fixed(3) } } },
    },
  }
  const gold = topBarView(g, base, 'seirone', text).find((v) => v.id === 'gold')!
  expect(gold.breakdown!.rows.map((r) => r.label)).toContain('Research boost')
})

test("a fortress siege's line names the research that sets its days", () => {
  // Aidmir besieges Seirone's Koskenmaa, given a fortress; Seirone has Fortification I.
  const start = withWorkingBuildings(newGame(base, 1, 'seirone'), base, 'koskenmaa', ['fortress'])
  const view = (g: GameState) => provinceEconomyView(g, base, 'koskenmaa', text, 'seirone')!
  const besieged = withProvince(start, 'koskenmaa', { siege: { country: 'aidmir', days: 3 } })
  expect(view(besieged).siegeResearch).toEqual([])
  const walls = withFinishedResearch(besieged, base, 'seirone', ['fortification_1'])
  expect(view(walls).siege).toBe('Siege 3/69')
  expect(view(walls).siegeResearch).toEqual(['Fortification I: Fortress efficiency +15%'])
  expect(view(start).siegeResearch).toEqual([])
})

test('a fortress only its terrain gives still names its research on the siege line', () => {
  // The base fortress, modded to stand only on Koskenmaa's terrain.
  const terrain = base.provinces.find((p) => p.key === 'koskenmaa')!.terrain
  const modded: GameRules = {
    ...base,
    buildings: base.buildings.map((b) =>
      b.id === 'fortress'
        ? {
            ...b,
            effects: { ...b.effects, fortress: null },
            inTerrain: { [terrain]: { fortress: b.effects.fortress } },
          }
        : b,
    ),
  }
  const start = withWorkingBuildings(newGame(modded, 1, 'seirone'), modded, 'koskenmaa', [
    'fortress',
  ])
  const besieged = withProvince(start, 'koskenmaa', { siege: { country: 'aidmir', days: 3 } })
  const walls = withFinishedResearch(besieged, modded, 'seirone', ['fortification_1'])
  const view = provinceEconomyView(walls, modded, 'koskenmaa', text, 'seirone')!
  expect(view.siege).toBe('Siege 3/69')
  expect(view.siegeResearch).toEqual(['Fortification I: Fortress efficiency +15%'])
})

test('a province with slaves shows them and their labor', () => {
  const v = province(withProvince(normal(newGame(testRules(), 1)), 'b', { slaves: 30_000 }), 'b')!
  expect(v.population.text).toBe('100,000 (Slaves 30,000 · 30%)')
  const food = v.produces.find((p) => p.id === 'food')!.breakdown!
  expect(food.rows.map((r) => r.label)).toContain('Slave labor')
})

test('a province with no slaves shows its population alone', () => {
  const v = province(normal(newGame(testRules(), 1)), 'b')!
  expect(v.population.text).toBe('100,000')
})

test("a Kush province's tooltips show caste rigidity's tax and production", () => {
  // North's rigidity at its start, 60: tax +8%, production +12%.
  const rules = casteRules()
  const v = provinceEconomyView(normal(newGame(rules, 1, 'north')), rules, 'b', text, 'north')!
  const gold = v.produces.find((p) => p.id === 'gold')!.breakdown!
  expect(gold.notes).toContain('Caste rigidity +8%')
  const food = v.produces.find((p) => p.id === 'food')!.breakdown!
  expect(food.rows.map((r) => r.label)).toContain('Caste rigidity')
})

test('goods, minerals, equipment and luxuries name caste rigidity and slave labor', () => {
  // Rigidity 60: production +12%. A tenth of b's people slaves: labor +5%.
  const rules = casteRules()
  const g = withProvince(normal(newGame(rules, 1, 'north')), 'b', { slaves: 10_000 })
  const v = provinceEconomyView(g, rules, 'b', text, 'north')!
  const goods = v.produces.find((p) => p.id === 'goods')!
  expect(goods.breakdown?.notes).toEqual(['Slave labor +5%', 'Caste rigidity +12%'])
})

test("the province panel shows the player's legitimacy in the province's region", () => {
  let g = newGame(base, 1, 'aidmir')
  g = withRegionValue(g, 'aidmir', 'legitimacy', 'aravell', fixed(58))
  const key = base.provinces.find(
    (p) => p.region === 'aravell' && g.provinces[p.key]?.owner === 'aidmir',
  )!.key
  expect(provinceEconomyView(g, base, key, text, 'aidmir')!.meters).toEqual(['Legitimacy 58'])
  // Another country's panel shows none.
  expect(provinceEconomyView(g, base, key, text, 'seirone')!.meters).toEqual([])
})

/** North as Seirone, the player, having burned `burned` of 1 coal last month. */
const burning = (burned: number): { g: GameState; rules: GameRules } => {
  const rules = seironeRules()
  const g = normal(newGame(rules, 1, 'north'))
  const ledger = emptyLedger()
  const lastMonth = {
    ...ledger,
    coal: { ...ledger.coal, burned: -fixed(burned) },
    coalWanted: fixed(1),
  }
  return {
    g: { ...g, countries: { ...g.countries, north: { ...g.countries.north!, lastMonth } } },
    rules,
  }
}

test('outputs and the coal tooltip name coal', () => {
  const notesOf = (burned: number) => {
    const { g, rules } = burning(burned)
    const v = provinceEconomyView(g, rules, 'b', text, 'north')!
    const coal = topBarView(g, rules, 'north', text).find((s) => s.id === 'coal')!
    return { goods: v.produces.find((p) => p.id === 'goods')!.breakdown!.notes, coal }
  }
  const met = notesOf(1)
  expect(met.goods).toContain('Coal +10%')
  expect(met.coal.breakdown!.notes).toContain('Met 100% last month')
  const short = notesOf(0.4)
  expect(short.goods).toContain('Coal shortage -10%')
  expect(short.coal.breakdown!.notes).toContain('Met 40% last month')
  expect(short.coal.breakdown!.notes).toContain(
    'Coal shortage: production -10%, Battle Engines at half attack',
  )
  // The farming steps gain a Coal line.
  const { g, rules } = burning(1)
  const food = provinceEconomyView(g, rules, 'b', text, 'north')!.produces.find(
    (p) => p.id === 'food',
  )!
  expect(food.breakdown!.rows.map((r) => r.label)).toContain('Coal')
})

test("the coal tooltip names coal's army mobility bonus, scaled by the met share", () => {
  const notesOf = (burned: number) => {
    const { g, rules } = burning(burned)
    return topBarView(g, rules, 'north', text).find((s) => s.id === 'coal')!.breakdown!.notes
  }
  expect(notesOf(1)).toContain('Army mobility +10%')
  expect(notesOf(0.4)).toContain('Army mobility +4%')
})

test('the top bar shows coal for a country that burns it', () => {
  const ids = (country: string) =>
    topBarView(newGame(base, 1, country), base, country, text).map((s) => s.id)
  expect(ids('seirone')).toContain('coal')
  expect(ids('aidmir')).not.toContain('coal')
  // Seirone the computer plays burns coal too: the view of it shows it.
  expect(topBarView(newGame(base, 1, 'aidmir'), base, 'seirone', text).map((s) => s.id)).toContain(
    'coal',
  )
})

test("manpower's tooltip names a decision's bonus: Claim the Kush Throne's +10%", () => {
  const g = newGame(base, 1, 'madhyavar')
  const bonused: GameState = {
    ...g,
    factions: {
      ...g.factions,
      madhyavar: { ...g.factions.madhyavar!, bonuses: { manpower: percent(10) } },
    },
  }
  const manpower = topBarView(bonused, base, 'madhyavar', text).find((s) => s.id === 'manpower')!
  expect(manpower.breakdown!.notes).toContain('The Kush kingdoms +10%')
})

test("a colony's tooltips name the bond's production and luxuries; the mainland's don't", () => {
  // North as Leon, the bond at 100: its colony d gets +25% production and +25% luxuries.
  const rules = withColonies()
  const g = withBuildings(
    withMeter(normal(newGame(rules, 1, 'north')), 'north', 'bond', fixed(100)),
    'd',
    ['artisan_guild'],
  )
  const v = provinceEconomyView(g, rules, 'd', text, 'north')!
  const goods = v.produces.find((p) => p.id === 'goods')!
  expect(goods.breakdown?.notes).toEqual(['Bond with Colonies +25%'])
  const luxuries = v.produces.find((p) => p.id === 'luxuries')!
  expect(luxuries.breakdown?.notes).toEqual([
    'Bond with Colonies +25%',
    'Bond with Colonies: luxuries +25%',
  ])
  const food = v.produces.find((p) => p.id === 'food')!.breakdown!
  expect(food.rows.map((r) => r.label)).toContain('Bond with Colonies')
  const mainland = provinceEconomyView(g, rules, 'a', text, 'north')!
  const plain = mainland.produces.find((p) => p.id === 'goods')!
  expect(plain.breakdown?.notes ?? []).not.toContain('Bond with Colonies +25%')
})

test("the manpower tooltip names the bond's share of the colonies' manpower", () => {
  const rules = withColonies()
  const g = withMeter(newGame(rules, 1, 'north'), 'north', 'bond', fixed(62))
  const manpower = topBarView(g, rules, 'north', text).find((s) => s.id === 'manpower')!
  expect(manpower.breakdown!.notes).toContain(
    'Bond with Colonies 62: colonies give 62% of their manpower',
  )
  const plain = topBarView(newGame(testRules(), 1), testRules(), 'north', text)
  expect(plain.find((s) => s.id === 'manpower')!.breakdown!.notes.join()).not.toContain('colonies')
})

test('the gold, food and manpower tooltips show what colonies took', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const l = emptyLedger()
  const month = {
    ...l,
    gold: { ...l.gold, tax: fixed(40), colonies: fixed(-30) },
    food: { ...l.food, farming: fixed(90), colonies: fixed(-10) },
    manpower: { ...l.manpower, refill: fixed(150), colonies: fixed(-1000) },
  }
  const s: GameState = {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: month } },
  }
  const labels = (id: StatView['id']) => stat(s, id).breakdown!.rows.map((r) => r.label)
  expect(labels('gold')).toEqual(['Tax (3 provinces)', 'Colonies'])
  expect(labels('food')).toEqual(['Farming (3 provinces)', 'Colonies'])
  expect(stat(s, 'manpower').breakdown!.rows).toContainEqual({ label: 'Settlers', value: '-1,000' })
})

test('the equipment tooltip shows what events took', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const l = emptyLedger()
  const month = { ...l, equipment: { ...l.equipment, workshops: fixed(8), events: fixed(-10) } }
  const s: GameState = {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: month } },
  }
  expect(stat(s, 'equipment').breakdown!.rows.map((r) => r.label)).toEqual(['Workshops', 'Events'])
})

test("the player's difficulty shows on its production, and Journeyman shows nothing", () => {
  const at = (difficulty: string) => normal(newGame(testRules(), 1, 'north', { difficulty }))
  const view = (difficulty: string, key: string) =>
    provinceEconomyView(at(difficulty), testRules(), key, text, 'north')!
  const food = view('expert', 'a').produces.find((p) => p.id === 'food')!
  expect(food.breakdown!.rows.map((r) => r.label)).toContain('Difficulty')
  const minerals = view('expert', 'b').produces.find((p) => p.id === 'minerals')!
  expect(minerals.breakdown!.notes).toContain('Difficulty -10%')
  const even = view('journeyman', 'a').produces.find((p) => p.id === 'food')!
  expect(even.breakdown!.rows.map((r) => r.label)).not.toContain('Difficulty')
  expect(view('journeyman', 'b').produces.find((p) => p.id === 'minerals')!.breakdown).toBeNull()
})

/** Seirone holding Aidmir's Villeas (150,000 people) as a non-core on the day it may start integrating, with 500 gold. */
function villeas(): GameState {
  const g = cedeProvince(newGame(base, 1, 'seirone'), base, 'villeas', 'seirone')
  const day = g.provinces.villeas!.conquest!.integrateOn
  return setStock({ ...g, day }, 'seirone', 'gold', fixed(500))
}
const coreOf = (g: GameState, player = 'seirone') =>
  provinceEconomyView(g, base, 'villeas', text, player)!.core!
const integrating = (): GameState => {
  const result = applyCommand(villeas(), base, 'seirone', {
    type: 'integrateProvince',
    province: 'villeas',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

test("a non-core's view: penalties, the Integrate cost, or why not", () => {
  const v = coreOf(villeas())
  expect(v.text).toBe('Not a core')
  expect(v.penalties).toEqual([
    'Tax -50%',
    'Half its people count toward manpower',
    'Local stability -10',
    'No recruiting',
  ])
  expect(v.integrate).toEqual({ label: 'Integrate: 97 gold, 19 months', refusal: null })
  expect(v.progress).toBeNull()
  expect(v.cancel).toBeNull()
  const early = { ...villeas(), day: villeas().day - monthsToDays(base, 36) }
  expect(coreOf(early).integrate!.refusal).toBe('Can start in 3 years')
  expect(coreOf(setStock(villeas(), 'seirone', 'gold', fixed(10))).integrate!.refusal).toBe(
    text.t('ui.event.needGold'),
  )
})

test('a running integration shows its progress and pause, and asks before cancelling', () => {
  const g = integrating()
  const conquest = g.provinces.villeas!.conquest!
  const seven = withProvince(g, 'villeas', {
    conquest: {
      ...conquest,
      integration: { ...conquest.integration!, days: monthsToDays(base, 7) },
    },
  })
  const v = coreOf(seven)
  expect(v.integrate).toBeNull()
  expect(v.progress).toBe('Integrating: 7 of 19 months')
  expect(v.paused).toBeNull()
  expect(v.cancel).toEqual({ confirm: 'Cancel integrating Villeas? The 97 gold is not refunded.' })
  expect(coreOf(withProvince(seven, 'villeas', { occupier: 'aidmir' })).paused).toBe(
    'Paused: occupied',
  )
  expect(coreOf(setRevolt(seven, 'villeas')).paused).toBe('Paused: in revolt')
  // Another country's non-core: what it is, without the controls.
  const theirs = coreOf(seven, 'aidmir')
  expect(theirs.text).toBe('Not a core')
  expect([theirs.integrate, theirs.progress, theirs.paused, theirs.cancel]).toEqual([
    null,
    null,
    null,
    null,
  ])
})

test("the non-cores list, most populous first, with each one's status", () => {
  // Seirone holds Villeas (150,000, integrating), Castra Shen (60,000, just taken) and Licinum (40,000, free to start).
  let g = integrating()
  g = cedeProvince(g, base, 'castra_shen', 'seirone')
  g = cedeProvince(g, base, 'licinum', 'seirone')
  const licinum = g.provinces.licinum!.conquest!
  g = withProvince(g, 'licinum', { conquest: { ...licinum, integrateOn: g.day } })
  expect(nonCoresView(g, base, 'seirone', text)).toEqual([
    { key: 'villeas', name: 'Villeas', people: '195,000', status: 'Integrating: 0 of 19 months' },
    { key: 'castra_shen', name: 'Castra Shen', people: '120,000', status: 'Can start in 5 years' },
    { key: 'licinum', name: 'Licinum', people: '80,000', status: 'Can integrate now' },
  ])
  expect(nonCoresView(newGame(base, 1, 'seirone'), base, 'seirone', text)).toEqual([])
})

test('a non-core from a save made before integration shows Integrate, not a crash', () => {
  // Saves from before Phase 15b held `{ from, coresOn }`: no `integration` field at all.
  const g = villeas()
  const { from, integrateOn } = g.provinces.villeas!.conquest!
  const old = withProvince(g, 'villeas', {
    conquest: { from, integrateOn } as unknown as NonNullable<
      GameState['provinces'][string]['conquest']
    >,
  })
  expect(coreOf(old).integrate).toEqual({ label: 'Integrate: 97 gold, 19 months', refusal: null })
  expect(coreOf(old).progress).toBeNull()
})

test('the gold tooltip lists New slaves when a conquest paid for them', () => {
  const g = newGame(testRules(), 1)
  const north = g.countries.north!
  const l = emptyLedger()
  const month = { ...l, gold: { ...l.gold, tax: fixed(40), newSlaves: fixed(20) } }
  const s: GameState = {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: month } },
  }
  expect(stat(s, 'gold').breakdown!.rows.map((r) => r.label)).toEqual([
    'Tax (3 provinces)',
    'New slaves',
  ])
})

// Classes and staffing (Phase 17a).

test('a province view lists each class with its share of people and of tax', () => {
  const rules = withJobs({ tax_office: { elites: 2000 } })
  const slaves = withProvince(normal(newGame(rules, 1)), 'b', { slaves: 25_000 })
  const g = withStaffed(slaves, 'b', ['tax_office'], [{ elites: 2000 }])
  // 75,000 free pay 0.02 each and 25,000 slaves 0.016: 1,500 and 400 of 1,900.
  // No month has closed: everyone is fed and no one has luxuries yet.
  const mood = { happy: 0, content: 100, unhappy: 0 }
  expect(provinceEconomyView(g, rules, 'b', text, 'north')!.classes).toEqual([
    { id: 'slaves', name: 'Slaves', people: '25,000', populationShare: '25', taxShare: '21', mood },
    { id: 'serfs', name: 'Serfs', people: '70,750', populationShare: '71', taxShare: '74', mood },
    {
      id: 'lowWage',
      name: 'Low-wage workers',
      people: '0',
      populationShare: '0',
      taxShare: '0',
      mood,
    },
    { id: 'middle', name: 'Middle class', people: '0', populationShare: '0', taxShare: '0', mood },
    { id: 'elites', name: 'Elites', people: '2,000', populationShare: '2', taxShare: '2', mood },
    { id: 'nobles', name: 'Nobles', people: '2,250', populationShare: '2', taxShare: '2', mood },
  ])
  // A province without slaves leaves them out.
  const free = province(normal(newGame(testRules(), 1)), 'b')!
  expect(free.classes.map((c) => c.id)).toEqual(['serfs', 'lowWage', 'middle', 'elites', 'nobles'])
})

test('a building shows its staff and jobs', () => {
  const rules = withJobs({ mine: { lowWage: 10_000 } })
  // Slaves on its staff fill its low-wage jobs too.
  const staff = [{ lowWage: 5000, slaves: 2500 }]
  const g = withStaffed(normal(newGame(rules, 1)), 'b', ['mine', 'farm'], staff)
  const v = provinceEconomyView(g, rules, 'b', text, 'north')!
  expect(v.buildings.names).toEqual(['Mine', 'Farm'])
  // The test world's farm has no jobs: nothing to show.
  expect(v.buildings.staffing).toEqual(['7,500 / 10,000 jobs', null])
})

test("the country's classes add up its provinces' people and tax", () => {
  const rules = testRules()
  const g = normal(newGame(rules, 1))
  const rows = countryClassesView(g, rules, 'north', text)
  expect(rows.map((r) => r.id)).toEqual(['serfs', 'lowWage', 'middle', 'elites', 'nobles'])
  const owned = Object.entries(g.provinces).filter(([, p]) => p.owner === 'north')
  const nobles = owned.reduce((sum, [, p]) => sum + classesOf(rules, p).nobles, 0)
  expect(rows.find((r) => r.id === 'nobles')!.people).toBe(text.number(nobles, { decimals: 0 }))
  // Every class pays 0.02 in the test world: each class's share of a province's tax is its share of the free.
  const tax = owned.reduce((sum, [key, p]) => {
    const free = p.population - p.slaves
    return sum + (provinceOutput(g, rules, key).tax * 30 * classesOf(rules, p).nobles) / free
  }, 0)
  expect(rows.find((r) => r.id === 'nobles')!.tax).toBe(
    text.number(toNumber(Math.round(tax)), { decimals: 1 }),
  )
})

// Needs, moods and markets (Phase 17b).

/** North's last month: food met, no goods wanted, 60% of its luxuries met. */
function luxuriesMet(g: GameState): GameState {
  const l = emptyLedger()
  return withLastMonth(g, 'north', { ...l, luxuriesWanted: fixed(10), luxuriesMade: fixed(6) })
}

test("a province's classes show their mood", () => {
  const v = province(luxuriesMet(normal(newGame(testRules(), 1))), 'b')!
  const mood = (id: string) => v.classes.find((c) => c.id === id)!.mood
  // Nobles want luxuries, so 60% of them are happy; serfs want none and are content.
  expect(mood('nobles')).toEqual({ happy: 60, content: 40, unhappy: 0 })
  expect(mood('serfs')).toEqual({ happy: 0, content: 100, unhappy: 0 })
})

test("a famine's unhappiness shows in every class's mood", () => {
  const l = emptyLedger()
  // Half the food wanted went unmet: 5 eaten, 5 short.
  const g = withLastMonth(normal(newGame(testRules(), 1)), 'north', {
    ...l,
    food: { ...l.food, eaten: fixed(-5) },
    foodUnmet: fixed(5),
  })
  const v = province(g, 'b')!
  expect(v.classes.find((c) => c.id === 'serfs')!.mood).toEqual({
    happy: 0,
    content: 50,
    unhappy: 50,
  })
})

test('unowned land shows no mood', () => {
  const g = cedeProvince(normal(newGame(testRules(), 1)), testRules(), 'b', null)
  expect(province(g, 'b')!.classes.every((c) => c.mood === null)).toBe(true)
})

test('a province shows its needs met', () => {
  expect(province(luxuriesMet(normal(newGame(testRules(), 1))), 'b')!.needs).toEqual({
    goods: 100,
    luxuries: 60,
  })
})

test("the goods breakdown has a People's needs line", () => {
  const l = emptyLedger()
  const g = withLastMonth(normal(newGame(testRules(), 1)), 'north', {
    ...l,
    goods: { ...l.goods, made: fixed(10), needs: fixed(-4) },
  })
  expect(stat(g, 'goods').breakdown!.rows).toContainEqual({
    label: "People's needs",
    value: fmtSigned(fixed(-4), 1),
  })
})

test('the gold breakdown has a Markets line', () => {
  const l = emptyLedger()
  const g = withLastMonth(normal(newGame(testRules(), 1)), 'north', {
    ...l,
    gold: { ...l.gold, tax: fixed(40), markets: fixed(6) },
  })
  expect(stat(g, 'gold').breakdown!.rows.map((r) => r.label)).toEqual([
    'Tax (3 provinces)',
    'Markets',
  ])
})

test("the luxuries breakdown calls demand the people's needs", () => {
  const g = luxuriesMet(normal(newGame(testRules(), 1)))
  const rows = stat(g, 'luxuries').breakdown!.rows
  expect(rows.at(-1)!.label).toBe("People's needs")
})

test("each building in the player's province offers Demolish, its pop-up saying where its people go", () => {
  const rules = withJobs({
    workshop: { middle: 1000 },
    artisan_guild: { middle: 1000 },
    tax_office: { middle: 500 },
    farm: { lowWage: 1000 },
    mine: { lowWage: 1000 },
  })
  const g = withStaffed(
    normal(newGame(rules, 1, 'north')),
    'a',
    ['royal_palace', 'tax_office', 'artisan_guild', 'workshop'],
    [{}, { middle: 200 }, { middle: 900 }, { middle: 1000 }],
  )
  const name = textProvinceName(text)('a')
  const demolish = provinceEconomyView(g, rules, 'a', text, 'north')!.buildings.demolish
  expect(demolish[3]!.command).toEqual({
    type: 'demolish',
    province: 'a',
    index: 3,
    building: 'workshop',
  })
  expect(demolish[3]!.confirm).toBe(
    `Demolish the Workshop in ${name}? It is free, and nothing is refunded. 400 workers move to other jobs here; 600 become serfs.`,
  )
  expect(demolish[3]!.unavailable).toBeNull()
  // A building with no workers says only the first sentence.
  expect(demolish[0]!.confirm).toBe(
    `Demolish the Royal palace in ${name}? It is free, and nothing is refunded.`,
  )
  // Slaves left without work are told apart.
  let slaved: GameState = {
    ...g,
    provinces: { ...g.provinces, b: { ...g.provinces.b!, slaves: 300 } },
  }
  slaved = withStaffed(slaved, 'b', ['farm', 'mine'], [{ lowWage: 1000 }, { slaves: 300 }])
  expect(
    provinceEconomyView(slaved, rules, 'b', text, 'north')!.buildings.demolish[1]!.confirm,
  ).toBe(
    `Demolish the Mine in ${textProvinceName(text)('b')}? It is free, and nothing is refunded. 300 slaves are left without work.`,
  )
  // In south's province there is nothing to demolish; in revolt, it says why.
  expect(provinceEconomyView(g, rules, 'c', text, 'north')!.buildings.demolish).toEqual([null])
  const revolt = provinceEconomyView(setRevolt(g, 'a'), rules, 'a', text, 'north')!
  expect(revolt.buildings.demolish.map((d) => d!.unavailable)).toEqual(
    Array(4).fill(text.t('ui.build.inRevolt')),
  )
})

test("the Demolish pop-up's sentence is put together by the language's text, not by code", async () => {
  const loaded = await loadBaseContentWith({
    'localization/xx/ui.yaml': [
      'language:',
      '  name: Test',
      'ui:',
      '  demolish:',
      "    separator: ' / '",
      "    details: '{question} [{clauses}]'",
      '',
    ].join('\n'),
  })
  const xx = contentInLanguage(loaded, 'xx').text
  const rules = withJobs({ workshop: { middle: 1000 }, tax_office: { middle: 500 } })
  const g = withStaffed(
    normal(newGame(rules, 1, 'north')),
    'a',
    ['royal_palace', 'tax_office', 'workshop'],
    [{}, { middle: 200 }, { middle: 1000 }],
  )
  const confirm = provinceEconomyView(g, rules, 'a', xx, 'north')!.buildings.demolish[2]!.confirm
  expect(confirm).toMatch(
    /\? It is free, and nothing is refunded\. \[300 workers move to other jobs here \/ 700 become serfs\]$/,
  )
})

/** North with two knights (15 equipment a month each) and `lastMonth` edited by `edit`, if given. */
function knighted(edit?: (l: ReturnType<typeof emptyLedger>) => ReturnType<typeof emptyLedger>) {
  const g = addArmy(newGame(testRules(), 1), testRules(), 'army-1', 'north', 'a', [
    'knight',
    'knight',
  ])
  if (!edit) return g
  const north = g.countries.north!
  return {
    ...g,
    countries: { ...g.countries, north: { ...north, lastMonth: edit(emptyLedger()) } },
  }
}

test('the equipment tooltip shows upkeep a month and the share met', () => {
  const notes = stat(knighted(), 'equipment').breakdown!.notes
  expect(notes).toContain('Upkeep 30 a month')
  expect(notes).toContain('Met 100% last month')
  expect(notes.some((n) => n.startsWith('Equipment shortage'))).toBe(false)
})

test("the equipment tooltip names a shortage's strength", () => {
  // 18 of 30 taken: 60% met, so equipped regiments fight at 100% − 50% × 40% = 80%.
  const g = knighted((l) => ({
    ...l,
    equipmentWanted: fixed(30),
    equipment: { ...l.equipment, upkeep: -fixed(18) },
  }))
  const notes = stat(g, 'equipment').breakdown!.notes
  expect(notes).toContain('Met 60% last month')
  expect(notes).toContain('Equipment shortage: equipped regiments at 80%')
})

test("the ledger shows equipment upkeep and guilds' minerals", () => {
  const g = knighted((l) => ({
    ...l,
    minerals: { ...l.minerals, mined: fixed(20), guilds: -fixed(5) },
    equipment: { ...l.equipment, workshops: fixed(40), upkeep: -fixed(30) },
    equipmentWanted: fixed(30),
  }))
  const labels = (id: StatView['id']) => stat(g, id).breakdown!.rows.map((r) => r.label)
  expect(labels('equipment')).toEqual(['Workshops', 'Upkeep'])
  expect(labels('minerals')).toEqual(['Mined', 'Artisan guilds'])
})

test("a province's luxuries include its guilds' extra at the country's share", () => {
  const r = testRules()
  const g = withWorkingBuildings(normal(newGame(r, 1)), r, 'b', ['artisan_guild'])
  const at = (share: number) => {
    const north = { ...g.countries.north!, guildShare: percent(share) }
    const s = { ...g, countries: { ...g.countries, north } }
    return province(s, 'b')!.produces.find((p) => p.id === 'luxuries')!.text
  }
  const o = provinceOutput(g, r, 'b')
  expect(o.guild.luxuries).toBeGreaterThan(0)
  const month = (perDay: number) =>
    text.number(toNumber(perDay * 30), { decimals: 1, signed: true })
  expect(at(100)).toBe(month(o.luxuries + o.guild.luxuries))
  expect(at(50)).toBe(month(o.luxuries + o.guild.luxuries / 2))
  expect(at(0)).toBe(month(o.luxuries))
})

test("a province's own luxury, and what its guild makes of it", () => {
  const spicy = withRules((r) => {
    r.provinces.find((p) => p.key === 'a')!.luxury = 'spices'
  })
  const view = (g: GameState, key = 'a', player = 'north') =>
    provinceEconomyView(g, spicy, key, text, player)!.luxury
  const g = normal(newGame(spicy, 1, 'north'))
  expect(view(g)).toEqual({
    text: 'Luxury: Spices',
    guild: 'A guild here would make 15 a day',
  })
  const working = withWorkingBuildings(g, spicy, 'a', ['royal_palace', 'artisan_guild'])
  expect(view(working)).toEqual({ text: 'Luxury: Spices', guild: 'Its guild makes 15.0 a day' })
  // In revolt it makes nothing.
  expect(view(setRevolt(working, 'a'))!.guild).toBe('Its guild makes 0.0 a day')
  expect(view(g, 'b')).toBeNull()
})

test('the luxuries tooltip tells rare from plain, made and bought, and names the kinds that count for variety', () => {
  const g = normal(newGame(base, 1, 'mercia'))
  const month = {
    ...emptyLedger(),
    days: 30,
    luxuriesMade: fixed(500),
    luxuriesOwn: fixed(450),
    luxuriesBought: fixed(100),
    // 60 of them rare, each counting 1.5.
    luxuriesWorth: fixed(130),
    luxuriesSold: fixed(80),
    luxuriesWanted: fixed(700),
    luxuryKinds: ['silk', 'silver'],
  }
  const breakdown = (m: Ledger) =>
    topBarView(withLastMonth(g, 'mercia', m), base, 'mercia', text).find(
      (s) => s.id === 'luxuries',
    )!.breakdown!
  expect(breakdown(month).rows).toEqual([
    { label: 'Our own kinds made', value: '450.0' },
    { label: 'Plain ones made', value: '50.0' },
    { label: 'Rare ones bought (count 1.5x)', value: '60.0' },
    { label: 'Others bought', value: '40.0' },
    { label: 'Sold abroad', value: '-80.0' },
    { label: "People's needs", value: '700.0' },
  ])
  expect(breakdown(month).notes).toEqual(['Counted for variety: Silk, Silver'])
  // Rows with nothing in them are left out, but what we make shows.
  const plain = { ...emptyLedger(), days: 30, luxuriesWanted: fixed(700) }
  expect(breakdown(plain).rows.map((r) => r.label)).toEqual(['Plain ones made', "People's needs"])
  expect(breakdown(plain).notes).toEqual([])
})
