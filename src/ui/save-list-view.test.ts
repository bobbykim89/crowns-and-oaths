import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { newGame } from '../sim'
import { newSaveHeader, type SaveHeader, type SaveStamp } from '../data/saves/save-file'
import { defaultSaveName, saveRows } from './save-list-view'

const content = await loadBaseContent()
const stamp: SaveStamp = { game: '0.1.0', pack: '0.1.0', build: 'test' }
const game = newGame(content.rules, 1, 'seirone')
const header = (over: Partial<SaveHeader>): SaveHeader => ({
  ...newSaveHeader(game, stamp, 'manual', 'Mine', 1_000),
  ...over,
})

test('rows come newest first, marked by kind, with the country and date', () => {
  const rows = saveRows(
    [
      { file: 'save-0000000000000000.crowns', header: header({ savedAt: 1_000 }) },
      { file: 'quick.crowns', header: header({ kind: 'quick', name: 'Q', savedAt: 3_000 }) },
      {
        file: 'autosave-1.crowns',
        header: header({ kind: 'auto', name: 'A', country: 'leon', savedAt: 2_000 }),
      },
    ],
    content,
    stamp,
  )
  expect(rows.map((r) => [r.file, r.kind])).toEqual([
    ['quick.crowns', 'Quick save'],
    ['autosave-1.crowns', 'Autosave'],
    ['save-0000000000000000.crowns', null],
  ])
  expect(rows[1]).toMatchObject({
    name: 'A',
    country: 'Leon',
    date: '1 January 149',
    refusal: null,
  })
  expect(rows[2]!.savedAt).toBe(`Saved ${content.text.dateTime(1_000)}`)
})

test('a refused save shows its reason, and a damaged one sorts last as "Unreadable save"', () => {
  const rows = saveRows(
    [
      { file: 'autosave-1.crowns', header: null },
      { file: 'autosave-2.crowns', header: header({ game: '0.0.9', savedAt: 4 }) },
      { file: 'autosave-3.crowns', header: header({ pack: '0.0.9', savedAt: 3 }) },
      { file: 'quick.crowns', header: header({ build: 'other', savedAt: 2 }) },
      { file: 'save-0000000000000000.crowns', header: { name: 'half' } },
    ],
    content,
    stamp,
  )
  expect(rows.map((r) => r.refusal)).toEqual([
    'Made with version 0.0.9; this is 0.1.0',
    'Made with base pack version 0.0.9; this is 0.1.0',
    'Made with another build of the game',
    'This file is damaged',
    'This file is damaged',
  ])
  expect(rows[4]).toMatchObject({
    name: 'Unreadable save',
    country: null,
    date: null,
    savedAt: null,
    kind: null,
  })
})

test('the default name is the country and the date', () => {
  expect(defaultSaveName(game, content)).toBe('Seirone, 1 January 149')
})

test('a header whose time or day is out of range is a damaged row, and the others still list', () => {
  const rows = saveRows(
    [
      { file: 'autosave-1.crowns', header: header({ savedAt: 1e20 }) },
      { file: 'autosave-2.crowns', header: header({ day: 1e300 }) },
      { file: 'autosave-3.crowns', header: header({ savedAt: -1 }) },
      { file: 'quick.crowns', header: header({ savedAt: 2 }) },
    ],
    content,
    stamp,
  )
  expect(rows.map((r) => [r.file, r.refusal])).toEqual([
    ['quick.crowns', null],
    ['autosave-1.crowns', 'This file is damaged'],
    ['autosave-2.crowns', 'This file is damaged'],
    ['autosave-3.crowns', 'This file is damaged'],
  ])
})
