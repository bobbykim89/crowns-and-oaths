import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { defaultKeyBindings } from '../data/key-bindings'
import { defaultKeys } from '../ui/hotkey-label'
import { loadContent, type GameContent } from '../data/content/load-content'
import { TEST_SCENARIO, testPack, testPackWith } from '../data/content/test-pack'
import {
  buildingRows,
  countryRows,
  hotkeyRows,
  placeholderProblem,
  speedRows,
  splitPlaceholders,
} from './placeholders'

const base = await loadBaseContent()
const { text } = base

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
  expect(placeholderProblem('table', 'buildings', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('key', 'panel.nope', defaultKeyBindings)).toMatch(/panel.nope/)
  expect(placeholderProblem('table', 'units', defaultKeyBindings)).toMatch(/units/)
  expect(placeholderProblem('cost', 'farm', defaultKeyBindings)).toMatch(/cost/)
})

test('hotkeyRows lists every action with all its keys and its coming note', () => {
  const rows = hotkeyRows(defaultKeys, text)
  expect(rows).toHaveLength(Object.keys(defaultKeyBindings).length)
  expect(rows.find((r) => r.action === 'pan.up')).toEqual({
    action: 'pan.up',
    name: 'Move the map up',
    keys: ['Up', 'W'],
    note: null,
  })
  // The quick save works since Phase 14: no note.
  expect(rows.find((r) => r.action === 'game.quickSave')?.note).toBeNull()
})

test('names every object inherits are not actions', () => {
  for (const name of ['constructor', 'toString', 'hasOwnProperty']) {
    expect(placeholderProblem('key', name, defaultKeyBindings)).toMatch(name)
  }
})

test('time placeholders', () => {
  expect(placeholderProblem('table', 'speeds', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('table', 'terrains', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('date', 'start', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('date', 'today', defaultKeyBindings)).toMatch(/today/)
})

test('speed rows come from the data', () => {
  expect(
    speedRows([0.5, 1, 2, 5, 10], text).map((r) => [r.speed, r.daysPerSecond, r.perDay]),
  ).toEqual([
    [1, 0.5, '2 seconds'],
    [2, 1, '1 second'],
    [3, 2, '0.5 seconds'],
    [4, 5, '0.2 seconds'],
    [5, 10, '0.1 seconds'],
  ])
})

function testContent(files = testPack()): GameContent {
  const result = loadContent(files)
  if (!result.ok) throw new Error(result.problems.join('\n'))
  return result.content
}

test('countryRows lists every country with its capital and land provinces, in file order', () => {
  expect(countryRows(testContent())).toEqual([
    {
      id: 'north',
      name: 'Northmark',
      color: '#112233',
      capital: 'Alder',
      provinces: 2,
      playable: true,
    },
    {
      id: 'south',
      name: 'Southvale',
      color: '#445566',
      capital: 'Cairn',
      provinces: 1,
      playable: false,
    },
    // A dormant country is listed too, with nothing until it wakes.
    {
      id: 'rebelland',
      name: 'Rebelland',
      color: '#778899',
      capital: null,
      provinces: 0,
      playable: false,
    },
  ])
})

test('a country without a capital is still listed, with none', () => {
  const files = testPackWith('scenarios/149/scenario.json', TEST_SCENARIO, (s) => {
    delete (s.capitals as Record<string, string>).south
    delete s.buildings.c // a royal palace needs a capital
  })
  expect(countryRows(testContent(files))[1]).toMatchObject({ id: 'south', capital: null })
})

test('the countries table is a known table', () => {
  expect(placeholderProblem('table', 'countries', defaultKeyBindings)).toBeNull()
})

test('buildingRows lists every building from the data, then raising infrastructure', () => {
  const rows = buildingRows(base)
  expect(rows.map((r) => r.id)).toEqual([
    ...base.rules.buildings.map((b) => b.id),
    'infrastructure',
  ])
  expect(rows.find((r) => r.id === 'mine')).toMatchObject({
    name: 'Mine',
    gold: 60,
    goods: 40,
    days: 150,
    upkeep: 0,
  })
  expect(rows.find((r) => r.id === 'tax_office')!.upkeep).toBe(0.5)
  expect(rows.at(-1)).toMatchObject({
    name: 'Raise infrastructure',
    gold: 50,
    goods: 20,
    days: 180,
    upkeep: 0,
  })
  expect(rows.every((r) => r.effect !== '' && r.where !== '')).toBe(true)
})
