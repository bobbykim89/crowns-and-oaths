import { expect, test } from 'vitest'
import { goBack, initialWikiNav, openArticle } from './nav'

const start = initialWikiNav('using-the-wiki')

test('starts on the start article with no history', () => {
  expect(start).toEqual({ current: 'using-the-wiki', back: [] })
})

test('opening pushes the previous article; Back walks it back', () => {
  let n = openArticle(openArticle(start, 'a'), 'b')
  expect(n).toEqual({ current: 'b', back: ['using-the-wiki', 'a'] })
  n = goBack(n)
  expect(n).toEqual({ current: 'a', back: ['using-the-wiki'] })
})

test('opening the article already shown adds no step', () => {
  expect(openArticle(start, 'using-the-wiki')).toBe(start)
})

test('Back with no history changes nothing', () => {
  expect(goBack(start)).toBe(start)
})
