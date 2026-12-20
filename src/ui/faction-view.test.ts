import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  applyEffects,
  decisionProblems,
  fixed,
  isFederation,
  unitGateProblem,
  yearlyDay,
  monthsToDays,
  newGame,
  NO_TARGETS,
  percent,
  type GameRules,
  type GameState,
  type MeterRules,
} from '../sim'
import {
  addArmy,
  onlyArmies,
  REGIONAL_METER,
  withFaction,
  withMeter,
  withRegionValue,
} from '../sim/test-rules'
import { factionStatText } from './faction-text'
import { factionView, legitimacyShades, topBarMeter } from './faction-view'

const { rules, text } = await loadBaseContent()

/** Muberk played, the court quarrel's Emperor option taken, then the Balance set to `value`. */
function muberkAt(value: number): GameState {
  const g = newGame(rules, 1, 'muberk')
  const option = rules.events.events
    .find((e) => e.id === 'muberk_court_quarrel')!
    .options.find((o) => o.id === 'back_emperor')!
  const backed = applyEffects(g, rules, 'muberk', NO_TARGETS, option.effects, {
    from: 'event',
    id: 'muberk_court_quarrel',
  }).state
  const lean = backed.factions.muberk!.meters.balanceOfPower!.lean
  return withMeter(backed, 'muberk', 'balanceOfPower', fixed(value), lean)
}

test("the Faction view shows Muberk's Balance: value, band, effects and what moves it", () => {
  const v = factionView(muberkAt(72.5), rules, 'muberk', text)!
  expect(v.meters).toHaveLength(1)
  const [balance] = v.meters
  expect(balance!.name).toBe('Balance of Power')
  expect(balance!.value).toBe('72.5')
  expect(balance!.change).toBe('+0.5')
  expect(balance!.band).toBe('Emperor strong')
  expect(balance!.effects).toEqual([
    factionStatText(text, rules, 'stability.target', fixed(-2.5)),
    factionStatText(text, rules, 'army.attack', percent(10)),
    factionStatText(text, rules, 'army.defense', percent(10)),
  ])
  expect(balance!.causes).toEqual(['A quarrel at court (lean) +0.5'])
  // Each band's share of the whole range, the same range the mark is placed on.
  expect(balance!.scale).toEqual([
    { from: 0, name: 'Patriarch supreme', share: 0.15, current: false },
    { from: 15, name: 'Patriarch strong', share: 0.25, current: false },
    { from: 40, name: 'Balanced', share: 0.2, current: false },
    { from: 60, name: 'Emperor strong', share: 0.25, current: true },
    { from: 85, name: 'Emperor supreme', share: 0.15, current: false },
  ])
  expect(balance!.position).toBeCloseTo(0.725)
  expect(v.decisions.map((d) => d.id)).toEqual(['restore_the_empire'])
})

test("Mercia's decisions are listed with what stops them", () => {
  const g = newGame(rules, 1, 'mercia')
  const v = factionView(g, rules, 'mercia', text)!
  expect(v.meters.map((m) => [m.name, m.value, m.band])).toEqual([
    ['Merchant Council', '55', 'Council steady'],
  ])
  expect(v.meters[0]!.causes).toEqual(['Drift +0.2'])
  expect(v.decisions.map((d) => d.id)).toEqual(['royal_prerogative', 'crowns_ambition'])
  // The Council is at 55: the Crown's Ambition needs it below 50.
  expect(v.decisions.find((d) => d.id === 'crowns_ambition')!.disabled).not.toBe(null)
  // 1 to 100: the mark at 75 sits inside the lit band, which starts at (70 - 1) / 99 of the way.
  const council = factionView(
    withMeter(g, 'mercia', 'councilPower', fixed(75)),
    rules,
    'mercia',
    text,
  )!.meters[0]!
  const lit = council.scale.findIndex((b) => b.current)
  const start = council.scale.slice(0, lit).reduce((sum, b) => sum + b.share, 0)
  expect(council.scale[lit]!.name).toBe('Council dominant')
  expect(council.position).toBeGreaterThan(start)
  expect(council.position).toBeLessThan(start + council.scale[lit]!.share)
  expect(council.scale.reduce((sum, b) => sum + b.share, 0)).toBeCloseTo(1)
})

test('a country whose faction has no meters has no top-bar meter, and a Faction view only for its heritage', () => {
  // Federation minors: their faction has no meters. Dagoria has a heritage, Ipiron none.
  const g = newGame(rules, 1, 'dagoria')
  expect(factionView(g, rules, 'dagoria', text)).toMatchObject({
    meters: [],
    heritage: { name: 'Nomadic Tribes' },
  })
  expect(topBarMeter(g, rules, 'dagoria', text)).toBe(null)
  expect(factionView(newGame(rules, 1, 'ipiron'), rules, 'ipiron', text)).toBe(null)
})

test("the top bar shows the first meter, its month's change, and a tooltip of causes and effects", () => {
  const stat = topBarMeter(muberkAt(50), rules, 'muberk', text)!
  expect(stat.text).toBe('Balance of Power 50 (+0.5)')
  expect(stat.change).toBe('+0.5')
  expect(stat.direction).toBe('up')
  expect(stat.greyed).toBe(false)
  expect(stat.breakdown!.title).toBe('Balance of Power 50: Balanced')
  expect(stat.breakdown!.rows).toEqual([{ label: 'A quarrel at court (lean)', value: '+0.5' }])
  expect(stat.breakdown!.notes).toEqual([
    factionStatText(text, rules, 'stability.target', fixed(5)),
    factionStatText(text, rules, 'army.attack', percent(5)),
    factionStatText(text, rules, 'army.defense', percent(5)),
  ])
  expect(stat.breakdown!.article).toBe('faction-meters')
})

/** Aidmir with a regional Legitimacy shaped like the test meter: every region but aidmir, Eccitia at 55. */
const LEGITIMACY: MeterRules = {
  ...REGIONAL_METER,
  id: 'legitimacy',
  regional: { except: ['aidmir'], starts: { aidmirian_eccitia: fixed(55) }, regained: fixed(30) },
}
const legit: GameRules = withFaction(rules, 'aidmir', 'aidmir', [LEGITIMACY])

test('a regional meter has one row per region: its name, value, change, causes and band', () => {
  const g = newGame(legit, 1, 'aidmir')
  const [m] = factionView(g, legit, 'aidmir', text)!.meters
  expect(m!.regions!.map((r) => [r.region, r.name, r.value, r.change, r.band])).toEqual([
    ['midland', 'Midland', '60', '-0.5', 'Loyal'],
    ['aravell', 'Aravell', '60', '-1', 'Loyal'],
    ['aidmirian_eccitia', 'Aidmirian Eccitia', '55', '-0.5', 'Loyal'],
    ['great_desert', 'Great Desert', '60', '-0.5', 'Loyal'],
  ])
  // Aravell's slaves stand above 40%.
  expect(m!.regions![1]!.causes).toEqual(['Drift -0.5', 'Slave share -0.5'])
  // The meter itself shows its lowest region.
  expect([m!.value, m!.band]).toEqual(['55', 'Loyal'])
  // A country meter has no rows.
  expect(factionView(newGame(rules, 1, 'mercia'), rules, 'mercia', text)!.meters[0]!.regions).toBe(
    null,
  )
})

test('the top bar names the lowest region, and its tooltip what its band gives', () => {
  const g = newGame(legit, 1, 'aidmir')
  expect(topBarMeter(g, legit, 'aidmir', text)!.text).toBe(
    'Legitimacy: Aidmirian Eccitia 55 (-0.5)',
  )
  const low = withRegionValue(g, 'aidmir', 'legitimacy', 'aravell', fixed(12))
  const stat = topBarMeter(low, legit, 'aidmir', text)!
  expect(stat.text).toBe('Legitimacy: Aravell 12 (-1)')
  expect(stat.breakdown!.title).toBe('Legitimacy: Aravell 12: Rebellious')
  expect(stat.breakdown!.notes).toEqual(['Revolt risk +4%'])
})

test("the Legitimacy map shades the player's provinces in covered regions by their region's value", () => {
  const ids = new Map(rules.provinces.map((p, i) => [p.key, i + 1]))
  let g = newGame(rules, 1, 'aidmir')
  g = withRegionValue(g, 'aidmir', 'legitimacy', 'aravell', fixed(58))
  const shades = legitimacyShades(g, rules, 'aidmir', ids)
  const owned = (region: string) =>
    rules.provinces.filter((p) => p.region === region && g.provinces[p.key]?.owner === 'aidmir')
  const aravell = owned('aravell')
  expect(aravell.length).toBeGreaterThan(0)
  for (const p of aravell) expect(shades.get(ids.get(p.key)!), p.key).toBe(58)
  // The home region has no legitimacy, and other countries' land is not shaded.
  const homes = rules.factions.meters.aidmir!.find((m) => m.id === 'legitimacy')!.regional!.except
  expect(homes.flatMap(owned).length).toBeGreaterThan(0)
  for (const p of homes.flatMap(owned)) expect(shades.has(ids.get(p.key)!), p.key).toBe(false)
  const seirone = rules.provinces.find((p) => g.provinces[p.key]?.owner === 'seirone')!
  expect(shades.has(ids.get(seirone.key)!)).toBe(false)
  // A player with no regional meter gets an empty map.
  expect(legitimacyShades(newGame(rules, 1, 'mercia'), rules, 'mercia', ids).size).toBe(0)
})

test("a region row says why an idle army there doesn't suppress it", () => {
  const start = onlyArmies(newGame(rules, 1, 'aidmir'), [])
  const row = (g: GameState) =>
    factionView(g, rules, 'aidmir', text)!.meters[0]!.regions!.find((r) => r.region === 'aravell')!
  expect(row(start).note).toBeNull()
  // Slave Infantry in the army: no suppression, and the row says so.
  const mixed = addArmy(start, rules, 'army-1', 'aidmir', 'villeas', [
    'slave_infantry',
    'auxiliary_archers',
  ])
  expect(row(mixed).note).toBe('Not suppressing: an army here has Slave Infantry')
  expect(row(mixed).causes.some((c) => c.startsWith('Suppression'))).toBe(false)
  // A free army beside it suppresses: no note.
  const both = addArmy(mixed, rules, 'army-2', 'aidmir', 'villeas', ['auxiliary_archers'])
  expect(row(both).note).toBeNull()
})

test("Seirone's Federation Dominance names what each band does", () => {
  const at = (value: number) =>
    factionView(
      withMeter(newGame(rules, 1, 'seirone'), 'seirone', 'federationDominance', fixed(value)),
      rules,
      'seirone',
      text,
    )!.meters[0]!
  const start = at(50)
  expect(start.name).toBe('Federation Dominance')
  expect(start.band).toBe('Contested')
  expect(start.causes).toEqual(['Drift -1'])
  expect(start.effects).toEqual([
    'Below 40, an allied member refuses your call to war (−5 each). From 40 the yearly Council can sign non-aggression pacts among the members.',
  ])
  expect(at(10).effects).toEqual([
    "The federation won't send its riders. Each month a member may leave (2%). An allied member refuses your call to war (−5 each).",
  ])
  expect(at(70).band).toBe('Leading')
  expect(at(70).effects).toEqual([
    'The yearly Council can also sign a customs union among the members.',
  ])
  expect(at(95).band).toBe('Total')
  expect(at(95).effects[0]).toMatch(/^The yearly Council can also vote to Reclaim Aravell/)
})

test('the Faction panel lists open tasks with months left', () => {
  const task = {
    id: 'pirate_problems',
    months: 12,
    condition: { kind: 'wait' as const },
    success: [],
    failure: [],
  }
  const withTask: GameRules = { ...rules, events: { ...rules.events, tasks: [task] } }
  const g = newGame(withTask, 1, 'seirone')
  const until = g.day + monthsToDays(withTask, 7)
  const open = {
    ...g,
    countries: {
      ...g.countries,
      seirone: { ...g.countries.seirone!, tasks: [{ task: 'pirate_problems', until }] },
    },
  }
  const named = {
    ...text,
    t: (key: string, vars?: Record<string, string | number>) =>
      key === 'task.pirate_problems.name' ? 'Pirate problems' : text.t(key, vars),
  }
  expect(factionView(open, withTask, 'seirone', named)!.tasks).toEqual([
    'Pirate problems: 7 months left',
  ])
  expect(factionView(g, withTask, 'seirone', named)!.tasks).toEqual([])
})

test('after Leave: no cavalry, no bribes, no Council, no dominance shown, and the four stay a federation', () => {
  const g = newGame(rules, 1, 'seirone')
  const left = applyEffects(g, rules, 'seirone', NO_TARGETS, [{ kind: 'leaveFederation' }], {
    from: 'decision',
    id: 'leave_federation',
  }).state
  expect(unitGateProblem(left, rules, 'seirone', 'dagorian_nomads')).toMatchObject({
    reason: 'unit.dagorian_nomads.gated',
  })
  const bribe = rules.decisions.find((d) => d.id === 'bribe_sarga')!
  expect(decisionProblems(left, rules, 'seirone', bribe).length).toBeGreaterThan(0)
  // The Council's day comes and nothing fires.
  const due: GameState = {
    ...left,
    countries: {
      ...left.countries,
      seirone: { ...left.countries.seirone!, yearly: { federation_council: left.day } },
    },
  }
  expect(yearlyDay(due, rules).countries.seirone!.pending).toEqual(due.countries.seirone!.pending)
  expect(factionView(left, rules, 'seirone', text)!.meters).toEqual([])
  expect(topBarMeter(left, rules, 'seirone', text)).toBeNull()
  for (const [a, b] of [
    ['dagoria', 'white_mountain'],
    ['ipiron', 'sarga'],
  ] as const) {
    expect(isFederation(left, a, b)).toBe(true)
  }
  expect(isFederation(left, 'seirone', 'sarga')).toBe(false)
})

test("the Faction panel names the bond's causes", () => {
  let g = newGame(rules, 1, 'leon')
  g = {
    ...g,
    factions: { ...g.factions, leon: { ...g.factions.leon!, tally: { built: 2, settled: 1 } } },
  }
  const bond = factionView(g, rules, 'leon', text)!.meters[0]!
  expect(bond.causes).toEqual([
    'Drift -0.5',
    'Buildings finished in colonies +4',
    'Colonies settled +3',
    'Colonial lanes (dominance below 50%) -1',
  ])
})

test("the Faction panel names what the bond's band gives the colonies", () => {
  const at = (value: number) => {
    const g = newGame(rules, 1, 'leon')
    const leon = g.factions.leon!
    const bond = { ...leon.meters.bond!, value: fixed(value) }
    return factionView(
      { ...g, factions: { ...g.factions, leon: { ...leon, meters: { ...leon.meters, bond } } } },
      rules,
      'leon',
      text,
    )!.meters[0]!
  }
  // At 60, Loyal: +10% at 50 rising to +25% at 100.
  expect(at(60).band).toBe('Loyal')
  expect(at(60).effects).toEqual(['Production +13%', 'Luxuries +13%'])
  // At 10, Separatist: revolt risk +10% at 0 falling to nothing at 20.
  expect(at(10).band).toBe('Separatist')
  expect(at(10).effects).toEqual(['Revolt risk +5%'])
})

test("an open task set in a province names the province, so the colonies' request says which colony and what level", () => {
  const g = newGame(rules, 1, 'leon')
  const until = g.day + monthsToDays(rules, 11)
  const leon = {
    ...g.countries.leon!,
    tasks: [
      { task: 'colony_request', until, province: 'costa_serena', level: 1 },
      { task: 'colony_request', until, province: 'costa_serena' },
      { task: 'expedition', until },
    ],
  }
  const view = factionView({ ...g, countries: { ...g.countries, leon } }, rules, 'leon', text)!
  // The request is met above the level it started at, so the line names the level to reach.
  expect(view.tasks).toEqual([
    'Build up the colony in Costa Serena to infrastructure 2: 11 months left',
    'Build up the colony in Costa Serena: 11 months left',
    'The expedition returns: 11 months left',
  ])
})
