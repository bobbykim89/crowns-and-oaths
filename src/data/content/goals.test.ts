import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import {
  fixed,
  goalAchieved,
  goalConditionHolds,
  goalOf,
  newGame,
  worldRank,
  type GameState,
  type GoalCondition,
} from '../../sim'

const { rules } = await loadBaseContent()
const base = newGame(rules, 1, 'seirone')

const inRegion = (region: string) =>
  rules.provinces.filter((p) => p.region === region).map((p) => p.key)
const startOf = (country: string) =>
  Object.entries(rules.start.owners)
    .filter(([, owner]) => owner === country)
    .map(([key]) => key)

/** `state` with `keys` owned by `owner`, with no record or peace. */
function give(state: GameState, keys: readonly string[], owner: string | null): GameState {
  const provinces = { ...state.provinces }
  for (const key of keys) provinces[key] = { ...provinces[key]!, owner }
  return { ...state, provinces }
}

const holds = (state: GameState, country: string, condition: GoalCondition) =>
  goalConditionHolds(state, rules, country, condition)

test('owning a region: every one of its provinces', () => {
  const aravell = inRegion('aravell')
  expect(aravell).toHaveLength(12)
  const owns = { kind: 'ownsRegion', region: 'aravell' } as const
  expect(holds(give(base, aravell, 'seirone'), 'seirone', owns)).toBe(true)
  expect(holds(give(base, aravell.slice(1), 'seirone'), 'seirone', owns)).toBe(false)
  expect(goalAchieved(give(base, aravell, 'seirone'), rules, 'seirone')).toBe(true)
  expect(goalAchieved(give(base, aravell.slice(1), 'seirone'), rules, 'seirone')).toBe(false)
})

test('holding the start: every province held on the start day', () => {
  const start = { kind: 'holdsStart' } as const
  expect(holds(base, 'aidmir', start)).toBe(true)
  expect(holds(give(base, [startOf('aidmir')[0]!], 'seirone'), 'aidmir', start)).toBe(false)
})

test("a regional meter at least a value: its lowest region's", () => {
  const meter = base.factions.aidmir!.meters.legitimacy!
  const regions = Object.keys(meter.regions!)
  const at = (lowest: number): GameState => {
    const values = Object.fromEntries(
      regions.map((r, i) => [r, i === 0 ? fixed(lowest) : fixed(60)]),
    )
    const aidmir = base.factions.aidmir!
    return {
      ...base,
      factions: {
        ...base.factions,
        aidmir: {
          ...aidmir,
          meters: { ...aidmir.meters, legitimacy: { ...meter, regions: values } },
        },
      },
    }
  }
  const legitimacy = { kind: 'meterAtLeast', meter: 'legitimacy', value: fixed(20) } as const
  expect(holds(at(20), 'aidmir', legitimacy)).toBe(true)
  expect(holds(at(19), 'aidmir', legitimacy)).toBe(false)
})

test('no colony broke away, by the record', () => {
  const none = { kind: 'noColonyBrokeAway' } as const
  expect(holds(base, 'leon', none)).toBe(true)
  const broke: GameState = {
    ...base,
    records: { ...base.records, leon: { ...base.records.leon!, coloniesBrokeAway: 1 } },
  }
  expect(holds(broke, 'leon', none)).toBe(false)
})

test('lane dominance at least a value, averaged over the colonial lanes', () => {
  const at = (points: number): GameState => ({
    ...base,
    navy: {
      ...base.navy,
      dominance: {
        ...base.navy.dominance,
        leon: Object.fromEntries(rules.start.colonialLanes.map((z) => [z, fixed(points)])),
      },
    },
  })
  const lanes = { kind: 'laneDominance', atLeast: fixed(50) } as const
  expect(holds(at(50), 'leon', lanes)).toBe(true)
  expect(holds(at(49), 'leon', lanes)).toBe(false)
})

test("owning some of another country's start", () => {
  const leons = { kind: 'ownsStartOf', country: 'leon' } as const
  expect(holds(base, 'mercia', leons)).toBe(false)
  expect(holds(give(base, [startOf('leon')[0]!], 'mercia'), 'mercia', leons)).toBe(true)
})

test('Muberk owning the Midland achieves its goal', () => {
  expect(goalAchieved(base, rules, 'muberk')).toBe(false)
  expect(goalAchieved(give(base, inRegion('midland'), 'muberk'), rules, 'muberk')).toBe(true)
})

test('a Kush kingdom that took the throne decision', () => {
  const took = { kind: 'tookDecision', decision: 'claim_kush_throne' } as const
  expect(holds(base, 'tavrakand', took)).toBe(false)
  const tavrakand = base.countries.tavrakand!
  const claimed: GameState = {
    ...base,
    countries: {
      ...base.countries,
      tavrakand: {
        ...tavrakand,
        decisions: { ...tavrakand.decisions, claim_kush_throne: base.day },
      },
    },
  }
  expect(holds(claimed, 'tavrakand', took)).toBe(true)
  expect(goalAchieved(claimed, rules, 'tavrakand')).toBe(true)
  // Another Kush kingdom's claim isn't this one's.
  expect(goalAchieved(claimed, rules, 'himesh')).toBe(false)
})

test('a country whose faction has no goal has none', () => {
  expect(goalOf(rules, 'dagoria')).toBeNull()
  expect(goalAchieved(base, rules, 'dagoria')).toBeNull()
})

test('the world rank: by provinces held, then population; a fallen country ranks last', () => {
  const landed = rules.countries.filter((c) =>
    Object.values(base.provinces).some((p) => p.owner === c),
  )
  expect(worldRank(base, rules, 'aidmir')).toEqual({ rank: 1, of: landed.length })
  const fallen = give(base, startOf('mercia'), 'leon')
  expect(worldRank(fallen, rules, 'mercia')).toEqual({ rank: landed.length, of: landed.length - 1 })
})
