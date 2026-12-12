import {
  factionLines,
  factionOf,
  FACTION_STATS,
  metersOf,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
} from '../sim'
import type { Text } from '../data/localization'
import { UI_TEXT } from './text-keys'

// A faction's lines in the tooltips: each meter's band, named for its meter, beside research's line.

/** An amount of `stat` as players read it: a percent stat as "+5%", an add stat as "+5". */
export function factionAmount(text: Text, stat: string, amount: Fixed): string {
  const percent = FACTION_STATS[stat] === 'percent'
  const value = percent ? Math.round(toNumber(amount) * 100) : toNumber(amount)
  return `${text.number(value, { decimals: 0, signed: true })}${percent ? '%' : ''}`
}

/** What a sum of `country`'s faction terms for `stat` goes by: the meters that change it, else the faction. */
export function factionLineName(
  rules: GameRules,
  country: string,
  stat: string,
  text: Text,
): string {
  const meters = metersOf(rules, country).filter((m) =>
    m.bands.some((b) => b.effects.some((e) => e.stat === stat)),
  )
  if (meters.length > 0) {
    return meters.map((m) => text.t(`meter.${m.id}.name`)).join(text.t(UI_TEXT.listSeparator))
  }
  const faction = factionOf(rules, country)
  return faction === null ? '' : text.t(`faction.${faction}.name`)
}

/** `country`'s faction lines for `stat` now: "Balance of Power +5%", one per meter that gives any. */
export function factionNotes(
  game: GameState,
  rules: GameRules,
  country: string,
  stat: string,
  text: Text,
): string[] {
  return factionLines(game, rules, country, stat).map((l) =>
    text.t(UI_TEXT.factionLine, {
      name: text.t(`meter.${l.meter}.name`),
      change: factionAmount(text, stat, l.amount),
    }),
  )
}
