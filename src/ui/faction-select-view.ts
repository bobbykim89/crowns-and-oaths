import type { Country, Stars } from '../data/content/game-map'
import type { Text } from '../data/localization'
import { ageOf, goalOf, type GameRules, type GameState } from '../sim'
import { countryName } from './country-name'
import { personName, visibleTrait } from './family-view'
import { UI_TEXT } from './text-keys'

/** What faction select shows of a country on the start day. */
export interface FactionSummary {
  name: string
  /** Its ruler on the start day; null for a country with none. */
  ruler: { name: string; age: number; traits: string[] } | null
  /** Its faction's meters by name; null when it has none. */
  meter: string | null
  /** How hard its start is, 1-3; null when it can't be played. */
  stars: Stars | null
  /** Its goal's line; null when its faction has none. */
  goal: string | null
  playable: boolean
}

/** The countries a player can pick: the map data's playable ones. */
export function playableCountries(countries: readonly Country[]): ReadonlySet<string> {
  return new Set(countries.filter((c) => c.playable).map((c) => c.id))
}

/** `country` as the preview (the world Play will start) has it; `countries` are the map data's. */
export function factionSelectView(
  preview: GameState,
  rules: GameRules,
  text: Text,
  country: string,
  countries: readonly Country[],
): FactionSummary {
  const here = countries.find((c) => c.id === country)
  const ruler = preview.countries[country]?.dynasty?.ruler ?? null
  const faction = rules.factions.of[country]
  const meters = faction === undefined ? [] : (rules.factions.meters[faction] ?? [])
  const goal = goalOf(rules, country)
  const age = ruler === null ? 0 : ageOf(rules, ruler, preview.day)
  return {
    name: countryName(preview, text, country),
    ruler:
      ruler === null
        ? null
        : {
            name: personName(preview, text, rules, country, { ...ruler, role: 'ruler' }),
            age,
            traits: [visibleTrait(rules, ruler.trait, age, text)],
          },
    meter:
      meters.length === 0
        ? null
        : meters.map((m) => text.t(`meter.${m.id}.name`)).join(text.t(UI_TEXT.listSeparator)),
    stars: here?.stars ?? null,
    goal: goal === null || faction === undefined ? null : text.t(`faction.${faction}.goal`),
    playable: here?.playable ?? false,
  }
}
