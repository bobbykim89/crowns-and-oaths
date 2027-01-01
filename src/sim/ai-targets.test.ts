import { expect, test } from 'vitest'
import type { AiProfile } from './ai-rules'
import { readyForWar, warMoves } from './ai-war'
import { requiredRatio, sideStrengths, warTarget, withinReach } from './ai-targets'
import { fixed, mulWide, type Fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import {
  addArmy,
  onlyArmies,
  setStability,
  setStock,
  testProfile,
  testRules,
  TEST_AI_RULES,
  treaty,
  withEast,
  withPower,
  withProvince,
  withTreaty,
  withWar,
  type Mutable,
} from './test-rules'

/** `base` with these AI profiles added (replacing any of the same id) and these numbers set. */
function aiWith(
  base: GameRules,
  profiles: readonly AiProfile[],
  edit: { reachShare?: Fixed; busyRatio?: Fixed } = {},
): GameRules {
  const ids = new Set(profiles.map((p) => p.id))
  const kept = TEST_AI_RULES.profiles.filter((p) => !ids.has(p.id))
  return { ...base, ai: { ...TEST_AI_RULES, profiles: [...kept, ...profiles], ...edit } }
}

/**
 * The test world with east holding f, a small plains province on c's border, and north holding d, so south
 * borders both: d is worth more than f.
 */
function twoRivalsRules(edit: (r: Mutable<GameRules>) => void = () => {}): GameRules {
  return withEast((r) => {
    r.provinces.push({
      key: 'f',
      terrain: 'plains',
      features: [],
      region: 'east',
      neighbors: ['c'],
      waters: [],
      seaZones: [],
      luxury: null,
    })
    r.provinces.find((p) => p.key === 'c')!.neighbors.push('f')
    r.start.owners.f = 'east'
    r.start.owners.d = 'north'
    r.start.capitals.east = 'f'
    r.start.population.f = 5_000
    edit(r)
  })
}

const rivalsOfBoth = testProfile('southern', {
  rivals: ['north', 'east'],
  attacks: 'rivals',
})

/** South rich, steady and with power; its armies and its rivals' as given; no player. */
function world(
  r: GameRules,
  armies: { country: string; province: string; units: string[] }[],
): GameState {
  let s = onlyArmies(newGame(r, 1, null), [])
  armies.forEach((a, i) => (s = addArmy(s, r, `army-${i + 1}`, a.country, a.province, a.units)))
  s = setStock(s, 'south', 'gold', fixed(1000))
  s = setStability(s, 'south', fixed(50))
  return withPower(s, 'south', 50)
}

test('a rival too strong to reach is passed over for a weaker one within reach', () => {
  const r = aiWith(twoRivalsRules(), [rivalsOfBoth])
  const s = world(r, [
    { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
    {
      country: 'north',
      province: 'a',
      units: ['knight', 'knight', 'knight', 'knight', 'knight', 'knight'],
    },
    { country: 'east', province: 'f', units: ['levy'] },
  ])
  expect(withinReach(s, r, 'south', 'north')).toBe(false)
  expect(warTarget(s, r, 'south')).toBe('east')
  // With north weak too, the better-scored north is the target.
  const weak = world(r, [
    { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
    { country: 'north', province: 'a', units: ['levy'] },
    { country: 'east', province: 'f', units: ['levy'] },
  ])
  expect(warTarget(weak, r, 'south')).toBe('north')
})

test('a target with a claim being justified stays the target while within reach, over a better-scored one', () => {
  const r = aiWith(twoRivalsRules(), [rivalsOfBoth])
  const s = world(r, [
    { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
    { country: 'north', province: 'a', units: ['levy'] },
    { country: 'east', province: 'f', units: ['levy'] },
  ])
  const justifying = {
    ...s,
    war: { ...s.war, justifying: [{ country: 'south', on: 'east', daysLeft: 30 }] },
  }
  expect(warTarget(justifying, r, 'south')).toBe('east')
})

test('a target being damaged stays the target while within reach, and the damage is kept', () => {
  const r = aiWith(twoRivalsRules(), [rivalsOfBoth])
  const s = world(r, [
    { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
    { country: 'north', province: 'a', units: ['levy'] },
    { country: 'east', province: 'f', units: ['levy'] },
  ])
  expect(warTarget(s, r, 'south')).toBe('north')
  const damaging = {
    ...s,
    diplomacy: {
      ...s.diplomacy,
      actions: [{ from: 'south', to: 'east', kind: 'damage' as const }],
    },
  }
  expect(warTarget(damaging, r, 'south')).toBe('east')
  expect(
    warMoves(damaging, r, 'south').some(
      (m) => m.type === 'relationAction' && m.action === 'stop' && m.target === 'east',
    ),
  ).toBe(false)
})

/** `rivalsOfBoth` with a second stage, recorded for south, that has these targets. */
function targeting(
  targets: { only?: string[]; busyOnly?: boolean; first?: string[] },
  claims: string[] = [],
) {
  const profile = {
    ...rivalsOfBoth,
    stages: [
      { id: 'first', claims: [], targets: { only: null, busyOnly: false, first: [] }, next: [] },
      {
        id: 'aimed',
        claims,
        targets: {
          only: targets.only ?? null,
          busyOnly: targets.busyOnly ?? false,
          first: targets.first ?? [],
        },
        next: [],
      },
    ],
  }
  const r = aiWith(twoRivalsRules(), [profile])
  const s0 = world(r, [
    { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
    { country: 'north', province: 'a', units: ['levy'] },
    { country: 'east', province: 'f', units: ['levy'] },
  ])
  const s = {
    ...s0,
    factions: {
      ...s0.factions,
      south: { ...s0.factions.south!, stage: { id: 'aimed', held: [] } },
    },
  }
  return { r, s }
}

test('a stage’s only names the one target it may pick', () => {
  const { r, s } = targeting({ only: ['east'] })
  expect(warTarget(s, r, 'south')).toBe('east')
})

test('a stage’s only also takes whoever holds land in its claimed regions', () => {
  // North holds d in the claimed east, and d scores better than east's f.
  const { r, s } = targeting({ only: ['east'] }, ['east'])
  expect(warTarget(s, r, 'south')).toBe('north')
})

test('a stage’s only naming no country that holds land leaves the usual targets', () => {
  const { r, s: before } = targeting({ only: ['east'] })
  const s = {
    ...before,
    provinces: { ...before.provinces, f: { ...before.provinces.f!, owner: 'south' } },
  }
  expect(warTarget(s, r, 'south')).toBe('north')
})

test('busyOnly passes over a rival at peace and takes one at war elsewhere', () => {
  const { r, s } = targeting({ busyOnly: true })
  expect(warTarget(s, r, 'south')).toBeNull()
  // Both busy with each other: the better score wins among them.
  expect(warTarget(withWar(s, ['east'], ['north']), r, 'south')).toBe('north')
})

test('first wins over a better score', () => {
  const { r, s } = targeting({ first: ['east'] })
  expect(warTarget(s, r, 'south')).toBe('east')
})

test('no target within reach: no target, and no relation damage or claim starts', () => {
  const r = aiWith(testRules(), [testProfile('southern', { rivals: ['north'], attacks: 'rivals' })])
  const s = world(r, [
    { country: 'south', province: 'c', units: ['levy'] },
    {
      country: 'north',
      province: 'a',
      units: ['knight', 'knight', 'knight', 'knight', 'knight', 'knight'],
    },
  ])
  expect(warTarget(s, r, 'south')).toBeNull()
  const moves = warMoves(s, r, 'south')
  expect(moves.some((m) => m.type === 'relationAction' && m.action === 'damage')).toBe(false)
  expect(moves.some((m) => m.type === 'justifyClaim')).toBe(false)
})

test('with no armies nothing is within reach', () => {
  const r = aiWith(testRules(), [testProfile('southern', { rivals: ['north'], attacks: 'rivals' })])
  const s = world(r, [])
  expect(withinReach(s, r, 'south', 'north')).toBe(false)
  expect(warTarget(s, r, 'south')).toBeNull()
})

test('within reach is a share of the lead needed: just under it out, just over it in', () => {
  const base = aiWith(testRules(), [
    testProfile('southern', { rivals: ['north'], attacks: 'rivals' }),
  ])
  const s = world(base, [
    { country: 'south', province: 'c', units: ['knight'] },
    { country: 'north', province: 'a', units: ['knight', 'knight'] },
  ])
  const { ours, theirs } = sideStrengths(s, base, 'south', 'north')
  const share = ours / mulWide(requiredRatio(s, base, 'south', 'north'), theirs)
  const at = (x: number) => aiWith(base, [], { reachShare: fixed(x) })
  expect(withinReach(s, at(share - 0.01), 'south', 'north')).toBe(true)
  expect(withinReach(s, at(share + 0.01), 'south', 'north')).toBe(false)
})

test('a side as strong as the target side is within reach whatever its ratio', () => {
  // A ratio of 1.6: three quarters of the lead it needs is 1.2 times north, above parity.
  const r = aiWith(testRules(), [
    testProfile('southern', { rivals: ['north'], attacks: 'rivals', ratio: fixed(1.6) }),
  ])
  const s = world(r, [
    { country: 'south', province: 'c', units: ['knight'] },
    { country: 'north', province: 'a', units: ['knight'] },
  ])
  expect(withinReach(s, r, 'south', 'north')).toBe(true)
  expect(warTarget(s, r, 'south')).toBe('north')
  expect(readyForWar(s, r, 'south', 'north')).toBe(false)
  const weaker = world(r, [
    { country: 'south', province: 'c', units: ['levy'] },
    { country: 'north', province: 'a', units: ['knight'] },
  ])
  expect(withinReach(weaker, r, 'south', 'north')).toBe(false)
})

test('a target at war with someone else needs the busy share of the usual lead to declare on', () => {
  const r0 = withEast()
  const probe = world(
    aiWith(r0, [testProfile('southern', { rivals: ['north'], attacks: 'rivals' })]),
    [
      { country: 'south', province: 'c', units: ['knight', 'knight'] },
      { country: 'north', province: 'a', units: ['knight', 'knight'] },
    ],
  )
  const { ours, theirs } = sideStrengths(probe, r0, 'south', 'north')
  const q = ours / theirs
  // The usual ratio a little above what south has; three quarters of it a little below.
  const r = aiWith(r0, [
    testProfile('southern', { rivals: ['north'], attacks: 'rivals', ratio: fixed(q / 0.9) }),
  ])
  const calm = { ...probe }
  expect(readyForWar(calm, r, 'south', 'north')).toBe(false)
  const busyNorth = withWar(probe, ['north'], ['east'])
  expect(readyForWar(busyNorth, r, 'south', 'north')).toBe(true)
  expect(requiredRatio(busyNorth, r, 'south', 'north')).toBe(
    mulWide(fixed(q / 0.9), r.ai.busyRatio),
  )
})

test('the holder of land south held at the start is a target even for a profile that attacks only rivals', () => {
  const rules0 = testRules()
  const r = aiWith(
    { ...rules0, start: { ...rules0.start, owners: { ...rules0.start.owners, d: 'south' } } },
    [testProfile('southern', { rivals: [], attacks: 'rivals' })],
  )
  const armies = [
    { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
    { country: 'north', province: 'a', units: ['levy'] },
  ]
  const held = withProvince(world(r, armies), 'd', { owner: 'north' })
  expect(warTarget(held, r, 'south')).toBe('north')
  const back = withProvince(world(r, armies), 'd', { owner: 'south' })
  expect(warTarget(back, r, 'south')).toBeNull()
})

test('an old claim on a Federation fellow or an ally makes no target', () => {
  const rules0 = testRules()
  const r = aiWith(
    { ...rules0, start: { ...rules0.start, owners: { ...rules0.start.owners, d: 'south' } } },
    [testProfile('southern', { rivals: [], attacks: 'rivals' })],
  )
  const held = withProvince(
    world(r, [
      { country: 'south', province: 'c', units: ['knight', 'knight', 'knight'] },
      { country: 'north', province: 'a', units: ['levy'] },
    ]),
    'd',
    { owner: 'north' },
  )
  const fellows = { ...held, diplomacy: { ...held.diplomacy, federation: ['north', 'south'] } }
  expect(warTarget(fellows, r, 'south')).toBeNull()
  const allied = withTreaty(held, treaty('alliance', 'south', 'north', held.day))
  expect(warTarget(allied, r, 'south')).toBeNull()
})
