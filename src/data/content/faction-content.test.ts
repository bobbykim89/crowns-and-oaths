import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { fixed, meterCauses, newGame, percent } from '../../sim'
import { loadContent, type ContentResult, type GameContent } from './load-content'
import {
  TEST_COUNTRIES,
  TEST_FACTIONS,
  TEST_REGIONS,
  TEST_SCENARIO,
  testPack,
  testPackWith,
} from './test-pack'

const FACTIONS = 'common/factions.json'
const COUNTRIES = 'common/countries.json'

function loaded(result: ContentResult): GameContent {
  if (!result.ok) throw new Error(result.problems.join('\n'))
  return result.content
}

function problems(result: ContentResult): string {
  return result.ok ? '' : result.problems.join('\n')
}

const factionsWith = (edit: (file: typeof TEST_FACTIONS) => void) =>
  loadContent(testPackWith(FACTIONS, TEST_FACTIONS, edit))

test("the base pack's factions load", async () => {
  const { factions } = (await loadBaseContent()).rules
  expect(factions.of.muberk).toBe('muberk')
  expect(factions.of.mercia).toBe('mercia')
  for (const kingdom of ['tavrakand', 'himesh', 'madhyavar', 'taluvar']) {
    expect(factions.of[kingdom]).toBe('kush')
  }
  for (const member of ['dagoria', 'white_mountain', 'ipiron', 'sarga']) {
    expect(factions.of[member]).toBe('federation')
  }
  expect(factions.of.steppe).toBeUndefined()
  const balance = factions.meters.muberk!.find((m) => m.id === 'balanceOfPower')!
  expect(balance.start).toBe(fixed(50))
  expect(balance.bands.map((b) => b.from)).toEqual([0, 15, 40, 60, 85].map(fixed))
  expect(balance.bands[1]!.effects).toContainEqual({
    stat: 'stability.target',
    amount: fixed(15),
    to: fixed(5),
  })
  expect(balance.bands[1]!.effects).toContainEqual({
    stat: 'army.attack',
    amount: percent(-10),
    to: percent(5),
  })
  expect(balance.bands[2]!.effects).toContainEqual({ stat: 'army.defense', amount: percent(5) })
  expect(balance.bands[4]!.effects).toContainEqual({
    stat: 'stability.target',
    amount: fixed(-10),
  })
  const council = factions.meters.mercia!.find((m) => m.id === 'councilPower')!
  expect(council.start).toBe(fixed(55))
  expect(council.drift).toBe(fixed(0.2))
  expect(council.min).toBe(fixed(1))
  expect(factions.raidsAtPeace).toEqual(['mercia'])
  expect(factions.dormant).toEqual([
    'muberk_patriarchs',
    'muberk_loyalists',
    'free_aravell',
    'free_midland',
    'leon_free_colonies',
  ])
})

test("the test pack's factions load", () => {
  const { factions, countries } = loaded(loadContent(testPack())).rules
  expect(factions.of.north).toBe('testers')
  expect(factions.dormant).toEqual(['rebelland'])
  expect(countries).toContain('rebelland')
  expect(factions.meters.testers!.map((m) => m.id)).toEqual(['mood'])
})

test("factions.json's mistakes are reported", () => {
  expect(
    problems(
      loadContent(
        testPackWith(COUNTRIES, TEST_COUNTRIES, (f) => {
          f.countries[0]!.faction = 'nobody'
        }),
      ),
    ),
  ).toContain('unknown faction "nobody"')
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.inputs.push({ kind: 'sunspots' } as never)
      }),
    ),
  ).toContain('common/factions.json')
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.bands[0]!.effects.push({ stat: 'army.flying', percent: 5 })
      }),
    ),
  ).toContain('"army.flying" is not a stat a faction can change')
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.bands.reverse()
      }),
    ),
  ).toContain('bands must rise')
  expect(
    problems(
      factionsWith((f) => {
        f.causes[0]!.to = 'atlantis'
      }),
    ),
  ).toContain('unknown country "atlantis"')
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.start = 500
      }),
    ),
  ).toContain('start 500 is outside 0-100')
})

test("a meter trigger's event must exist, and a scenario's meter start must be in its range", () => {
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.triggers.push({
          kind: 'event',
          event: 'no_such_event',
          chancePercent: 10,
          conditions: [],
        })
      }),
    ),
  ).toContain('unknown event "no_such_event"')
  const starting = (value: number) =>
    loadContent(
      testPackWith('scenarios/149/scenario.json', TEST_SCENARIO, (s) => {
        Object.assign(s, { meters: { north: { mood: value } } })
      }),
    )
  expect(problems(starting(1000))).toContain('north: mood starts at 1000, outside 0-100')
  expect(problems(starting(-1))).toContain('north: mood starts at -1, outside 0-100')
  expect(problems(starting(100))).toBe('')
})

test("a great revolt's name must exist in English", () => {
  expect(loaded(loadContent(testPack())).text.t('greatRevolt.uprising.name')).toBe('The Uprising')
  const found = problems(
    factionsWith((f) => {
      f.causes.push({ id: 'riot', to: null, waitMonths: 1, defectOneIn: 0, reset: null })
    }),
  )
  expect(found).toContain('localization/en: greatRevolt.riot.name: missing')
})

test("the base pack's slaves load", async () => {
  const { rules } = await loadBaseContent()
  expect(rules.factions.slaves).toMatchObject({
    factions: ['aidmir', 'kush'],
    labor: percent(50),
  })
  const game = newGame(rules, 1)
  const share = (key: string) => {
    const p = game.provinces[key]!
    return Math.round((p.slaves / p.population) * 100)
  }
  expect(share('villeas')).toBe(45)
  expect(share('aidmir')).toBe(15)
  expect(game.provinces.seirone!.slaves).toBe(0)
})

test("slaves' mistakes are reported", () => {
  expect(
    problems(
      factionsWith((f) => {
        f.slaves.factions.push('nobody')
      }),
    ),
  ).toContain('unknown faction "nobody"')
  const shares = (slaves: Record<string, number>) =>
    problems(
      loadContent(
        testPackWith('scenarios/149/scenario.json', TEST_SCENARIO, (s) => {
          Object.assign(s, { slaves })
        }),
      ),
    )
  expect(shares({ nowhere: 10 })).toContain('unknown region "nowhere"')
  expect(shares({ west: 120 })).toContain('scenarios/149/scenario.json')
  expect(shares({ west: 40 })).toBe('')
})

test("the base pack's coal loads", async () => {
  const { rules } = await loadBaseContent()
  expect(rules.factions.coal).toEqual({
    burners: ['seirone'],
    perRegiment: fixed(0.05),
    perUnit: { battle_engines: fixed(0.5) },
    production: percent(10),
    mobility: percent(10),
    shortBelow: percent(50),
    shortProduction: percent(-10),
    weakUnits: ['battle_engines'],
  })
})

test("coal's mistakes are reported", () => {
  const coal = (edit: (c: typeof TEST_FACTIONS.coal) => void) =>
    problems(factionsWith((f) => edit(f.coal)))
  expect(coal((c) => c.burners.push('nobody'))).toContain('unknown faction "nobody"')
  expect(coal((c) => Object.assign(c.perUnit, { cannon: 1 }))).toContain('unknown unit "cannon"')
  expect(coal((c) => c.weakUnits.push('cannon'))).toContain('unknown unit "cannon"')
  expect(coal((c) => c.weakUnits.push('levy'))).toBe('')
})

/** The testers' mood made regional: every region but west, east starting at 55, a region gained at 30. */
const regionalMood = (f: typeof TEST_FACTIONS) => {
  const mood = f.factions[0]!.meters[0]! as Record<string, unknown>
  mood.regional = { except: ['west'], starts: { east: 55 }, regained: 30 }
}

test('a regional meter loads', () => {
  const { factions } = loaded(factionsWith(regionalMood)).rules
  expect(factions.meters.testers![0]!.regional).toEqual({
    except: ['west'],
    starts: { east: fixed(55) },
    regained: fixed(30),
  })
  // A country meter has none.
  expect(loaded(loadContent(testPack())).rules.factions.meters.testers![0]!.regional).toBe(
    undefined,
  )
})

test("a regional meter's regions must exist, and revolt risk is a regional meter's", () => {
  const unknown = problems(
    factionsWith((f) => {
      regionalMood(f)
      const mood = f.factions[0]!.meters[0]! as unknown as {
        regional: { except: string[]; starts: object }
      }
      mood.regional.except = ['nowhere']
      mood.regional.starts = { atlantis: 50 }
    }),
  )
  expect(unknown).toContain('unknown region "nowhere"')
  expect(unknown).toContain('unknown region "atlantis"')
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.bands[0]!.effects.push({ stat: 'revolt.risk', percent: 5 })
      }),
    ),
  ).toContain('mood: "revolt.risk" is only for a regional or covering meter')
  loaded(
    factionsWith((f) => {
      regionalMood(f)
      f.factions[0]!.meters[0]!.bands[0]!.effects.push({ stat: 'revolt.risk', percent: 5 })
    }),
  )
})

test("Aidmir's legitimacy loads", async () => {
  const { rules } = await loadBaseContent()
  const legitimacy = rules.factions.meters.aidmir!.find((m) => m.id === 'legitimacy')!
  expect(legitimacy).toMatchObject({
    min: 0,
    max: fixed(100),
    start: fixed(60),
    drift: fixed(-0.5),
    regional: { except: ['aidmir'], starts: { aidmirian_eccitia: fixed(55) }, regained: fixed(30) },
  })
  expect(legitimacy.inputs).toEqual([
    { kind: 'slaveShare', above: percent(40), amount: fixed(-0.5) },
    { kind: 'suppression', amount: fixed(2), losses: percent(1) },
  ])
  expect(legitimacy.bands).toEqual([
    { from: 0, effects: [{ stat: 'revolt.risk', amount: percent(10), to: 0 }] },
    { from: fixed(20), effects: [] },
    { from: fixed(50), effects: [] },
  ])
  const causes = {
    aravell: 'aidmir_aravell_rising',
    midland: 'aidmir_midland_rising',
    great_desert: 'aidmir_desert_rising',
    aidmirian_eccitia: 'aidmir_eccitia_rising',
  }
  expect(legitimacy.triggers).toEqual([{ kind: 'slaveRebellion', atMost: 0, causes }])
  const to = {
    aravell: 'free_aravell',
    midland: 'free_midland',
    great_desert: null,
    aidmirian_eccitia: 'eccitia',
  }
  for (const [region, id] of Object.entries(causes)) {
    expect(rules.factions.causes.find((c) => c.id === id)).toEqual({
      id,
      to: to[region as keyof typeof to],
      waitMonths: 1,
      garrisonWaitMonths: 6,
      defectOneIn: 0,
      reset: { meter: 'legitimacy', value: fixed(30), region },
    })
  }
  expect(rules.factions.dormant).toEqual(expect.arrayContaining(['free_aravell', 'free_midland']))
  const game = newGame(rules, 1, 'aidmir')
  expect(game.factions.aidmir!.meters.legitimacy!.regions).toEqual({
    midland: fixed(60),
    aravell: fixed(60),
    aidmirian_eccitia: fixed(55),
    great_desert: fixed(60),
  })
  // Aravell, at 45% slaves, falls 1 a month with no lever.
  expect(meterCauses(game, rules, 'aidmir', 'legitimacy', 'aravell')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
    { cause: 'slaveShare', amount: fixed(-0.5) },
  ])
  // Eccitian Legionaries need Eccitia at 50.
  expect(rules.military.units.find((u) => u.id === 'eccitian_legionary')!.gate).toEqual({
    meter: 'legitimacy',
    region: 'aidmirian_eccitia',
    atLeast: fixed(50),
  })
  expect(rules.military.units.find((u) => u.id === 'slave_infantry')!.onRecruit).toEqual({
    meter: 'legitimacy',
    amount: fixed(-2),
  })
})

test("a pledge's country must exist", () => {
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.triggers.push({
          kind: 'membersRefuse',
          belowRelation: 50,
          below: 40,
          change: -5,
          pledge: { flag: 'pledge', against: 'atlantis' },
        })
      }),
    ),
  ).toContain('unknown country "atlantis"')
})

test("the coalition's faction must exist", () => {
  expect(
    problems(
      factionsWith((f) => {
        Object.assign(f, {
          coalition: { faction: 'atlantis', growth: 1.5, relation: -20, outsiderProvinces: 3 },
        })
      }),
    ),
  ).toContain('unknown faction "atlantis"')
})

test("a covering meter's regions must exist, and luxuries are a regional or covering meter's", () => {
  const cover = (f: typeof TEST_FACTIONS, regions: string[]) => {
    const mood = f.factions[0]!.meters[0]! as unknown as { covers: object }
    mood.covers = { regions, manpower: true }
  }
  expect(problems(factionsWith((f) => cover(f, ['nowhere'])))).toContain('unknown region "nowhere"')
  expect(
    problems(
      factionsWith((f) => {
        f.factions[0]!.meters[0]!.bands[0]!.effects.push({ stat: 'luxuries', percent: 5 })
      }),
    ),
  ).toContain('mood: "luxuries" is only for a regional or covering meter')
  const covered = loaded(
    factionsWith((f) => {
      cover(f, [TEST_REGIONS.regions[0]!.id])
      f.factions[0]!.meters[0]!.bands[0]!.effects.push({ stat: 'luxuries', percent: 5 })
    }),
  )
  expect(covered.rules.factions.meters.testers![0]!.covers).toEqual({
    regions: [TEST_REGIONS.regions[0]!.id],
    manpower: true,
  })
})

test("Leon's bond loads", async () => {
  const { rules } = await loadBaseContent()
  const bond = rules.factions.meters.leon!.find((m) => m.id === 'bond')!
  expect(bond).toMatchObject({ start: fixed(60), drift: fixed(-0.5), min: 0, max: fixed(100) })
  expect(bond.covers).toEqual({ regions: ['leon_colonies', 'eastern_isles'], manpower: true })
  expect(bond.bands.map((b) => b.from)).toEqual([0, 20, 50].map(fixed))
  expect(bond.bands[2]!.effects).toContainEqual({
    stat: 'luxuries',
    amount: percent(10),
    to: percent(25),
  })
})

test("the scenario's colonial lanes are sea zones", async () => {
  const lanes = (zones: string[]) =>
    loadContent(
      testPackWith('scenarios/149/scenario.json', TEST_SCENARIO, (s) => {
        Object.assign(s, { colonialLanes: zones })
      }),
    )
  expect(problems(lanes(['nowhere']))).toContain('unknown sea zone "nowhere"')
  expect(problems(lanes(['a']))).toContain('unknown sea zone "a"')
  expect(loaded(lanes(['s', 'l'])).rules.start.colonialLanes).toEqual(['s', 'l'])
  expect(loaded(loadContent(testPack())).rules.start.colonialLanes).toEqual([])
  const { rules } = await loadBaseContent()
  expect(rules.start.colonialLanes).toEqual(['sapphire_sea', 'colonial_strait'])
  const bond = rules.factions.meters.leon!.find((m) => m.id === 'bond')!
  expect(bond.inputs).toEqual([
    { kind: 'colonyBuildings', amount: fixed(2) },
    { kind: 'coloniesSettled', amount: fixed(3) },
    { kind: 'colonialLink', below: fixed(50), amount: fixed(-1) },
  ])
})

test("the colonies' rising names a cause, and the base game's wakes the Free Colonies", async () => {
  expect(
    problems(
      factionsWith((f) => {
        const mood = f.factions[0]!.meters[0]! as unknown as { triggers: object[] }
        mood.triggers.push({ kind: 'coloniesRise', atMost: 0, cause: 'no_such_cause' })
      }),
    ),
  ).toContain('unknown cause "no_such_cause"')
  const { rules } = await loadBaseContent()
  const bond = rules.factions.meters.leon!.find((m) => m.id === 'bond')!
  expect(bond.triggers).toEqual([
    { kind: 'coloniesRise', atMost: 0, cause: 'leon_colonies_rising' },
  ])
  expect(rules.factions.causes.find((c) => c.id === 'leon_colonies_rising')).toEqual({
    id: 'leon_colonies_rising',
    to: 'leon_free_colonies',
    waitMonths: 6,
    garrisonWaitMonths: null,
    defectOneIn: 0,
    reset: { meter: 'bond', value: fixed(30) },
  })
  expect(rules.factions.dormant).toContain('leon_free_colonies')
})

test("Leon's emigration loads, and names a faction that exists", async () => {
  const { rules } = await loadBaseContent()
  expect(rules.factions.emigration).toEqual({
    faction: 'leon',
    share: percent(0.2),
    belowStability: fixed(40),
    times: 2,
  })
  expect(loaded(loadContent(testPack())).rules.factions.emigration).toBe(null)
  expect(
    problems(
      factionsWith((f) => {
        Object.assign(f, {
          emigration: { faction: 'nobody', percent: 0.2, belowStability: 40, times: 2 },
        })
      }),
    ),
  ).toContain('unknown faction "nobody"')
})

test("Leon's colonization loads, and names factions and regions that exist", async () => {
  const { rules } = await loadBaseContent()
  expect(rules.factions.colonization).toEqual({
    factions: ['leon'],
    regions: ['jungle', 'unknown_land'],
    explore: { gold: fixed(30), food: fixed(10), months: 4 },
    settle: { gold: fixed(50), food: fixed(20), months: 12, manpower: 1000 },
    harder: { terrains: ['jungle', 'mountains'], percent: percent(50) },
    responses: [
      { id: 'welcome', chance: percent(40), settleTime: percent(50) },
      { id: 'trade', chance: percent(40), gold: fixed(25) },
      { id: 'resist', chance: percent(20) },
    ],
    natives: { peoplePerRegiment: 20000 },
  })
  expect(loaded(loadContent(testPack())).rules.factions.colonization).toBe(null)
  const broken = factionsWith((f) => {
    Object.assign(f, {
      colonization: {
        factions: ['nobody'],
        regions: ['nowhere'],
        explore: { gold: 30, food: 10, months: 4 },
        settle: { gold: 50, food: 20, months: 12, manpower: 1000 },
        harder: { terrains: [], percent: 50 },
        responses: [
          { id: 'welcome', percent: 40 },
          { id: 'resist', percent: 50 },
        ],
        natives: { peoplePerRegiment: 20000 },
      },
    })
  })
  const found = problems(broken)
  expect(found).toContain('colonization: unknown faction "nobody"')
  expect(found).toContain('colonization: unknown region "nowhere"')
  expect(found).toContain("the responses' chances must add up to 100, not 90")
})

test("a goal's region, country, meter and decision must exist, and its line is a text key", () => {
  const goal = (conditions: unknown[], more = {}) =>
    factionsWith((f) => {
      ;(f.factions[0] as unknown as { goal: unknown }).goal = { ...more, conditions }
    })
  const unknown = problems(
    goal([
      { kind: 'ownsRegion', region: 'atlantis' },
      { kind: 'ownsStartOf', country: 'nobody' },
      { kind: 'meterAtLeast', meter: 'nothing', value: 20 },
      { kind: 'tookDecision', decision: 'never' },
    ]),
  )
  expect(unknown).toContain('unknown region "atlantis"')
  expect(unknown).toContain('unknown country "nobody"')
  expect(unknown).toContain('unknown meter "nothing"')
  expect(unknown).toContain('unknown decision "never"')
  // The stars rate a country's start, in the scenario: a goal has none.
  expect(problems(goal([{ kind: 'holdsStart' }], { stars: 2 }))).toMatch(/goal: .*stars/)
  // A known goal needs its line in English.
  expect(problems(goal([{ kind: 'holdsStart' }]))).toContain('faction.testers.goal')
})
