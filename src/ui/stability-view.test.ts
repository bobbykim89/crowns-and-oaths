import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { crown, emptyLedger, fixed, monthsToDays, newGame, percent, startGreatRevolt } from '../sim'
import {
  normal,
  onlyArmies,
  revoltRules,
  runDays,
  setRevolt,
  setStability,
  setStock,
  setTaxLevel,
  testRules,
  withAdvisor,
  withModifier,
  withRulerTrait,
  editDynasty,
  withFinishedResearch,
  withLastMonth,
  withNeeds,
  withStaffed,
  withProvince,
  withFaction,
  REGIONAL_METER,
  withRegionValue,
} from '../sim/test-rules'
import {
  governmentView,
  provinceStabilityView,
  stabilityShades,
  stabilityView,
} from './stability-view'

const { rules: base, text } = await loadBaseContent()
const g = () => normal(newGame(testRules(), 1))
const name = (key: string) => key.toUpperCase()

test('before a month ends, stability shows 50 and where it is heading', () => {
  const v = stabilityView(g(), testRules(), 'north', text)
  expect(v.text).toBe('Stability 50')
  expect(v.change).toBeNull()
  expect(v.direction).toBe('none')
  expect(v.breakdown.title).toBe('Stability')
  expect(v.breakdown.rows).toEqual([])
  expect(v.breakdown.notes).toContain('Heading to 50')
  expect(v.breakdown.notes).toContain('Tax level (Moderate) 0')
  expect(v.breakdown.notes.at(-1)).toBe('No month has ended yet.')
  expect(v.breakdown.article).toBe('stability')
})

test('after a month at very high tax, it shows 48 -2 and why', () => {
  const v = stabilityView(
    runDays(setTaxLevel(g(), 'north', 'very_high'), 31),
    testRules(),
    'north',
    text,
  )
  expect(v.text).toBe('Stability 48 -2')
  expect(v.change).toBe('-2')
  expect(v.direction).toBe('down')
  expect(v.breakdown.title).toBe('Stability · -2 last month')
  expect(v.breakdown.rows).toEqual([{ label: 'Moved toward target', value: '-2' }])
  expect(v.breakdown.notes).toEqual([
    'Heading to 30',
    'Base 50',
    'Tax level (Very high) -20',
    'Happy people (0% of those who can be): 0',
  ])
})

test('the rows add up to the change with a food shortage and a negative treasury', () => {
  let s = setStock(setStock(g(), 'south', 'food', 0), 'south', 'gold', -1_000_000_000)
  s = runDays(s, 31)
  const v = stabilityView(s, testRules(), 'south', text)
  // A famine lowers the target; stability walks toward it, with no push of its own.
  expect(v.text).toBe('Stability 48 -2')
  expect(v.breakdown.rows).toEqual([{ label: 'Moved toward target', value: '-2' }])
  expect(v.breakdown.notes).toContain('Negative treasury -10')
})

test('the Government view presses the current tax level and lists revolts', () => {
  const s = setRevolt(setTaxLevel(g(), 'north', 'high'), 'b')
  const v = governmentView(s, testRules(), 'north', text, name)
  expect(v.taxLevels.map((l) => [l.id, l.name, l.pressed])).toEqual([
    ['very_low', 'Very low', false],
    ['low', 'Low', false],
    ['moderate', 'Moderate', false],
    ['high', 'High', true],
    ['very_high', 'Very high', false],
  ])
  expect(v.taxLevels[3]!.tooltip).toBe('High: tax +20%, stability target -10')
  expect(v.taxNote).toBe('High: tax +20%, stability target -10')
  expect(v.revolts).toEqual([{ key: 'b', name: 'B' }])
  expect(v.stability.text).toBe('Stability 50')
  expect(governmentView(g(), testRules(), 'north', text, name).revolts).toEqual([])
})

test('the Government view lists a great revolt with its provinces, rebels and months left', () => {
  const rules = revoltRules()
  let s = onlyArmies(normal(newGame(rules, 1, 'north')), [])
  s = startGreatRevolt(s, rules, 'north', 'uprising', ['b', 'e'])
  s = { ...s, day: s.day + monthsToDays(rules, 2) }
  const named = {
    ...text,
    t: (key: string, vars?: Record<string, string | number>) =>
      key === 'greatRevolt.uprising.name' ? 'The Uprising' : text.t(key, vars),
  }
  expect(governmentView(s, rules, 'north', named, name).greatRevolts).toEqual([
    'The Uprising in B, E: rebels ×20; breaks away in 4 months unless beaten',
  ])
  s = { ...s, day: s.day + monthsToDays(rules, 3) + 1 }
  expect(governmentView(s, rules, 'north', named, name).greatRevolts).toEqual([
    'The Uprising in B, E: rebels ×20; breaks away in 1 month unless beaten',
  ])
  expect(governmentView(g(), testRules(), 'north', text, name).greatRevolts).toEqual([])
})

test('shades follow local stability and revolts, by map province ID', () => {
  // The map's IDs for the test rules' keys: a 1, b 2, e 3, c 4, d 5.
  const ids = new Map([
    ['a', 1],
    ['b', 2],
    ['e', 3],
    ['c', 4],
    ['d', 5],
  ])
  const s = setRevolt(setStability(g(), 'north', 40_000_000), 'b')
  const shades = stabilityShades(s, testRules(), ids)
  expect(shades.get(1)).toEqual({ local: 40, revolt: false })
  expect(shades.get(2)).toEqual({ local: 40, revolt: true })
  expect(shades.get(4)).toEqual({ local: 50, revolt: false })
  expect(shades.has(5)).toBe(false) // unowned
})

test('after a month has ended, switching the tax level moves where it is heading at once', () => {
  const feb1 = runDays(g(), 31)
  const v = stabilityView(setTaxLevel(feb1, 'north', 'very_high'), testRules(), 'north', text)
  expect(v.breakdown.notes).toContain('Heading to 30')
  expect(v.breakdown.notes).toContain('Tax level (Very high) -20')
  // Half of February (28 days) at Moderate, then Very high for the rest: -10.
  const mid = setTaxLevel(runDays(feb1, 14), 'north', 'very_high')
  expect(stabilityView(mid, testRules(), 'north', text).breakdown.notes).toContain('Heading to 40')
})

test('hiring a chief of interior moves Heading to at once', () => {
  const v = stabilityView(withAdvisor(g(), 'north', 'interior', 3), testRules(), 'north', text)
  expect(v.breakdown.notes).toContain('Heading to 56')
  expect(v.breakdown.notes).toContain('Chief of interior +6')
  expect(stabilityView(g(), testRules(), 'north', text).breakdown.notes.join()).not.toContain(
    'Chief of interior',
  )
})

const festival = (s: ReturnType<typeof g>, months: number) =>
  withModifier(s, 'north', {
    from: 'decision',
    source: 'royal_festival',
    kind: 'stabilityTarget',
    amount: fixed(10),
    province: null,
    until: s.day + monthsToDays(testRules(), months),
  })

/** `country` with this month's event pushes so far. */
const pushed = (s: ReturnType<typeof g>, country: string, points: number) => {
  const here = s.countries[country]!
  return {
    ...s,
    countries: {
      ...s.countries,
      [country]: { ...here, month: { ...here.month, stabilityEvents: fixed(points) } },
    },
  }
}

test('the stability tooltip lists each stabilityTarget modifier with its months left', () => {
  const v = stabilityView(festival(g(), 8), testRules(), 'north', text)
  expect(v.breakdown.notes).toContain('Heading to 60')
  expect(v.breakdown.notes).toContain('Hold a royal festival +10 · 8 months left')
})

test("the month's event pushes show before the 1st", () => {
  const v = stabilityView(pushed(g(), 'north', -5), testRules(), 'north', text)
  expect(v.breakdown.notes).toContain('Events -5 on the 1st')
  expect(stabilityView(g(), testRules(), 'north', text).breakdown.notes.join()).not.toContain(
    'Events',
  )
})

test("last month's event pushes are a row of their own", () => {
  const v = stabilityView(runDays(pushed(g(), 'north', 3), 31), testRules(), 'north', text)
  expect(v.breakdown.rows).toContainEqual({ label: 'Events', value: '+3' })
})

test('the province stability tooltip names a revolt modifier', () => {
  const start = g()
  const s = withModifier(start, 'north', {
    from: 'event',
    source: 'peasant_unrest',
    kind: 'localStability',
    amount: fixed(-20),
    province: 'a',
    until: start.day + monthsToDays(testRules(), 6),
  })
  const v = provinceStabilityView(s, testRules(), 'a', text)!
  expect(v.text).toBe('30')
  expect(v.breakdown.rows).toEqual([
    { label: 'National', value: '50' },
    { label: 'Events', value: '-20' },
  ])
  expect(v.breakdown.notes).toEqual(['Peasant unrest -20 · 6 months left'])
})

test('a festival that ends before the next 1st neither moves Heading to nor shows', () => {
  // Ends on 6 January: gone at the 1 February close.
  const s = withModifier(g(), 'north', {
    from: 'decision',
    source: 'royal_festival',
    kind: 'stabilityTarget',
    amount: fixed(10),
    province: null,
    until: g().day + 5,
  })
  const v = stabilityView(s, testRules(), 'north', text)
  expect(v.breakdown.notes).toContain('Heading to 50')
  expect(v.breakdown.notes.join()).not.toContain('royal festival')
})

test('a modifier past its end day but not yet removed reads 1 month left, never 0', () => {
  const start = runDays(g(), 10)
  const s = withModifier(start, 'north', {
    from: 'event',
    source: 'peasant_unrest',
    kind: 'localStability',
    amount: fixed(-20),
    province: 'a',
    until: start.day - 5,
  })
  expect(provinceStabilityView(s, testRules(), 'a', text)!.breakdown.notes).toEqual([
    'Peasant unrest -20 · 1 month left',
  ])
})

test("the stability tooltip names the ruler's trait as a cause, or the regency", () => {
  const pious = stabilityView(withRulerTrait(g(), 'north', 'pious'), testRules(), 'north', text)
  expect(pious.breakdown.notes).toContain('Ruler: Pious +10')
  expect(pious.breakdown.notes).toContain('Heading to 60')
  // North's queen starts Reserved, whose effects come later: no line.
  expect(stabilityView(g(), testRules(), 'north', text).breakdown.notes.join()).not.toContain(
    'Ruler',
  )
  const young = editDynasty(g(), 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, born: g().day - 10 * 365, trait: 'pious' },
  }))
  const regency = stabilityView(young, testRules(), 'north', text)
  expect(regency.breakdown.notes).toContain('Regency -5')
  expect(regency.breakdown.notes.join()).not.toContain('Pious')
})

test('the crisis modifier is named in the stability tooltip', () => {
  const childless = editDynasty(g(), 'north', (d) => ({ ...d, children: [] }))
  const s = crown(childless, testRules(), 'north', 'died')
  expect(stabilityView(s, testRules(), 'north', text).breakdown.notes).toContain(
    'Succession crisis -20 · 24 months left',
  )
})

test('the local stability tooltip names Policing', () => {
  const start = newGame(base, 1, 'seirone')
  const built = withProvince(start, 'torvik', {
    buildings: [...start.provinces.torvik!.buildings, 'patrol_office'],
  })
  const s = withFinishedResearch(built, base, 'seirone', ['policing_1'])
  expect(provinceStabilityView(s, base, 'torvik', text)!.breakdown.notes).toContain(
    'Policing I: Patrol office efficiency +10%',
  )
})

test("the Balance of Power's band is a line of Heading to", () => {
  const notes = stabilityView(newGame(base, 1, 'muberk'), base, 'muberk', text).breakdown.notes
  expect(notes).toContain('Balance of Power +5')
  const leon = stabilityView(newGame(base, 1, 'leon'), base, 'leon', text).breakdown.notes
  expect(leon.join()).not.toContain('Balance of Power')
})

test("Aidmir's slave share shows as its own cause", () => {
  const r = withFaction(testRules(), 'north', 'masters', [])
  const rules = {
    ...r,
    factions: {
      ...r.factions,
      slaves: {
        ...r.factions.slaves,
        factions: ['masters'],
        stability: [
          { faction: 'masters', above: percent(30), step: percent(5), points: fixed(-1) },
        ],
      },
    },
  }
  let s = g()
  for (const key of ['a', 'b', 'e']) {
    s = withProvince(s, key, { slaves: s.provinces[key]!.population / 2 })
  }
  expect(stabilityView(s, rules, 'north', text).breakdown!.notes).toContain('Slaves -4')
})

test("a province's stability tooltip names the legitimacy that adds to its revolt risk", () => {
  const legit = withFaction(base, 'aidmir', 'aidmir', [
    {
      ...REGIONAL_METER,
      id: 'legitimacy',
      regional: { except: ['aidmir'], starts: {}, regained: fixed(30) },
    },
  ])
  const g = newGame(legit, 1, 'aidmir')
  const at = (value: number) =>
    provinceStabilityView(
      withRegionValue(g, 'aidmir', 'legitimacy', 'aravell', fixed(value)),
      legit,
      'villeas',
      text,
    )!
  expect(at(12).breakdown.notes).toContain('Legitimacy 12: revolt risk +4%')
  expect(at(60).breakdown.notes.some((n) => n.startsWith('Legitimacy'))).toBe(false)
  // The risk line counts it: 4 points more a month.
  const chance = (risk: string | null) => Number(/([\d.]+)%/.exec(risk ?? '')?.[1] ?? 0)
  expect(chance(at(12).risk) - chance(at(60).risk)).toBeCloseTo(4)
})

// Contentment (Phase 17b).

test('the stability breakdown names happy and unhappy people', () => {
  const l = emptyLedger()
  // Half the food wanted went unmet; 60% of the luxuries wanted were had.
  const s = withLastMonth(g(), 'north', {
    ...l,
    food: { ...l.food, eaten: fixed(-5) },
    foodUnmet: fixed(5),
    luxuriesWanted: fixed(10),
    luxuriesMade: fixed(6),
  })
  const notes = stabilityView(s, testRules(), 'north', text).breakdown.notes
  // Happy is held to the half that's fed: 50% of those who can be, +5; unhappy 50% of all, -10.
  expect(notes).toContain('Happy people (50% of those who can be): +5')
  expect(notes).toContain('Unhappy people (50%): -10')
  expect(notes.some((n) => n.startsWith('Luxuries'))).toBe(false)
})

test('no food row is left', () => {
  let s = setStock(g(), 'south', 'food', 0)
  s = runDays(s, 31)
  const labels = stabilityView(s, testRules(), 'south', text).breakdown.rows.map((r) => r.label)
  expect(labels).not.toContain('Food shortage')
})

test("a province's breakdown shows its contentment against the country's", () => {
  const rules = withNeeds({}, { middle: 0.1, elites: 0.2, nobles: 0.33 })
  const l = emptyLedger()
  // Province b's market claims its luxuries first: b is fully served, the rest of north a quarter.
  let s = withStaffed(normal(newGame(rules, 1)), 'b', ['market'], [{ middle: 2000 }])
  s = withLastMonth(s, 'north', {
    ...l,
    luxuriesWanted: fixed(10),
    luxuriesMade: fixed(4),
    needs: { ...l.needs, luxuriesFirstWanted: fixed(2) },
  })
  const v = provinceStabilityView(s, rules, 'b', text)!
  const row = v.breakdown.rows.find((r) => r.label === 'Contentment here against the country')
  expect(row).toBeDefined()
  expect(Number(row!.value)).toBeGreaterThan(0)
  // The rows add up to the local stability shown: contentment isn't taken for a cap.
  expect(v.breakdown.rows.map((r) => r.label)).not.toContain('Kept within 0-100')
  const sum = v.breakdown.rows.reduce((total, r) => total + Number(r.value), 0)
  expect(sum).toBe(Number(v.text))
})
