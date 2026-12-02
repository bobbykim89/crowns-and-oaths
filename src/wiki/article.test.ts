import { expect, test } from 'vitest'
import { parseArticle } from './article'

const src =
  '---\ntitle: Moving the map\ntopic: controls\norder: 1\nkeywords: camera, pan , zoom\n---\n\nHold **right**.\n'

test('parses the header and tokenizes the body', () => {
  const a = parseArticle('moving-the-map', src)
  expect(a).toMatchObject({
    id: 'moving-the-map',
    title: 'Moving the map',
    topic: 'controls',
    order: 1,
    keywords: ['camera', 'pan', 'zoom'],
  })
  expect(a.tokens.find((t) => t.type !== 'space')?.type).toBe('paragraph')
})

test('keywords are optional', () => {
  expect(parseArticle('x', src.replace('keywords: camera, pan , zoom\n', '')).keywords).toEqual([])
})

test('CRLF line endings parse the same as LF', () => {
  expect(parseArticle('x', src.replaceAll('\n', '\r\n'))).toEqual(parseArticle('x', src))
})

test.each([
  ['no header', 'Just text', /header/],
  ['an unclosed header', '---\ntitle: A\n', /header/],
  ['a missing title', src.replace('title: Moving the map\n', ''), /title/],
  ['an order that is not a whole number', src.replace('order: 1', 'order: first'), /order/],
  ['a line without a colon', src.replace('order: 1', 'order 1'), /order 1/],
  ['an unknown header key', src.replace('order: 1', 'order: 1\nauthor: me'), /author/],
])('rejects %s', (_, source, message) => {
  expect(() => parseArticle('x', source)).toThrow(message)
})
