import { expect, test } from 'vitest'
import { fixed, percent } from '../../sim'
import { loadContent, type ContentResult, type GameContent } from './load-content'
import { TEST_RESEARCH, TEST_RESEARCH_START, testPack, testPackWith } from './test-pack'

const RESEARCH = 'common/research.json'
const START = 'scenarios/149/research.json'

function loaded(result: ContentResult): GameContent {
  if (!result.ok) throw new Error(`expected the pack to load:\n${result.problems.join('\n')}`)
  return result.content
}

function problems(result: ContentResult): string {
  if (result.ok) throw new Error('expected problems, but the pack loaded')
  return result.problems.join('\n')
}

type ResearchFile = typeof TEST_RESEARCH
const researchWith = (edit: (file: ResearchFile) => void) =>
  loadContent(testPackWith(RESEARCH, TEST_RESEARCH, edit))
const startWith = (edit: (file: typeof TEST_RESEARCH_START) => void) =>
  loadContent(testPackWith(START, TEST_RESEARCH_START, edit))

const farm = (amount: number) => ({ stat: 'building.farm.efficiency', percent: amount })

test("a line's levels cost 6,000 and 50% more each", () => {
  const { research } = loaded(
    researchWith((f) => {
      f.lines.push({
        id: 'workshop_methods',
        category: 'production',
        levels: 5,
        effects: [farm(1)],
      })
    }),
  ).rules
  const levels = research.projects.filter((p) => p.line === 'workshop_methods')
  expect(levels.map((p) => p.id)).toEqual([1, 2, 3, 4, 5].map((n) => `workshop_methods_${n}`))
  expect(levels.map((p) => p.cost)).toEqual([
    fixed(6000),
    fixed(9000),
    fixed(13500),
    fixed(20250),
    fixed(30375),
  ])
  expect(levels.map((p) => p.level)).toEqual([1, 2, 3, 4, 5])
  expect(levels[1]!.requires).toContain('workshop_methods_1')
  expect(levels[0]!.effects).toEqual([
    { kind: 'stat', stat: 'building.farm.efficiency', amount: percent(1) },
  ])
})

test('a line paired with another needs its same level', () => {
  const { research } = loaded(
    researchWith((f) => {
      f.lines.push(
        { id: 'workshop_methods', category: 'production', levels: 3, effects: [farm(1)] },
        {
          id: 'master_artisans',
          category: 'production',
          levels: 3,
          effects: [farm(1)],
          sameLevelOf: 'workshop_methods',
        },
      )
    }),
  ).rules
  const third = research.projects.find((p) => p.id === 'master_artisans_3')!
  expect(third.requires).toEqual(
    expect.arrayContaining(['master_artisans_2', 'workshop_methods_3']),
  )
  const first = research.projects.find((p) => p.id === 'master_artisans_1')!
  expect(first.requires).toEqual(['workshop_methods_1'])
})

test('the test tree loads with its singles, unlock and faction-only project', () => {
  const { research, start } = loaded(loadContent(testPack())).rules
  const law = research.projects.find((p) => p.id === 'revision_of_succession_law')!
  expect(law).toMatchObject({ line: null, level: 1, cost: fixed(9000), category: 'government' })
  expect(law.effects).toEqual([{ kind: 'unlock', unlock: 'heir.daughter' }])
  expect(research.projects.find((p) => p.id === 'secret_rig')!.countries).toEqual(['south'])
  expect(research.boost).toBe(percent(50))
  expect(research.goldPerBoostedPoint).toBe(fixed(0.1))
  expect(research.furtherUniversity).toBe(percent(80))
  expect(start.research).toEqual({ north: [] })
})

test('an unknown stat is reported', () => {
  expect(
    problems(
      researchWith((f) => {
        f.lines[0]!.effects = [{ stat: 'building.farmm.efficiency', percent: 10 }]
      }),
    ),
  ).toContain('unknown stat "building.farmm.efficiency"')
})

test("a building whose numbers aren't all hooked takes no efficiency", () => {
  for (const building of ['merchant_guild', 'trading_port']) {
    const stat = `building.${building}.efficiency`
    expect(
      problems(
        researchWith((f) => {
          f.lines[0]!.effects = [{ stat, percent: 10 }]
        }),
      ),
    ).toContain(`unknown stat "${stat}"`)
  }
})

test("a fortress takes efficiency: its defense and its siege's days", () => {
  loaded(
    researchWith((f) => {
      f.lines[0]!.effects = [{ stat: 'building.fortress.efficiency', percent: 15 }]
    }),
  )
})

test('a stat given the other kind is reported', () => {
  expect(
    problems(
      researchWith((f) => {
        f.lines[0]!.effects = [{ stat: 'shipyard.speed', add: 5 }]
      }),
    ),
  ).toContain('shipyard.speed takes percent')
})

test('a missing requirement, a cycle and an unknown country are reported', () => {
  expect(
    problems(
      researchWith((f) => {
        f.projects[0]!.requires = ['nope']
      }),
    ),
  ).toContain('unknown project "nope"')
  expect(
    problems(
      researchWith((f) => {
        f.projects.push(
          { id: 'a', category: 'production', cost: 100, effects: [farm(1)], requires: ['b'] },
          { id: 'b', category: 'production', cost: 100, effects: [farm(1)], requires: ['a'] },
        )
      }),
    ),
  ).toContain('requirements loop: a → b → a')
  expect(
    problems(
      researchWith((f) => {
        f.projects[0]!.countries = ['atlantis']
      }),
    ),
  ).toContain('unknown country "atlantis"')
})

test('an unknown unlock is reported', () => {
  expect(
    problems(
      researchWith((f) => {
        f.projects[0]!.effects = [{ unlock: 'heir.cat' }]
      }),
    ),
  ).toContain('unknown unlock "heir.cat"')
})

test('a cap on an unknown stat is reported', () => {
  expect(
    problems(
      researchWith((f) => {
        f.caps = { 'army.charm': 10 }
      }),
    ),
  ).toContain('unknown stat "army.charm"')
})

test('a start project is known and has its requirements', () => {
  expect(
    problems(
      startWith((f) => {
        f.finished.north = ['crop_rotation_2']
      }),
    ),
  ).toContain('north starts with crop_rotation_2 but not crop_rotation_1')
  expect(
    problems(
      startWith((f) => {
        f.finished.north = ['nope']
      }),
    ),
  ).toContain('unknown project "nope"')
  expect(
    problems(
      startWith((f) => {
        ;(f.finished as Record<string, string[]>).atlantis = []
      }),
    ),
  ).toContain('unknown country "atlantis"')
})

test('every project and category needs its name', () => {
  expect(
    problems(
      loadContent(
        testPackWith(RESEARCH, TEST_RESEARCH, (f) => {
          f.lines.push({ id: 'unnamed', category: 'production', levels: 1, effects: [farm(1)] })
        }),
      ),
    ),
  ).toContain('research.unnamed.name')
})

test('the stat families are known for real units, ships and merchant buildings', () => {
  const effects = [
    { stat: 'siege.cut.engine', percent: 25 },
    { stat: 'ship.galley.attack', percent: 10 },
    { stat: 'building.trading_port.merchants', add: 1 },
  ]
  loaded(
    researchWith((f) => {
      f.projects.push({ id: 'families', category: 'military', cost: 6000, effects })
    }),
  )
  const bad = problems(
    researchWith((f) => {
      f.projects.push({
        id: 'families',
        category: 'military',
        cost: 6000,
        effects: [
          { stat: 'siege.cut.nobody', percent: 25 },
          { stat: 'building.farm.merchants', add: 1 },
          { stat: 'building.trading_port.merchants', percent: 1 },
        ],
      })
    }),
  )
  expect(bad).toContain('unknown stat "siege.cut.nobody"')
  expect(bad).toContain('unknown stat "building.farm.merchants"')
  expect(bad).toContain('building.trading_port.merchants takes add')
})

test("a line's levels may give different effects", () => {
  const { research } = loaded(
    researchWith((f) => {
      f.lines.push({
        id: 'harbor',
        category: 'commerce',
        levels: 3,
        effectsPerLevel: [[farm(5)], [farm(5)], [farm(10)]],
      })
    }),
  ).rules
  expect(research.projects.filter((p) => p.line === 'harbor').map((p) => p.effects[0]!)).toEqual(
    [5, 5, 10].map((n) => ({ kind: 'stat', stat: 'building.farm.efficiency', amount: percent(n) })),
  )
  expect(
    problems(
      researchWith((f) => {
        f.lines.push({
          id: 'harbor',
          category: 'commerce',
          levels: 3,
          effectsPerLevel: [[farm(5)], [farm(5)]],
        })
      }),
    ),
  ).toContain('harbor has 3 levels but effects for 2')
  expect(
    problems(
      researchWith((f) => {
        f.lines.push({
          id: 'harbor',
          category: 'commerce',
          levels: 1,
          effects: [farm(5)],
          effectsPerLevel: [[farm(5)]],
        })
      }),
    ),
  ).toContain('harbor gives both effects and effectsPerLevel')
})

test("an add stat's cap loads as an amount, a percent stat's as a ratio", () => {
  const { research } = loaded(
    researchWith((f) => {
      f.caps = { 'building.trading_port.merchants': 50, 'building.farm.efficiency': 50 }
    }),
  ).rules
  expect(research.caps['building.trading_port.merchants']).toBe(fixed(50))
  expect(research.caps['building.farm.efficiency']).toBe(percent(50))
})

test("a start project hidden from its country, and a requirement its countries can't see, are reported", () => {
  expect(
    problems(
      startWith((f) => {
        f.finished.north = ['secret_rig']
      }),
    ),
  ).toContain("north starts with secret_rig, which it can't see")
  expect(
    problems(
      researchWith((f) => {
        f.projects.push({
          id: 'after_rig',
          category: 'production',
          cost: 6000,
          effects: [farm(1)],
          requires: ['secret_rig'],
        })
      }),
    ),
  ).toContain("after_rig needs secret_rig, which north can't see")
})
