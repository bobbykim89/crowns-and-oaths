import { expect, test } from 'vitest'
import { defaultKeyBindings, type ActionId } from '../data/key-bindings'
import {
  ACTION_GROUPS,
  assignKey,
  chordFor,
  chordIdentity,
  FIXED_ACTIONS,
  unboundActions,
} from './rebinding'

const press = (
  code: string,
  key: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {},
) => ({
  code,
  key,
  ctrl: mods.ctrl ?? false,
  alt: mods.alt ?? false,
  shift: mods.shift ?? false,
})

test('moving a taken key leaves the other action unbound', () => {
  const bindings = assignKey(defaultKeyBindings, 'panel.trade', 0, { key: 'e' }, null)
  expect(bindings['panel.trade']).toEqual([{ key: 'e' }])
  expect(bindings['panel.economy']).toEqual([])
  expect(unboundActions(bindings)).toEqual(['panel.economy'])
  expect(unboundActions(defaultKeyBindings)).toEqual([])
})

test('a slot replaces only itself, and extras go', () => {
  const zoom = assignKey(defaultKeyBindings, 'zoom.in', 1, { code: 'KeyZ' }, null)
  expect(zoom['zoom.in']).toEqual([{ key: '+' }, { code: 'KeyZ' }])
  // A slot past the chords there is adds one.
  expect(
    assignKey(defaultKeyBindings, 'panel.trade', 1, { key: 'y' }, null)['panel.trade'],
  ).toEqual([{ key: 't' }, { key: 'y' }])
  // The same key in both slots is kept once.
  const twice = assignKey(defaultKeyBindings, 'pan.up', 1, { code: 'ArrowUp' }, null)
  expect(twice['pan.up']).toEqual([{ code: 'ArrowUp' }])
})

test('on AZERTY a letter clashes with the position key that prints it', () => {
  const azerty = new Map([
    ['KeyW', 'z'],
    ['KeyZ', 'w'],
    ['KeyQ', 'a'],
    ['KeyA', 'q'],
  ])
  expect(chordIdentity({ code: 'KeyW' }, azerty)).toBe('z')
  expect(chordIdentity({ code: 'KeyW' }, null)).toBe('w')
  expect(chordIdentity({ key: 's', ctrl: true }, null)).toBe('ctrl+s')
  expect(chordIdentity({ code: 'F2' }, azerty)).toBe('F2')
  const moved = assignKey(defaultKeyBindings, 'panel.trade', 0, { key: 'z' }, azerty)
  expect(moved['pan.up']).toEqual([{ code: 'ArrowUp' }])
  const onlyW = assignKey(
    { ...defaultKeyBindings, 'pan.up': [{ code: 'KeyW' }] },
    'panel.trade',
    0,
    { key: 'z' },
    azerty,
  )
  expect(unboundActions(onlyW)).toEqual(['pan.up'])
  // With no layout, z is not W's letter.
  const qwerty = assignKey(defaultKeyBindings, 'panel.trade', 0, { key: 'z' }, null)
  expect(qwerty['pan.up']).toEqual(defaultKeyBindings['pan.up'])
  // Ctrl+S is not S.
  const save = assignKey(defaultKeyBindings, 'panel.trade', 0, { key: 's' }, null)
  expect(save['game.quickSave']).toEqual(defaultKeyBindings['game.quickSave'])
})

test('map movement and the speed digits are stored by position, the rest by letter', () => {
  expect(chordFor('pan.up', press('KeyZ', 'z'))).toEqual({ code: 'KeyZ' })
  expect(chordFor('speed.set1', press('Digit7', '7'))).toEqual({ code: 'Digit7' })
  expect(chordFor('panel.trade', press('KeyQ', 'a'))).toEqual({ key: 'a' })
  expect(chordFor('panel.trade', press('KeyK', 'K'))).toEqual({ key: 'k' })
  expect(chordFor('panel.trade', press('F2', 'F2'))).toEqual({ code: 'F2' })
  expect(chordFor('panel.trade', press('Space', ' '))).toEqual({ code: 'Space' })
  expect(chordFor('panel.trade', press('KeyK', 'k', { ctrl: true }))).toEqual({
    key: 'k',
    ctrl: true,
  })
})

test('a character typed with Shift is bound by position, so it clashes with the key it shares', () => {
  // AZERTY types 1 with Shift on the key that prints &, which speed.set1 holds by position.
  const azerty = new Map([['Digit1', '&']])
  const one = chordFor('panel.economy', press('Digit1', '1', { shift: true }))
  expect(one).toEqual({ code: 'Digit1' })
  const moved = assignKey(defaultKeyBindings, 'panel.economy', 0, one!, azerty)
  expect(moved['speed.set1']).toEqual([])
  // QWERTY's Shift+1 is "!", on the same key.
  const bang = chordFor('panel.economy', press('Digit1', '!', { shift: true }))
  expect(assignKey(defaultKeyBindings, 'panel.economy', 0, bang!, null)['speed.set1']).toEqual([])
  // A capital letter is still its letter, and Shift+. on QWERTY clashes with the . key.
  expect(chordFor('panel.trade', press('KeyK', 'K', { shift: true }))).toEqual({ key: 'k' })
  const greater = chordFor('panel.economy', press('Period', '>', { shift: true }))
  expect(greater).toEqual({ code: 'Period' })
  const period = assignKey(defaultKeyBindings, 'panel.economy', 0, greater!, null)
  expect(period['speed.up']).toEqual([{ key: '>' }])
})

test("Esc can't be rebound", () => {
  expect(chordFor('panel.trade', press('Escape', 'Escape'))).toBeNull()
  expect(chordFor('panel.trade', press('KeyK', 'k', { alt: true }))).toBeNull()
  for (const code of ['ShiftLeft', 'ControlRight', 'AltLeft', 'MetaLeft']) {
    expect(chordFor('panel.trade', press(code, code.replace(/Left|Right/, '')))).toBeNull()
  }
  expect(FIXED_ACTIONS.has('menu.escape')).toBe(true)
  expect(assignKey(defaultKeyBindings, 'menu.escape', 0, { key: 'q' }, null)).toBe(
    defaultKeyBindings,
  )
})

test('the groups hold every action once', () => {
  const grouped = ACTION_GROUPS.flatMap((g) => g.actions)
  expect(new Set(grouped).size).toBe(grouped.length)
  expect([...grouped].sort()).toEqual((Object.keys(defaultKeyBindings) as ActionId[]).sort())
  expect(ACTION_GROUPS.map((g) => g.id)).toEqual(['time', 'panels', 'map', 'game'])
})
