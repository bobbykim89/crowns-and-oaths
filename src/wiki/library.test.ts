import { afterEach, expect, test, vi } from 'vitest'
import { defaultKeyBindings } from '../data/key-bindings'
import type { WikiTopic } from '../data/wiki/topics'
import { buildLibrary, validateWiki, type ArticleSource } from './library'

const TOPICS: WikiTopic[] = [{ id: 'controls', title: 'Controls' }]

let nextOrder = 1
afterEach(() => {
  nextOrder = 1
  vi.restoreAllMocks()
})

/** A source with a valid header; `header` overrides its fields. */
function md(
  id: string,
  body: string,
  header: { topic?: string; order?: number } = {},
): ArticleSource {
  const topic = header.topic ?? 'controls'
  const order = header.order ?? nextOrder++
  return {
    id,
    source: `---\ntitle: ${id.toUpperCase()}\ntopic: ${topic}\norder: ${order}\n---\n\n${body}\n`,
  }
}

test('groups articles by topic in order and drops empty topics', () => {
  const lib = buildLibrary(
    [md('b', 'B', { order: 2 }), md('a', 'A', { order: 1 })],
    [...TOPICS, { id: 'economy', title: 'Economy' }],
  )
  expect(lib.topics.map((t) => [t.topic.id, t.articles.map((a) => a.id)])).toEqual([
    ['controls', ['a', 'b']],
  ])
  expect([...lib.articles.keys()].sort()).toEqual(['a', 'b'])
})

test('leaves out an article that fails to parse or names an unknown topic', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const lib = buildLibrary(
    [{ id: 'bad', source: 'no header' }, md('lost', 'x', { topic: 'nope' })],
    TOPICS,
  )
  expect(lib.articles.size).toBe(0)
  expect(lib.topics).toEqual([])
})

test.each([
  ['an unknown topic', () => [md('a', 'x', { topic: 'nope' })], /a: .*topic.*nope/],
  ['a duplicate id', () => [md('a', 'x'), md('a', 'y')], /a: .*duplicate/],
  [
    'a duplicate order',
    () => [md('a', 'x', { order: 1 }), md('b', 'y', { order: 1 })],
    /b: .*order 1/,
  ],
  ['a link to a missing article', () => [md('a', '[see](wiki:zzz)')], /a: .*zzz/],
  ['a web link', () => [md('a', '[see](https://example.com)')], /a: .*https:\/\/example\.com/],
  ['an unknown placeholder', () => [md('a', '{key:nope}')], /a: .*nope/],
  ['a placeholder inside a table', () => [md('a', '| A |\n|---|\n| {cost:x} |')], /a: .*cost/],
  ['a top-level heading', () => [md('a', '# Big')], /a: .*heading/],
  ['an image', () => [md('a', '![x](y.png)')], /a: .*image/],
  ['raw HTML', () => [md('a', '<b>x</b>')], /a: .*html/],
  ['a code block', () => [md('a', '    code')], /a: .*code/],
  ['a bad header', () => [{ id: 'a', source: 'no header' }], /a: .*header/],
  ['a placeholder with a space', () => [md('a', '{key: pan.up}')], /a: .*malformed.*\{key:/],
  ['a capitalized placeholder', () => [md('a', '{Key:pan.up}')], /a: .*malformed/],
  ['a placeholder with a bad character', () => [md('a', '{key:pan_up}')], /a: .*malformed/],
  ['an unclosed placeholder', () => [md('a', '{key:pan.up')], /a: .*malformed/],
  [
    'a table placeholder inside a sentence',
    () => [md('a', 'See {table:hotkeys} here.')],
    /a: .*own paragraph/,
  ],
  ['a table placeholder in a list', () => [md('a', '- {table:hotkeys}')], /a: .*own paragraph/],
  ['a table placeholder in bold', () => [md('a', '**{table:hotkeys}**')], /a: .*own paragraph/],
])('reports %s', (_, sources, message) => {
  const all = [...sources(), md('start', 'S', { order: 99 })]
  expect(validateWiki(all, TOPICS, defaultKeyBindings, 'start').join('\n')).toMatch(message)
})

test('reports a missing start article', () => {
  expect(validateWiki([md('a', 'x')], TOPICS, defaultKeyBindings, 'start')).toContain(
    'start: the start article is missing',
  )
})

test('a clean wiki has no problems', () => {
  const ok = md(
    'start',
    '## Part\n\n**B** *i* [l](wiki:start) {key:panel.economy}\n\n- one\n- two\n\n1. a\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n{table:hotkeys}',
  )
  expect(validateWiki([ok], TOPICS, defaultKeyBindings, 'start')).toEqual([])
})
