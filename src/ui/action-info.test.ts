import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { comingNote } from './action-info'
import { actionNameKey } from './text-keys'

const { text } = await loadBaseContent()

test('actions have names in English', () => {
  expect(text.t(actionNameKey('panel.economy'))).toBe('Open Economy')
  expect(text.t(actionNameKey('mapMode.tradeRoutes'))).toBe('Trade routes map mode')
})

test('only actions whose buttons are disabled have a coming note', () => {
  expect(comingNote('game.quickSave')).toBeNull()
  expect(comingNote('mapMode.navalDominance')).toBeNull()
  expect(comingNote('mapMode.tradeRoutes')).toBeNull()
  expect(comingNote('mapMode.relationship')).toBeNull()
  expect(comingNote('mapMode.stability')).toBeNull()
  expect(comingNote('mapMode.terrain')).toBeNull()
  expect(comingNote('panel.economy')).toBeNull()
})
