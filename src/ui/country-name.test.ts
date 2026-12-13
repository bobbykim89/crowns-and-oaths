import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { newGame, type GameState } from '../sim'
import { countryName, rulerTitles } from './country-name'

const { rules, text } = await loadBaseContent()

/** `country` styled as the Kush Empire. */
const styled = (g: GameState, country: string): GameState => ({
  ...g,
  countries: {
    ...g.countries,
    [country]: { ...g.countries[country]!, style: { name: 'kush_empire', titles: 'kushEmpire' } },
  },
})

test('a styled country is named by its style', () => {
  const g = newGame(rules, 1, 'madhyavar')
  expect(countryName(g, text, 'madhyavar')).toBe('Madhyavar')
  expect(countryName(styled(g, 'madhyavar'), text, 'madhyavar')).toBe('Kush Empire')
})

test("a ruler's titles are the style's, else the government's", () => {
  const g = newGame(rules, 1, 'madhyavar')
  expect(rulerTitles(g, rules, 'madhyavar')).toBe('kingdom')
  expect(rulerTitles(styled(g, 'madhyavar'), rules, 'madhyavar')).toBe('kushEmpire')
  expect(rulerTitles(g, rules, 'muberk_patriarchs')).toBe(
    rules.dynasty.realms.muberk_patriarchs?.government ?? 'none',
  )
})
