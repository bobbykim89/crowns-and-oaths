import { expect, test } from 'vitest'
import { defaultKeyBindings } from '../data/key-bindings'
import { findDuplicateKeys, isTextEntryTarget, resolveAction, type KeyInput } from './keys'

const k = (p: Partial<KeyInput>): KeyInput => ({
  code: '',
  key: '',
  ctrl: false,
  alt: false,
  repeat: false,
  inTextField: false,
  ...p,
})
const resolve = (p: Partial<KeyInput>) => resolveAction(defaultKeyBindings, k(p))

test.each([
  ['KeyW', 'w', 'pan.up'],
  ['KeyA', 'a', 'pan.left'],
  ['KeyS', 's', 'pan.down'],
  ['KeyD', 'd', 'pan.right'],
  ['ArrowUp', 'ArrowUp', 'pan.up'],
  ['ArrowDown', 'ArrowDown', 'pan.down'],
  ['ArrowLeft', 'ArrowLeft', 'pan.left'],
  ['ArrowRight', 'ArrowRight', 'pan.right'],
  ['PageUp', 'PageUp', 'zoom.in'],
  ['PageDown', 'PageDown', 'zoom.out'],
  ['Space', ' ', 'speed.pause'],
  ['Escape', 'Escape', 'menu.escape'],
  ['Home', 'Home', 'camera.home'],
  ['F1', 'F1', 'mapMode.political'],
  ['F2', 'F2', 'mapMode.terrain'],
  ['F6', 'F6', 'mapMode.stability'],
  ['F7', 'F7', 'mapMode.legitimacy'],
  ['F11', 'F11', 'window.fullscreen'],
])('code %s (key %s) resolves to %s', (code, key, action) => {
  expect(resolve({ code, key })).toBe(action)
})

test.each([
  ['e', 'panel.economy'],
  ['g', 'panel.government'],
  ['f', 'panel.diplomacy'],
  ['t', 'panel.trade'],
  ['m', 'panel.military'],
  ['n', 'panel.navy'],
  ['r', 'panel.research'],
  ['c', 'panel.decisions'],
  ['h', 'panel.wiki'],
  ['l', 'panel.worldLog'],
  ['E', 'panel.economy'],
])('letter %s resolves to %s', (key, action) => {
  expect(resolve({ code: `Key${key.toUpperCase()}`, key })).toBe(action)
})

test.each([
  ['Equal', '=', 'zoom.in'],
  ['Equal', '+', 'zoom.in'],
  ['NumpadAdd', '+', 'zoom.in'],
  ['Minus', '-', 'zoom.out'],
  ['NumpadSubtract', '-', 'zoom.out'],
  ['Period', '.', 'speed.up'],
  ['Period', '>', 'speed.up'],
  ['Comma', ',', 'speed.down'],
  ['Comma', '<', 'speed.down'],
])('alternate key %s / %s resolves to %s', (code, key, action) => {
  expect(resolve({ code, key })).toBe(action)
})

test('digits match the physical key, so AZERTY needs no Shift', () => {
  expect(resolve({ code: 'Digit1', key: '&' })).toBe('speed.set1')
  expect(resolve({ code: 'Digit5', key: '(' })).toBe('speed.set5')
})

test('a physical-position match wins over a letter match (Dvorak: the D position types "e")', () => {
  expect(resolve({ code: 'KeyD', key: 'e' })).toBe('pan.right')
})

test('Ctrl+S and Cmd+S quick-save; plain S pans; other modifiers block plain bindings', () => {
  expect(resolve({ code: 'KeyS', key: 's', ctrl: true })).toBe('game.quickSave')
  expect(resolve({ code: 'KeyS', key: 's' })).toBe('pan.down')
  expect(resolve({ code: 'KeyE', key: 'e', ctrl: true })).toBeNull()
  expect(resolve({ code: 'KeyE', key: 'e', alt: true })).toBeNull()
})

test('unbound keys resolve to null', () => {
  expect(resolve({ code: 'KeyQ', key: 'q' })).toBeNull()
})

test('no key is bound to two actions in the default (QWERTY) table', () => {
  expect(findDuplicateKeys(defaultKeyBindings)).toEqual([])
})

test('findDuplicateKeys catches a clash between a physical and a letter binding', () => {
  expect(findDuplicateKeys({ ...defaultKeyBindings, 'panel.diplomacy': [{ key: 'd' }] })).toEqual([
    'd',
  ])
})

test.each([
  [{ tagName: 'INPUT', type: 'text' }, true],
  [{ tagName: 'INPUT', type: 'search' }, true],
  [{ tagName: 'INPUT' }, true],
  [{ tagName: 'TEXTAREA' }, true],
  [{ tagName: 'DIV', isContentEditable: true }, true],
  [{ tagName: 'INPUT', type: 'checkbox' }, false],
  [{ tagName: 'BUTTON' }, false],
  [{ tagName: 'DIV' }, false],
  [null, false],
])('isTextEntryTarget(%j) is %s', (target, expected) => {
  expect(isTextEntryTarget(target)).toBe(expected)
})
