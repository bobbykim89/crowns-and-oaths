import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { heritageView } from './heritage-view'

const { rules, text } = await loadBaseContent()
const view = (country: string) => heritageView(rules, country, text)

test('every heritage has a name, a description and a line per effect', () => {
  expect(view('mercia')).toMatchObject({
    name: 'Island Nation',
    effects: ["Ships' gold and goods -10%", 'Ship build and refit days -10%'],
  })
  expect(view('leon')!.effects).toEqual([
    'Combat terrain penalties -10%',
    'Movement terrain cost -10%',
  ])
  expect(view('white_mountain')!.effects).toEqual([
    'Attack +10% for heavy cavalry',
    'Defense +10% for heavy cavalry',
    'Recruiting and upkeep gold +10% for heavy cavalry',
  ])
  expect(view('black_forest')!.effects).toEqual(['Attack +10% in Forest', 'Defense +10% in Forest'])
  expect(view('tavrakand')!.effects).toEqual([
    'Population growth +5% in North Kush, White Kush, Central Kush, West Kush, Southern Kush',
  ])
  expect(view('muberk')!.effects).toEqual([
    'Wait before integrating -10%',
    'Integration months -10%',
    'Integration gold -10%',
  ])
  expect(view('aidmir')!.effects).toEqual([
    '1 gold for each 1,000 people enslaved in a conquest',
    "Slaves' tax -25%",
  ])
  expect(view('seirone')!.effects).toEqual([])
  expect(view('seirone')!.description).not.toBe('')
  expect(view('ipiron')).toBeNull()
  for (const country of Object.keys(rules.heritage.of)) {
    const v = view(country)!
    for (const line of [v.name, v.description, ...v.effects]) {
      expect([country, line.includes('{')]).toEqual([country, false])
    }
    expect(v.effects).toHaveLength(rules.heritage.of[country]!.effects.length)
  }
})
