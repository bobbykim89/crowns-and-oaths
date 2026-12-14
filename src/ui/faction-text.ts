import {
  factionLines,
  provinceFactionLines,
  factionOf,
  FACTION_STATS,
  metersOf,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
} from '../sim'
import type { Text } from '../data/localization'
import { statText } from './research-view'
import { UI_TEXT } from './text-keys'
import { countryName } from './country-name'

// A faction's lines in the tooltips: each meter's band, named for its meter, beside research's line.

/** An amount of `stat` as players read it: a percent stat as "+5%", an add stat as "+5". */
export function factionAmount(text: Text, stat: string, amount: Fixed): string {
  const percent = FACTION_STATS[stat] === 'percent'
  const value = percent ? Math.round(toNumber(amount) * 100) : toNumber(amount)
  return `${text.number(value, { decimals: 0, signed: true })}${percent ? '%' : ''}`
}

/** The stats a faction changes that research doesn't name. */
const FACTION_STAT_TEXT: Readonly<Record<string, string>> = {
  'stability.target': UI_TEXT.factionStatStability,
  'trade.income': UI_TEXT.factionStatTradeIncome,
  'revolt.risk': UI_TEXT.factionStatRevoltRisk,
  luxuries: UI_TEXT.factionStatLuxuries,
  production: UI_TEXT.factionStatProduction,
}

/** A faction stat's change as "Army attack +10%" or "Stability target +5". */
export function factionStatText(text: Text, rules: GameRules, stat: string, amount: Fixed): string {
  const key = FACTION_STAT_TEXT[stat]
  if (key === undefined) return statText(text, rules, stat, amount)
  return text.t(key, { amount: factionAmount(text, stat, amount) })
}

/** Points with a sign, whole or to a tenth: "+10", "+0.5". */
export function signedPoints(text: Text, amount: Fixed): string {
  const value = toNumber(amount)
  return text.number(value, { decimals: Number.isInteger(value) ? 0 : 1, signed: true })
}

/** A country's name, or, for an id that is no country, a faction's. */
export function countryOrFactionName(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
): string {
  return rules.countries.includes(id) ? countryName(game, text, id) : text.t(`faction.${id}.name`)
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

/**
 * `country`'s faction lines for `stat` now: "Balance of Power +5%", one per meter that gives any, then the
 * bonuses its decisions hold, under the faction's name: "Kush +10%". The player's country only, as the
 * bonuses count only for it.
 */
export function factionNotes(
  game: GameState,
  rules: GameRules,
  country: string,
  stat: string,
  text: Text,
): string[] {
  const lines = factionLines(game, rules, country, stat).map((l) =>
    text.t(UI_TEXT.factionLine, {
      name: text.t(`meter.${l.meter}.name`),
      change: factionAmount(text, stat, l.amount),
    }),
  )
  const held = country === game.player ? (game.factions[country]?.bonuses[stat] ?? 0) : 0
  const faction = factionOf(rules, country)
  if (held !== 0 && faction !== null) {
    lines.push(
      text.t(UI_TEXT.factionLine, {
        name: text.t(`faction.${faction}.name`),
        change: factionAmount(text, stat, held),
      }),
    )
  }
  return lines
}

/**
 * The lines of the player's meters that reach `province` alone for `stat` (the bond on a colony): "Bond with
 * Colonies +25%"; luxuries as "Bond with Colonies: luxuries +25%".
 */
export function provinceFactionNotes(
  game: GameState,
  rules: GameRules,
  province: string,
  stat: string,
  text: Text,
): string[] {
  const key = stat === 'luxuries' ? UI_TEXT.factionLuxuriesLine : UI_TEXT.factionLine
  return provinceFactionLines(game, rules, province, stat).map((l) =>
    text.t(key, {
      name: text.t(`meter.${l.meter}.name`),
      change: factionAmount(text, stat, l.amount),
    }),
  )
}
