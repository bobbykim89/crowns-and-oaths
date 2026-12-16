import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { ledgerChange } from './economy-state'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import type { CountryResearch } from './research'
import { researchDay } from './research-day'
import { setStock, testRules, withEast } from './test-rules'

const rules = testRules()
const start = (): GameState => newGame(rules, 1, 'north')

function withResearch(
  state: GameState,
  country: string,
  edit: Partial<CountryResearch>,
): GameState {
  return {
    ...state,
    research: { ...state.research, [country]: { ...state.research[country]!, ...edit } },
  }
}

function apply(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, 'north', command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}

const notices = (s: GameState, kind: string) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice' && p.notice === kind)

test("the day's research goes to the active project", () => {
  const s = researchDay(
    withResearch(start(), 'north', { active: { production: 'crop_rotation_1' } }),
    rules,
  )
  expect(s.research.north!.progress.crop_rotation_1).toBe(fixed(2))
})

test('the day step runs inside advanceDay', () => {
  const s = advanceDay(
    withResearch(start(), 'north', { active: { production: 'crop_rotation_1' } }),
    rules,
  )
  expect(s.research.north!.progress.crop_rotation_1).toBe(fixed(2))
})

test('research is split evenly across the active projects', () => {
  const two = researchDay(
    withResearch(start(), 'north', {
      active: { production: 'crop_rotation_1', government: 'bureaucracy_1' },
    }),
    rules,
  )
  expect(two.research.north!.progress).toEqual({
    crop_rotation_1: fixed(1),
    bureaucracy_1: fixed(1),
  })
  const three = researchDay(
    withResearch(start(), 'north', {
      active: { production: 'crop_rotation_1', military: 'drill_1', government: 'bureaucracy_1' },
    }),
    rules,
  )
  expect(three.research.north!.progress).toEqual({
    crop_rotation_1: 666_666,
    drill_1: 666_666,
    bureaucracy_1: 666_666,
  })
  expect(three.research.north!.pool).toBe(2)
})

test('with no active project the research goes to the pool', () => {
  expect(researchDay(start(), rules).research.north!.pool).toBe(fixed(2))
})

test('a project at its cost finishes, gives its effects, and the next level becomes active with the pool', () => {
  const picked = apply(withResearch(start(), 'north', { pool: fixed(7000) }), {
    type: 'pickResearch',
    project: 'crop_rotation_1',
  })
  const s = researchDay(picked, rules)
  const north = s.research.north!
  expect(north.finished).toEqual(['crop_rotation_1'])
  expect(north.bonuses).toEqual({ 'building.farm.efficiency': percent(10) })
  expect(north.active).toEqual({ production: 'crop_rotation_2' })
  // The next level takes the pool at once, as a pick would.
  expect(north.progress).toEqual({ crop_rotation_2: fixed(1002) })
  expect(north.pool).toBe(0)
  const finished = notices(s, 'researchFinished')
  expect(finished).toHaveLength(1)
  expect(finished[0]).toMatchObject({ project: 'crop_rotation_1', next: 'crop_rotation_2' })
  // Finished once: the next day doesn't finish it again.
  expect(researchDay(s, rules).research.north!.finished).toEqual(['crop_rotation_1'])
})

test('with no open next level the category goes idle', () => {
  const s = researchDay(
    withResearch(start(), 'north', {
      finished: ['crop_rotation_1', 'crop_rotation_2'],
      active: { production: 'crop_rotation_3' },
      progress: { crop_rotation_3: fixed(13500) },
    }),
    rules,
  )
  expect(s.research.north!.finished).toContain('crop_rotation_3')
  expect(s.research.north!.active).toEqual({})
  expect(notices(s, 'researchFinished')[0]).toMatchObject({
    project: 'crop_rotation_3',
    next: null,
  })
})

test('the boost costs 0.1 gold per extra point', () => {
  const before = setStock(
    withResearch(start(), 'north', { boost: true }),
    'north',
    'gold',
    fixed(100),
  )
  const s = researchDay(before, rules)
  expect(s.research.north!.pool).toBe(fixed(3))
  expect(s.countries.north!.stock.gold).toBe(fixed(99.9))
  expect(s.countries.north!.month.gold.research).toBe(fixed(-0.1))
  expect(
    ledgerChange(s.countries.north!.month, 'gold') -
      ledgerChange(before.countries.north!.month, 'gold'),
  ).toBe(fixed(-0.1))
})

test('the boost switches off when the treasury is empty', () => {
  for (const gold of [0, fixed(-5)]) {
    const s = researchDay(
      setStock(withResearch(start(), 'north', { boost: true }), 'north', 'gold', gold),
      rules,
    )
    expect(s.countries.north!.stock.gold).toBe(gold)
    expect(s.research.north!.boost).toBe(false)
    expect(s.research.north!.pool).toBe(fixed(2))
    expect(notices(s, 'researchBoostOff')).toHaveLength(1)
  }
})

test('the boost never takes the treasury below zero', () => {
  const s = researchDay(
    setStock(withResearch(start(), 'north', { boost: true }), 'north', 'gold', fixed(0.05)),
    rules,
  )
  expect(s.countries.north!.stock.gold).toBe(fixed(0.05))
  expect(s.research.north!.boost).toBe(false)
  expect(s.research.north!.pool).toBe(fixed(2))
  expect(notices(s, 'researchBoostOff')).toHaveLength(1)
})

test('every country with land researches; only the player hears of it', () => {
  const cost = rules.research.projects.find((p) => p.id === 'crop_rotation_1')!.cost
  const s = researchDay(
    withResearch(start(), 'south', {
      active: { production: 'crop_rotation_1' },
      progress: { crop_rotation_1: cost - 1 },
    }),
    rules,
  )
  expect(s.research.south!.finished).toEqual(['crop_rotation_1'])
  expect(notices(s, 'researchFinished')).toEqual([])
})

test('a country with no land does not research', () => {
  const r = withEast()
  const s0 = newGame(r, 1, 'north')
  let s: GameState = {
    ...s0,
    research: {
      ...s0.research,
      east: { ...s0.research.east!, active: { production: 'crop_rotation_1' } },
    },
  }
  for (let i = 0; i < 30; i++) s = researchDay(s, r)
  expect(s.research.east!.progress).toEqual({})
  expect(s.research.east!.pool).toBe(0)
})

test('a pool larger than the next level keeps what the next level leaves', () => {
  const picked = apply(withResearch(start(), 'north', { pool: fixed(20_000) }), {
    type: 'pickResearch',
    project: 'crop_rotation_1',
  })
  const north = researchDay(picked, rules).research.north!
  // 14,000 left after level I, plus the day's 2; level II takes 9,000 of it.
  expect(north.progress).toEqual({ crop_rotation_2: fixed(9000) })
  expect(north.pool).toBe(fixed(5002))
})
