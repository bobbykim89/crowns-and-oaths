import { expect, test } from 'vitest'
import { goBack, initialWikiNav, openArticle } from './nav'

test('starts on Using the wiki with no history', () => {
  expect(initialWikiNav).toEqual({ current: 'using-the-wiki', back: [] })
})

test('opening pushes the previous article; Back walks it back', () => {
  let n = openArticle(openArticle(initialWikiNav, 'a'), 'b')
  expect(n).toEqual({ current: 'b', back: ['using-the-wiki', 'a'] })
  n = goBack(n)
  expect(n).toEqual({ current: 'a', back: ['using-the-wiki'] })
})

test('opening the article already shown adds no step', () => {
  expect(openArticle(initialWikiNav, 'using-the-wiki')).toBe(initialWikiNav)
})

test('Back with no history changes nothing', () => {
  expect(goBack(initialWikiNav)).toBe(initialWikiNav)
})
