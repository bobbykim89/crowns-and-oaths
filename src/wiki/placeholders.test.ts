import { expect, test } from 'vitest'
import { defaultKeyBindings } from '../data/key-bindings'
import { placeholderProblem, splitPlaceholders } from './placeholders'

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
