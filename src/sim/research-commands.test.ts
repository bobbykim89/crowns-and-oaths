import { expect, test } from 'vitest'
import { applyCommand, commandRefusal, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import type { CountryResearch } from './research'
import { setStock, testRules } from './test-rules'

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

function apply(state: GameState, command: Command, country = 'north'): GameState {
  const result = applyCommand(state, rules, country, command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}

const pick = (project: string): Command => ({ type: 'pickResearch', project })

test("picking an open project makes it its category's active one", () => {
  const s = apply(start(), pick('crop_rotation_1'))
  expect(s.research.north!.active).toEqual({ production: 'crop_rotation_1' })
})

test('picking another in the same category sets the first aside with its progress kept', () => {
  let s = withResearch(start(), 'north', { progress: { crop_rotation_1: fixed(500) } })
  s = apply(s, pick('crop_rotation_1'))
  s = apply(s, pick('deep_mining_1'))
  expect(s.research.north!.active).toEqual({ production: 'deep_mining_1' })
  expect(s.research.north!.progress.crop_rotation_1).toBe(fixed(500))
  s = apply(s, pick('crop_rotation_1'))
  expect(s.research.north!.active).toEqual({ production: 'crop_rotation_1' })
  expect(s.research.north!.progress.crop_rotation_1).toBe(fixed(500))
})

test("a pick takes the pool, up to the project's remaining cost", () => {
  const small = apply(
    withResearch(start(), 'north', { pool: fixed(1000) }),
    pick('crop_rotation_1'),
  )
  expect(small.research.north!.progress.crop_rotation_1).toBe(fixed(1000))
  expect(small.research.north!.pool).toBe(0)
  const big = apply(withResearch(start(), 'north', { pool: fixed(7000) }), pick('crop_rotation_1'))
  expect(big.research.north!.progress.crop_rotation_1).toBe(fixed(6000))
  expect(big.research.north!.pool).toBe(fixed(1000))
})

test('a locked project is refused with what it needs', () => {
  expect(commandRefusal(start(), rules, 'north', pick('crop_rotation_2'))).toEqual({
    reason: 'ui.research.locked',
    params: { needs: 'crop_rotation_1' },
  })
  expect(commandRefusal(start(), rules, 'north', pick('irrigation_works'))).toEqual({
    reason: 'ui.research.locked',
    params: { needs: 'crop_rotation_3' },
  })
})

test("another faction's project is refused as unknown", () => {
  expect(commandRefusal(start(), rules, 'north', pick('secret_rig'))?.reason).toBe(
    'ui.research.unknown',
  )
  expect(commandRefusal(start(), rules, 'south', pick('secret_rig'))).toBeNull()
  expect(commandRefusal(start(), rules, 'north', pick('nope'))?.reason).toBe('ui.research.unknown')
})

test('a finished project, an active one, stopping nothing and boosting at no gold are refused', () => {
  const done = withResearch(start(), 'north', { finished: ['crop_rotation_1'] })
  expect(commandRefusal(done, rules, 'north', pick('crop_rotation_1'))?.reason).toBe(
    'ui.research.done',
  )
  const active = apply(start(), pick('crop_rotation_1'))
  expect(commandRefusal(active, rules, 'north', pick('crop_rotation_1'))?.reason).toBe(
    'ui.research.alreadyActive',
  )
  expect(
    commandRefusal(start(), rules, 'north', { type: 'stopResearch', category: 'production' })
      ?.reason,
  ).toBe('ui.research.noneActive')
  const broke = setStock(start(), 'north', 'gold', 0)
  expect(
    commandRefusal(broke, rules, 'north', { type: 'setResearchBoost', on: true })?.reason,
  ).toBe('ui.research.noGold')
  expect(commandRefusal(broke, rules, 'north', { type: 'setResearchBoost', on: false })).toBeNull()
})

test('stopping sets the active project aside and the boost switches on and off', () => {
  let s = apply(start(), pick('crop_rotation_1'))
  s = apply(s, { type: 'stopResearch', category: 'production' })
  expect(s.research.north!.active).toEqual({})
  s = apply(s, { type: 'setResearchBoost', on: true })
  expect(s.research.north!.boost).toBe(true)
  s = apply(s, { type: 'setResearchBoost', on: false })
  expect(s.research.north!.boost).toBe(false)
})
