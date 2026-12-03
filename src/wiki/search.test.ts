import { expect, test } from 'vitest'
import { defaultKeyBindings } from '../data/key-bindings'
import { loadBaseContent } from '../../tests/support/base-content'
import { buildLibrary } from './library'
import { createWiki } from './search'

const content = await loadBaseContent()
const wiki = createWiki(
  buildLibrary(content.wiki.sources, content.wiki.topics),
  defaultKeyBindings,
  content,
)
const ids = (q: string) => wiki.search(q).map((h) => h.id)

test('an exact title ranks first', () => expect(ids('hotkeys')[0]).toBe('hotkeys'))
test('a prefix finds it', () => expect(ids('hotk')[0]).toBe('hotkeys'))
test('a typo finds it', () => expect(ids('hotkys')[0]).toBe('hotkeys'))

test('key names are searchable', () => {
  expect(ids('esc')).toContain('panels-and-menu')
  expect(ids('space')).toContain('game-speed')
})

test('title matches outrank body matches', () => {
  expect(ids('map').slice(0, 2).sort()).toEqual(['map-modes', 'moving-the-map'])
})

test('nonsense and blank queries find nothing; punctuation does not throw', () => {
  expect(ids('xqzvw')).toEqual([])
  expect(ids('   ')).toEqual([])
  expect(() => ids('+ ( [')).not.toThrow()
})

test('hits carry the title and the topic title', () => {
  expect(wiki.search('hotkeys')[0]).toEqual({ id: 'hotkeys', title: 'Hotkeys', topic: 'Controls' })
})
