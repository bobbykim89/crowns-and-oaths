import { expect, test } from 'vitest'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import { ACTION_NAMES, comingNote } from './action-info'

test('every action has a name', () => {
  for (const action of Object.keys(defaultKeyBindings) as ActionId[]) {
    expect(ACTION_NAMES[action].length).toBeGreaterThan(0)
  }
  expect(ACTION_NAMES['panel.economy']).toBe('Open Economy')
  expect(ACTION_NAMES['mapMode.tradeRoutes']).toBe('Trade routes map mode')
})

test('only actions whose buttons are disabled have a coming note', () => {
  expect(comingNote('game.quickSave')).toBe('Coming in Phase 14')
  expect(comingNote('mapMode.stability')).toBe('Coming in a later phase')
  expect(comingNote('mapMode.terrain')).toBeNull()
  expect(comingNote('panel.economy')).toBeNull()
})
