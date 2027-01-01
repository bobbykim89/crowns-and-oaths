import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ageOf, newGame } from '../sim'
import { factionSelectView } from './faction-select-view'

const content = await loadBaseContent()
const { rules, text } = content
const preview = newGame(rules, 1, null, { ai: true })
const view = (country: string) =>
  factionSelectView(preview, rules, text, country, content.map.countries)

test("the preview's rulers are the game's", () => {
  const playable = content.map.countries.filter((c) => c.playable).map((c) => c.id)
  expect(playable).toHaveLength(17)
  for (const seed of [1, 2, 3]) {
    const seen = newGame(rules, seed, null, { ai: true })
    for (const country of playable) {
      const played = newGame(rules, seed, country, { ai: true })
      const ruler = (s: typeof seen) => {
        const r = s.countries[country]!.dynasty?.ruler
        return r && { given: r.given, born: r.born, trait: r.trait }
      }
      expect(ruler(played)).toEqual(ruler(seen))
    }
  }
})

test('the summary of a country', () => {
  const seirone = view('seirone')
  const ruler = preview.countries.seirone!.dynasty!.ruler
  expect(seirone.name).toBe('Seirone')
  expect(seirone.ruler!.name).toContain(text.t(`name.given.${ruler.given}`))
  expect(seirone.ruler!.age).toBe(ageOf(rules, ruler, preview.day))
  expect(seirone.ruler!.traits).toEqual([text.t(`trait.${ruler.trait}.name`)])
  expect(seirone.meter).toBe('Federation Dominance')
  expect(seirone.stars).toBe(1)
  expect(seirone.goal).toBe(text.t('faction.seirone.goal'))
  expect(seirone.playable).toBe(true)

  const kush = view('tavrakand')
  expect(kush.goal).toBe(text.t('faction.kush.goal'))
  expect(kush.stars).toBe(2)
  // Each Kush kingdom has its own.
  expect(view('gorvana').stars).toBe(3)
  expect(view('shvetapur').stars).toBe(1)

  const eccitia = view('eccitia')
  expect(eccitia.playable).toBe(false)
  expect(eccitia.stars).toBeNull()
})
