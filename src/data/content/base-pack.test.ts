import { expect, test } from 'vitest'
import { readPackFiles } from '../../app/main/pack-reader'
import { buildLibrary, validateWiki } from '../../wiki/library'
import { defaultKeyBindings } from '../key-bindings'
import { loadContent, type GameContent } from './load-content'

const result = loadContent(await readPackFiles('content/base'))

function content(): GameContent {
  if (!result.ok) throw new Error(result.problems.join('\n'))
  return result.content
}

test('the base pack loads with no problems', () => {
  expect(result.ok ? [] : result.problems).toEqual([])
})

test('its wiki is valid', () => {
  const { wiki } = content()
  expect(validateWiki(wiki.sources, wiki.topics, defaultKeyBindings, wiki.start)).toEqual([])
})

test('the controls and time articles ship, in order', () => {
  const { wiki } = content()
  expect(
    buildLibrary(wiki.sources, wiki.topics).topics.map((t) => t.articles.map((a) => a.id)),
  ).toEqual([
    ['using-the-wiki', 'moving-the-map', 'hotkeys', 'panels-and-menu', 'map-modes', 'game-speed'],
    ['calendar'],
  ])
})

test('the placeholder world is unchanged', () => {
  const { map } = content()
  expect(map.provinces.filter((p) => p.kind === 'land')).toHaveLength(40)
  expect(map.provinces.filter((p) => p.kind === 'sea')).toHaveLength(12)
  expect([map.width, map.height]).toEqual([4096, 2048])
  const capital = map.provinces.find((p) => p.id === map.capitalProvinceId)!
  expect([capital.id, capital.name, capital.owner]).toEqual([16, 'Lisco', 'test_realm_a'])
})

test('the scenario starts on 1 January 149', () => {
  expect(content().rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
  expect(content().text.t('date.format')).toBe('{day} {month} {year}')
})
