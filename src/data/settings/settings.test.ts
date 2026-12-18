import { expect, test } from 'vitest'
import { defaultKeyBindings } from '../key-bindings'
import { bindingsWith, defaultSettings, overridesOf, parseSettings } from './settings'

test('a missing or damaged file gives the defaults', () => {
  expect(defaultSettings).toEqual({ keys: {}, fullscreen: false, autosave: true, language: 'en' })
  for (const raw of [null, undefined, 'text', [], 7])
    expect(parseSettings(raw)).toEqual(defaultSettings)
  // A bad field takes its default; the others are kept.
  expect(parseSettings({ fullscreen: 'yes', autosave: false })).toEqual({
    ...defaultSettings,
    autosave: false,
  })
  expect(parseSettings({ keys: 'k', language: 3 })).toEqual(defaultSettings)
})

test('a good file is kept', () => {
  const file = {
    keys: { 'panel.economy': [{ key: 'k' }], 'pan.up': [{ code: 'KeyZ' }, { code: 'ArrowUp' }] },
    fullscreen: true,
    autosave: false,
    language: 'xx',
  }
  expect(parseSettings(file)).toEqual(file)
})

test("keys a file can't change are dropped", () => {
  const settings = parseSettings({
    keys: {
      'menu.escape': [{ code: 'KeyQ' }],
      'no.such': [{ key: 'x' }],
      'panel.trade': [],
      'panel.wiki': [{ code: 'Escape' }],
      'panel.economy': [{ key: 'k', shift: true }],
      'panel.navy': [{ key: 'j' }],
    },
  })
  expect(settings.keys).toEqual({ 'panel.navy': [{ key: 'j' }] })
  expect(bindingsWith(parseSettings({ keys: { 'menu.escape': [{ code: 'KeyQ' }] } }).keys)).toEqual(
    defaultKeyBindings,
  )
})

test("the player's keys sit on top of the table, and overridesOf finds them again", () => {
  const bindings = bindingsWith({ 'panel.economy': [{ key: 'k' }] })
  expect(bindings['panel.economy']).toEqual([{ key: 'k' }])
  expect(bindings['pan.up']).toEqual(defaultKeyBindings['pan.up'])
  expect(overridesOf(bindings)).toEqual({ 'panel.economy': [{ key: 'k' }] })
  expect(overridesOf(defaultKeyBindings)).toEqual({})
})
