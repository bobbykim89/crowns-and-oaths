import { expect, test } from 'vitest'
import { defaultKeyBindings } from '../data/key-bindings'
import { hotkeyRows, placeholderProblem, splitPlaceholders } from './placeholders'

test('splits text around placeholders', () => {
  expect(splitPlaceholders('Press {key:panel.economy} now')).toEqual([
    'Press ',
    { kind: 'key', arg: 'panel.economy', raw: '{key:panel.economy}' },
    ' now',
  ])
  expect(splitPlaceholders('{table:hotkeys}')).toEqual([
    { kind: 'table', arg: 'hotkeys', raw: '{table:hotkeys}' },
  ])
  expect(splitPlaceholders('no placeholders')).toEqual(['no placeholders'])
})

test('checks kinds and arguments', () => {
  expect(placeholderProblem('key', 'panel.economy', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('table', 'hotkeys', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('key', 'panel.nope', defaultKeyBindings)).toMatch(/panel.nope/)
  expect(placeholderProblem('table', 'units', defaultKeyBindings)).toMatch(/units/)
  expect(placeholderProblem('cost', 'farm', defaultKeyBindings)).toMatch(/cost/)
})

test('hotkeyRows lists every action with all its keys and its coming note', () => {
  const rows = hotkeyRows(defaultKeyBindings)
  expect(rows).toHaveLength(Object.keys(defaultKeyBindings).length)
  expect(rows.find((r) => r.action === 'pan.up')).toEqual({
    action: 'pan.up',
    name: 'Move the map up',
    keys: ['Up', 'W'],
    note: null,
  })
  expect(rows.find((r) => r.action === 'game.quickSave')?.note).toBe('Coming in Phase 14')
})

test('names every object inherits are not actions', () => {
  for (const name of ['constructor', 'toString', 'hasOwnProperty']) {
    expect(placeholderProblem('key', name, defaultKeyBindings)).toMatch(name)
  }
})
