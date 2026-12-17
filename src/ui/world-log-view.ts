import { formatGameDate, type Text } from '../data/localization'
import { fromDayNumber, touchesPlayer, type GameRules, type GameState, type LogEntry } from '../sim'
import { countryName } from './country-name'
import { provinceNameKey, UI_TEXT } from './text-keys'

// The World log panel (L): what happened between countries, newest first, each line naming its countries.

export interface WorldLogRow {
  date: string
  text: string
  /** Whether it touches the player: theirs, an ally's or a pact partner's, or a neighbour's. */
  touches: boolean
  /** The country the line is about first, for the Diplomacy panel. */
  country: string
}

export interface WorldLogView {
  rows: readonly WorldLogRow[]
}

/** The countries an entry is about, the first first. */
function countriesOf(entry: LogEntry): readonly string[] {
  switch (entry.kind) {
    case 'warDeclared':
      return [...entry.attackers, ...entry.defenders]
    case 'peace': {
      const { attacker, defender } = entry.war
      const rest = [...entry.sides.attackers, ...entry.sides.defenders]
      return [attacker, defender, ...rest.filter((c) => c !== attacker && c !== defender)]
    }
    case 'separatePeace':
      return [entry.leaver, entry.with]
    case 'coalition':
      return [entry.against]
    case 'treatySigned':
      return [entry.a, entry.b]
    case 'treatyBroken':
      return [entry.breaker, entry.partner]
    case 'raid':
      return [entry.raider, entry.victim]
    case 'leftFederation':
      return [entry.member]
    case 'greatRevolt':
    case 'colonySettled':
    case 'decision':
      return [entry.country]
  }
}

/** An entry's line: "Aidmir declared war on Seirone, Dagoria". */
export function logLine(game: GameState, text: Text, entry: LogEntry): string {
  const { t } = text
  const name = (c: string) => countryName(game, text, c)
  const names = (list: readonly string[]) => list.map(name).join(t(UI_TEXT.listSeparator))
  switch (entry.kind) {
    case 'warDeclared':
      return t(UI_TEXT.logWarDeclared, {
        attackers: names(entry.attackers),
        defenders: names(entry.defenders),
      })
    case 'peace': {
      const { attacker, defender } = entry.war
      if (entry.winner === null) {
        return t(UI_TEXT.logPeaceWhite, { attacker: name(attacker), defender: name(defender) })
      }
      const loser = entry.winner === attacker ? defender : attacker
      const params = { winner: name(entry.winner), loser: name(loser) }
      if (entry.provinces.length === 0) return t(UI_TEXT.logPeaceWon, params)
      const province = (key: string) =>
        text.has(provinceNameKey(key)) ? t(provinceNameKey(key)) : key
      const provinces = entry.provinces.map(province).join(t(UI_TEXT.listSeparator))
      return t(UI_TEXT.logPeaceTook, { ...params, provinces })
    }
    case 'separatePeace':
      return t(UI_TEXT.logSeparatePeace, { leaver: name(entry.leaver), with: name(entry.with) })
    case 'coalition':
      return t(UI_TEXT.logCoalition, { country: name(entry.against) })
    case 'treatySigned':
      return t(UI_TEXT.logTreatySigned, {
        a: name(entry.a),
        b: name(entry.b),
        treaty: t(`treaty.${entry.treaty}.name`),
      })
    case 'treatyBroken':
      return t(UI_TEXT.logTreatyBroken, {
        breaker: name(entry.breaker),
        partner: name(entry.partner),
        treaty: t(`treaty.${entry.treaty}.name`),
      })
    case 'raid':
      return t(UI_TEXT.logRaid, {
        raider: name(entry.raider),
        victim: name(entry.victim),
        zone: text.has(provinceNameKey(entry.zone)) ? t(provinceNameKey(entry.zone)) : entry.zone,
      })
    case 'leftFederation':
      return t(UI_TEXT.logLeftFederation, { member: name(entry.member) })
    case 'greatRevolt': {
      const key = {
        rose: UI_TEXT.logGreatRevoltRose,
        beaten: UI_TEXT.logGreatRevoltBeaten,
        brokeAway: UI_TEXT.logGreatRevoltBrokeAway,
      }[entry.stage]
      return t(key, { cause: t(`greatRevolt.${entry.cause}.name`), country: name(entry.country) })
    }
    case 'colonySettled':
      return t(UI_TEXT.logColonySettled, {
        country: name(entry.country),
        province: text.has(provinceNameKey(entry.province))
          ? t(provinceNameKey(entry.province))
          : entry.province,
      })
    case 'decision':
      return t(UI_TEXT.logDecision, {
        country: name(entry.country),
        decision: t(`decision.${entry.decision}.name`),
      })
  }
}

/** The log as `player` reads it, newest first; with `onlyTouching`, only what touches them. */
export function worldLogView(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
  onlyTouching: boolean,
): WorldLogView {
  const as = game.player === player ? game : { ...game, player }
  const rows: WorldLogRow[] = []
  for (let i = game.log.length - 1; i >= 0; i--) {
    const entry = game.log[i]!
    const countries = countriesOf(entry)
    const touches = touchesPlayer(as, rules, countries)
    if (onlyTouching && !touches) continue
    rows.push({
      date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, entry.day)),
      text: logLine(game, text, entry),
      touches,
      country: countries[0]!,
    })
  }
  return { rows }
}
