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

test('the placeholder world keeps its provinces and adds a lake, an island and a wasteland', () => {
  const { map } = content()
  const kinds = (kind: string) => map.provinces.filter((p) => p.kind === kind)
  expect(kinds('land')).toHaveLength(39)
  expect(kinds('wasteland')).toHaveLength(1)
  expect(kinds('sea')).toHaveLength(13)
  expect([map.width, map.height]).toEqual([4096, 2048])
  const capital = map.provinces.find((p) => p.id === map.capitalProvinceId)!
  expect([capital.id, capital.name, capital.owner]).toEqual([16, 'Lisco', 'test_realm_a'])

  const lake = map.provinces.at(-1)!
  expect(lake.name).toMatch(/^Lake /)
  expect(lake.neighbors).toHaveLength(1)
  const host = map.provinces[lake.neighbors[0]! - 1]!
  expect(host.pieces.some((piece) => piece.holes.length === 1)).toBe(true)
  expect(map.provinces[1]!.pieces).toHaveLength(2)
  expect(map.provinces.some((p) => p.features.includes('shore'))).toBe(true)
})

test('the scenario starts on 1 January 149', () => {
  expect(content().rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
  expect(content().text.t('date.format')).toBe('{day} {month} {year}')
})
