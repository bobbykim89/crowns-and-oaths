import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { comingNote } from './action-info'
import { actionNameKey, UI_TEXT } from './text-keys'

const { text } = await loadBaseContent()

test('actions have names in English', () => {
  expect(text.t(actionNameKey('panel.economy'))).toBe('Open Economy')
  expect(text.t(actionNameKey('mapMode.tradeRoutes'))).toBe('Trade routes map mode')
})

test('only actions whose buttons are disabled have a coming note', () => {
  expect(comingNote('game.quickSave')).toBe(UI_TEXT.comingPhase14)
  expect(text.t(comingNote('game.quickSave')!)).toBe('Coming in Phase 14')
  expect(text.t(comingNote('mapMode.navalDominance')!)).toBe('Coming in a later phase')
  expect(comingNote('mapMode.tradeRoutes')).toBeNull()
  expect(comingNote('mapMode.relationship')).toBeNull()
  expect(comingNote('mapMode.stability')).toBeNull()
  expect(comingNote('mapMode.terrain')).toBeNull()
  expect(comingNote('panel.economy')).toBeNull()
})
