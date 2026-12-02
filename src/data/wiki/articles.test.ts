import { expect, test } from 'vitest'
import { buildLibrary, validateWiki } from '../../wiki/library'
import { defaultKeyBindings } from '../key-bindings'
import { articleSources } from './articles'
import { WIKI_START_ARTICLE, WIKI_TOPICS } from './topics'

test('the bundled articles are valid', () => {
  expect(validateWiki(articleSources, WIKI_TOPICS, defaultKeyBindings, WIKI_START_ARTICLE)).toEqual(
    [],
  )
})

test('the controls and time articles ship, in order', () => {
  expect(
    buildLibrary(articleSources, WIKI_TOPICS).topics.map((t) => t.articles.map((a) => a.id)),
  ).toEqual([
    ['using-the-wiki', 'moving-the-map', 'hotkeys', 'panels-and-menu', 'map-modes', 'game-speed'],
    ['calendar'],
  ])
})
