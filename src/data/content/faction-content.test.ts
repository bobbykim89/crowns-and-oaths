import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { fixed, newGame, percent } from '../../sim'
import { loadContent, type ContentResult, type GameContent } from './load-content'
import { TEST_COUNTRIES, TEST_FACTIONS, TEST_SCENARIO, testPack, testPackWith } from './test-pack'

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
  expect(factions.dormant).toEqual(['muberk_patriarchs', 'muberk_loyalists'])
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
        f.causes[0]!.to = 'south'
      }),
    ),
  ).toContain('"south" is not a dormant country')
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
    mastersTax: percent(80),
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
  ).toContain('mood: "revolt.risk" is only for a regional meter')
  loaded(
    factionsWith((f) => {
      regionalMood(f)
      f.factions[0]!.meters[0]!.bands[0]!.effects.push({ stat: 'revolt.risk', percent: 5 })
    }),
  )
})
