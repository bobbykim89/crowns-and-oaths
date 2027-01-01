import type { Country, Stars } from '../data/content/game-map'
import type { Text } from '../data/localization'
import {
  ageOf,
  goalOf,
  startReasons,
  type GameRules,
  type GameState,
  type StartReason,
} from '../sim'
import { countryName } from './country-name'
import { personName, visibleTrait } from './family-view'
import { luxuryNameKey, startReasonKey, UI_TEXT } from './text-keys'

/** What faction select shows of a country on the start day. */
export interface FactionSummary {
  name: string
  /** Its ruler on the start day; null for a country with none. */
  ruler: { name: string; age: number; traits: string[] } | null
  /** Its faction's meters by name; null when it has none. */
  meter: string | null
  /** How hard its start is, 1-3; null when it can't be played. */
  stars: Stars | null
  /** What makes its start harder, then easier, a line each. */
  harder: readonly string[]
  easier: readonly string[]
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
  const reasons = startReasons(preview, rules, country)
  const line = (reason: StartReason) => reasonLine(preview, text, reason)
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
    harder: reasons.harder.map(line),
    easier: reasons.easier.map(line),
    goal: goal === null || faction === undefined ? null : text.t(`faction.${faction}.goal`),
    playable: here?.playable ?? false,
  }
}

/** A reason a start is hard or easy, e.g. "Unfriendly: Aidmir, Muberk, Leon and 6 more". */
function reasonLine(preview: GameState, text: Text, reason: StartReason): string {
  const key = startReasonKey(reason.kind)
  const list = (items: readonly string[]) => items.join(text.t(UI_TEXT.listSeparator))
  switch (reason.kind) {
    case 'small':
    case 'breakaway':
    case 'large':
      return text.plural(key, reason.provinces)
    case 'unfriendly':
    case 'stronger':
    case 'friendly': {
      const few = list(reason.countries.map((c) => countryName(preview, text, c)))
      const names =
        reason.more === 0
          ? few
          : text.t(UI_TEXT.selectAndMore, { names: few, count: String(reason.more) })
      return reason.kind === 'unfriendly'
        ? text.t(key, { names })
        : text.plural(key, reason.countries.length + reason.more, { names })
    }
    case 'someOre':
      return text.t(key, { percent: String(reason.percent) })
    case 'luxuries':
      return text.t(key, { kinds: list(reason.kinds.map((k) => text.t(luxuryNameKey(k)))) })
    default:
      return text.t(key)
  }
}
