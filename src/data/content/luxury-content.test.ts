import { expect, test } from 'vitest'
import { fixed } from '../../sim'
import { contentInLanguage, loadContent, type ContentResult } from './load-content'
import { TEST_LUXURIES, TEST_PROVINCES, testPack, testPackWith } from './test-pack'

const LUXURIES = 'common/luxuries.json'
const PROVINCES = 'map/provinces.json'

const problems = (result: ContentResult) => (result.ok ? [] : result.problems)

const provincesWith = (edit: (file: typeof TEST_PROVINCES) => void) =>
  loadContent(testPackWith(PROVINCES, TEST_PROVINCES, edit))

const luxuriesWith = (edit: (file: typeof TEST_LUXURIES) => void) =>
  loadContent(testPackWith(LUXURIES, TEST_LUXURIES, edit))

test("a province's luxury reaches the rules and the map, and one without has none", () => {
  const result = provincesWith((m) => (m.provinces[0]!.luxury = 'spices'))
  if (!result.ok) throw new Error(result.problems.join('\n'))
  const { rules, map } = result.content
  expect(rules.provinces.map((p) => p.luxury)).toEqual(['spices', null, null])
  expect(map.provinces.map((p) => p.luxury)).toEqual(['spices', null, null, null, null])
  expect(rules.luxuries).toEqual({ guildPerDay: fixed(15), kinds: ['spices', 'furs'] })
  expect(map.luxuries).toEqual([
    { id: 'spices', name: 'Spices', color: '#c06020' },
    { id: 'furs', name: 'Furs', color: '#705040' },
  ])
})

test('a province with an unknown luxury, or one at sea, is reported', () => {
  expect(problems(provincesWith((m) => (m.provinces[0]!.luxury = 'salt')))).toContain(
    `${PROVINCES}: provinces.0.luxury: unknown luxury "salt"`,
  )
  expect(problems(provincesWith((m) => (m.provinces[3]!.luxury = 'spices')))).toContain(
    `${PROVINCES}: provinces.3.luxury: only land provinces have a luxury`,
  )
})

test('a duplicate kind is reported', () => {
  const found = problems(luxuriesWith((f) => f.kinds.push({ id: 'furs', color: '#111111' })))
  expect(found).toEqual([`${LUXURIES}: kinds.2.id: duplicate luxury "furs"`])
})

test('a kind with no name is reported', () => {
  const found = problems(luxuriesWith((f) => f.kinds.push({ id: 'salt', color: '#111111' })))
  expect(found).toEqual(['localization/en: luxury.salt.name: missing'])
})

test("another language renames the map's luxuries", () => {
  const result = loadContent(
    testPack({
      'localization/fr/test.yaml':
        'language: { name: Français }\nluxury:\n  spices: { name: Épices }\n',
    }),
  )
  if (!result.ok) throw new Error(result.problems.join('\n'))
  const names = contentInLanguage(result.content, 'fr').map.luxuries.map((l) => l.name)
  expect(names).toEqual(['Épices', 'Furs'])
})
