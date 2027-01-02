import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { baseProfileOf, fixed, percent } from '../../sim'
import { loadContent } from './load-content'
import { TEST_AI, testPack } from './test-pack'

test('the base pack loads ai.json: a profile per faction and the generic ones', async () => {
  const { rules } = await loadBaseContent()
  expect(rules.ai.profiles.map((p) => p.id)).toEqual([
    'aidmir',
    'seirone',
    'federation',
    'leon',
    'mercia',
    'muberk',
    'kush',
    'defensive',
    'rebel_state',
  ])
  expect(baseProfileOf(rules, 'himesh').id).toBe('kush')
  expect(baseProfileOf(rules, 'dagoria').id).toBe('federation')
  expect(baseProfileOf(rules, 'black_forest').id).toBe('defensive')
  expect(baseProfileOf(rules, 'eccitia').id).toBe('defensive')
  expect(baseProfileOf(rules, 'free_aravell').id).toBe('rebel_state')
  const mercia = baseProfileOf(rules, 'mercia')
  expect(mercia).toMatchObject({ prefers: 'trade', attacks: 'rivals', ratio: fixed(1.3) })
  expect(mercia.armyShare).toBe(percent(40))
  expect(rules.ai).toMatchObject({
    armyEveryDays: 5,
    retreatWithin: 2,
    attackRatio: fixed(1.2),
    reserveMonths: 6,
    minStability: fixed(30),
    warManpower: percent(50),
    peace: { demandAt: fixed(50), whiteAt: fixed(-50), whiteStability: fixed(20) },
    gather: { percent: 25, within: 3 },
    swapShare: percent(10),
  })
})

test('ai.json refuses a swap share of nothing', () => {
  const broken = { ...structuredClone(TEST_AI), swapSharePercent: 0 }
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: swapSharePercent: Too small: expected number to be >0',
  ])
})

test('ai.json refuses a negative gathering reach', () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  broken.gather = { percent: 25, within: -1 }
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: gather.within: Too small: expected number to be >=0',
  ])
})

test("a stage's claims, conditions and ids are checked like an event's", () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  ;(broken.profiles[0] as Record<string, unknown>).stages = [
    {
      id: 'calm',
      claims: ['atlantis'],
      next: [
        {
          to: 'calm',
          months: 3,
          when: [
            { kind: 'meter', meter: 'legitmacy', atLeast: 50 },
            { kind: 'of', country: 'nobody', conditions: [{ kind: 'atWar', is: true }] },
            { kind: 'of', country: 'north', conditions: [{ kind: 'inRegion', in: ['mu'] }] },
          ],
        },
      ],
    },
    { id: 'calm', next: [] },
  ]
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  const problems = result.ok ? [] : result.problems
  expect([...problems].sort()).toEqual(
    [
      'common/ai.json: profiles.0.stages.0.claims: unknown region "atlantis"',
      'common/ai.json: profiles.0.stages.0.next.0.when: unknown meter "legitmacy"',
      'common/ai.json: profiles.0.stages.0.next.0.when: unknown country "nobody"',
      'common/ai.json: profiles.0.stages.0.next.0.when: unknown region "mu"',
      'common/ai.json: profiles.0.stages.1.id: duplicate stage "calm"',
    ].sort(),
  )
})

test('a stage exit to an unknown stage is refused', () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  ;(broken.profiles[0] as Record<string, unknown>).stages = [
    { id: 'calm', next: [{ to: 'nowhere', months: 3, when: [{ kind: 'atWar', is: false }] }] },
  ]
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.stages.0.next.0.to: unknown stage "nowhere"',
  ])
})

test('stage numbers are read as fixed, and what a stage leaves out stays unset', () => {
  const file = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  ;(file.profiles[0] as Record<string, unknown>).stages = [
    { id: 'calm', next: [{ to: 'bold', months: 2, when: [{ kind: 'goldMonths', months: 12 }] }] },
    {
      id: 'bold',
      ratio: 1.2,
      weights: { land: 9 },
      claims: ['east'],
      targets: { busyOnly: true },
      next: [],
    },
  ]
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(file) }))
  if (!result.ok) throw new Error(result.problems.join('\n'))
  const [calm, bold] = result.content.rules.ai.profiles[0]!.stages
  expect(calm).toEqual({
    id: 'calm',
    claims: [],
    targets: { only: null, busyOnly: false, first: [] },
    next: [{ to: 'bold', months: 2, when: [{ kind: 'goldMonths', months: 12 }] }],
  })
  expect(bold).toEqual({
    id: 'bold',
    ratio: fixed(1.2),
    weights: { land: fixed(9) },
    claims: ['east'],
    targets: { only: null, busyOnly: true, first: [] },
    next: [],
  })
})

test("an of condition's ifGone is read, false when left out", () => {
  const file = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  const peace = [{ kind: 'atWar', is: false }]
  ;(file.profiles[0] as Record<string, unknown>).stages = [
    {
      id: 'calm',
      next: [
        {
          to: 'calm',
          months: 1,
          when: [
            { kind: 'of', country: 'north', conditions: peace },
            { kind: 'of', country: 'north', conditions: peace, ifGone: true },
          ],
        },
      ],
    },
  ]
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(file) }))
  if (!result.ok) throw new Error(result.problems.join('\n'))
  const when = result.content.rules.ai.profiles[0]!.stages[0]!.next[0]!.when
  expect(when.map((c) => (c.kind === 'of' ? c.ifGone : null))).toEqual([false, true])
})

test('ai.json names only known countries, factions and profiles, and has the generic profiles', () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  broken.profiles[0]!.rivals = ['atlantis']
  broken.countries = { nowhere: 'defensive', south: 'nobody' }
  broken.profiles = broken.profiles.filter((p) => p.id !== 'rebel_state')
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.rivals: unknown country or faction "atlantis"',
    'common/ai.json: profiles: needs the profile "rebel_state"',
    'common/ai.json: countries.nowhere: unknown country',
    'common/ai.json: countries.south: unknown profile "nobody"',
  ])
})

test('ai.json gives each profile its trade-mindedness, research, advisors and embargoes', async () => {
  const { rules } = await loadBaseContent()
  expect(baseProfileOf(rules, 'muberk')).toMatchObject({
    tradeMinded: true,
    research: ['commerce', 'government', 'production'],
    advisors: ['commerce', 'exterior', 'treasury'],
    embargoRivals: false,
  })
  expect(baseProfileOf(rules, 'aidmir')).toMatchObject({ tradeMinded: false, embargoRivals: true })
  expect(rules.ai.economy).toEqual({
    tax: {
      high: 'high',
      moderate: 'moderate',
      low: 'low',
      highFrom: fixed(60),
      lowBelow: fixed(30),
    },
    foodShortDays: 30,
    foodShortWeight: fixed(3),
    fortressGoldPerMonth: fixed(2),
    proposeToPlayerMonths: 12,
    growthYears: 40,
    equipmentShortWeight: fixed(3),
    mineralsYears: 2,
    equipmentDrawdownMonths: 24,
    importBudget: percent(50),
    importBelow: percent(33),
    routePaybackMonths: 60,
    swap: percent(150),
    goodsSurplusYears: 3,
    goodsFloor: fixed(1000),
    shipMonths: 24,
    shipsAtOnce: 2,
    luxuryBudget: percent(50),
    middleman: percent(125),
    middlemanChoices: 3,
  })
})

test('ai.json names only known advisor types and tax levels', () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  broken.profiles[0]!.advisors = ['spymaster']
  broken.economy.tax.high = 'crushing'
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.advisors: unknown advisor type "spymaster"',
    'common/ai.json: economy.tax.high: unknown tax level "crushing"',
  ])
})

test('ai.json gives each profile its navy share, lanes and habits', async () => {
  const { rules } = await loadBaseContent()
  expect(baseProfileOf(rules, 'leon')).toMatchObject({
    navyShare: percent(15),
    guardsColonialLanes: true,
    habits: {},
  })
  expect(baseProfileOf(rules, 'mercia').habits).toEqual({ raids: { months: [4, 5, 6] } })
  expect(baseProfileOf(rules, 'aidmir')).toMatchObject({
    navyShare: percent(8),
    guardsColonialLanes: false,
  })
  expect(rules.ai.navy).toEqual({ ready: percent(50), splitFrom: 6 })
})

test("ai.json's raid months are months of the calendar", () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  const profile = broken.profiles[0]! as (typeof broken.profiles)[number] & Record<string, unknown>
  profile.habits = { raids: { months: [2, 13] } }
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.habits.raids.months: no month 13 in the calendar',
  ])
})

test('ai.json loads weights, meter targets and the Kush temperaments', async () => {
  const { rules } = await loadBaseContent()
  const weights = (
    gold: number,
    stability: number,
    meter: number,
    relations: number,
    land: number,
    safety: number,
  ) => ({
    gold: fixed(gold),
    stability: fixed(stability),
    meter: fixed(meter),
    relations: fixed(relations),
    land: fixed(land),
    safety: fixed(safety),
  })
  const of = (country: string) => baseProfileOf(rules, country)
  expect(of('himesh').weights).toEqual(weights(3, 1, 1, 0.2, 10, 15))
  expect(of('aidmir').weights).toEqual(weights(3, 1, 2, 0.2, 15, 15))
  expect(of('leon').weights).toEqual(weights(3, 1, 2, 0.2, 10, 15))
  expect(of('seirone').weights).toEqual(weights(3, 1, 1.5, 0.3, 10, 15))
  expect(of('mercia').weights).toEqual(weights(4, 1, 1, 0.3, 10, 15))
  expect(of('muberk').weights).toEqual(weights(3, 1, 2, 0.2, 5, 25))
  for (const c of ['black_forest', 'dagoria', 'free_aravell']) {
    expect(of(c).weights, c).toEqual(weights(3, 1, 0, 0.2, 10, 15))
  }
  expect(of('aidmir').meter).toEqual({
    id: 'legitimacy',
    min: fixed(50),
    max: fixed(100),
    danger: { below: fixed(20) },
    warFrom: fixed(40),
  })
  expect(of('seirone').meter).toEqual({
    id: 'federationDominance',
    min: fixed(90),
    max: fixed(100),
    danger: { below: fixed(30) },
  })
  expect(of('leon').meter).toEqual({
    id: 'bond',
    min: fixed(50),
    max: fixed(100),
    danger: { below: fixed(20) },
  })
  expect(of('mercia').meter).toEqual({ id: 'councilPower', min: fixed(50), max: fixed(69) })
  expect(of('muberk').meter).toEqual({
    id: 'balanceOfPower',
    min: fixed(40),
    max: fixed(59),
    danger: { below: fixed(15), above: fixed(85) },
  })
  expect(of('himesh').meter).toEqual({
    id: 'casteRigidity',
    min: fixed(60),
    max: fixed(100),
    war: { min: fixed(0), max: fixed(40) },
  })
  for (const c of ['black_forest', 'dagoria', 'free_aravell']) expect(of(c).meter, c).toBeNull()
  expect(of('himesh').habits.temperament).toEqual({
    kinds: [
      {
        id: 'content',
        chance: percent(50),
        attacks: 'rivals',
        pactsWithNeighbours: true,
        decisions: [],
      },
      {
        id: 'ambitious',
        chance: percent(35),
        pactsWithNeighbours: false,
        decisions: [{ id: 'claim_kush_throne', strengthRatio: fixed(1.5) }],
      },
      {
        id: 'zealous',
        chance: percent(15),
        attacks: 'rivalsAndNeighbours',
        pactsWithNeighbours: false,
        decisions: [
          { id: 'claim_kush_throne', strengthRatio: fixed(1) },
          { id: 'form_kush_empire' },
        ],
      },
    ],
  })
  expect(of('aidmir').habits.suppression).toEqual({ below: fixed(50) })
  expect(of('leon').habits.colonizes).toEqual({ sites: 2 })
  expect(of('mercia').habits).toEqual({ raids: { months: [4, 5, 6] } })
  expect(rules.ai.choices).toEqual({
    localStabilityShare: fixed(0.25),
    bonusPerPercent: fixed(0.5),
    treatyAsRelation: fixed(10),
    taskChance: percent(50),
  })
})

test("checkAi refuses temperament chances that don't add up to 100, unknown decisions and meters", () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  const profile = broken.profiles[0]! as (typeof broken.profiles)[number] & Record<string, unknown>
  profile.habits = {
    temperament: {
      kinds: [
        { id: 'calm', chancePercent: 50, decisions: [] },
        { id: 'bold', chancePercent: 40, decisions: [{ id: 'coup' }, { id: 'royal_festival' }] },
      ],
    },
  }
  broken.profiles.push({ ...structuredClone(broken.profiles[1]!), id: 'testers' })
  const testers = broken.profiles.at(-1)! as (typeof broken.profiles)[number] &
    Record<string, unknown>
  testers.meter = { id: 'gloom', min: 0, max: 50 }
  const generic = broken.profiles[1]! as (typeof broken.profiles)[number] & Record<string, unknown>
  generic.meter = { id: 'mood', min: 0, max: 50 }
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.habits.temperament: chances add up to 90, not 100',
    'common/ai.json: profiles.0.habits.temperament.kinds.1.decisions: unknown decision "coup"',
    `common/ai.json: profiles.1.meter.id: "${broken.profiles[1]!.id}" is no faction with the meter "mood"`,
    'common/ai.json: profiles.3.meter.id: "testers" is no faction with the meter "gloom"',
  ])
})

test("ai.json's priorities load as shares, and a stage's replace its profile's", () => {
  const file = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  ;(file.profiles[0] as Record<string, unknown>).stages = [
    { id: 'calm', next: [] },
    { id: 'bold', priorities: { army: 60, navy: 10, building: 20, trade: 10 }, next: [] },
  ]
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(file) }))
  if (!result.ok) throw new Error(result.problems.join('\n'))
  const profile = result.content.rules.ai.profiles[0]!
  const shares = (army: number, navy: number, building: number, trade: number) => ({
    army: percent(army),
    navy: percent(navy),
    building: percent(building),
    trade: percent(trade),
  })
  expect(profile.priorities).toEqual(shares(40, 10, 30, 20))
  expect(profile.stages.map((s) => s.priorities)).toEqual([undefined, shares(60, 10, 20, 10)])
  expect(result.content.rules.ai.savings).toEqual({
    limits: { army: fixed(300), navy: fixed(300), building: fixed(400), trade: fixed(250) },
    war: percent(50),
    threatRatio: fixed(0.5),
    threat: percent(33),
    luxuriesBelow: percent(75),
    unhappy: percent(33),
  })
})

test("priorities that don't add up to 100 are refused, a profile's or a stage's", () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  broken.profiles[1]!.priorities = { army: 40, navy: 10, building: 35, trade: 20 }
  ;(broken.profiles[0] as Record<string, unknown>).stages = [
    { id: 'calm', next: [] },
    { id: 'bold', priorities: { army: 60, navy: 10, building: 20, trade: 5 }, next: [] },
  ]
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.stages.1.priorities: adds up to 95, not 100',
    'common/ai.json: profiles.1.priorities: adds up to 105, not 100',
  ])
})
