import type { Text } from '../data/localization'
import {
  bandOf,
  factionLines,
  meterCauses,
  metersOf,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
  type MeterInput,
  type MeterRules,
} from '../sim'
import { decisionsView, type DecisionRowView } from './decisions-view'
import type { StatView } from './economy-view'
import { factionStatText, signedPoints } from './faction-text'
import { UI_TEXT } from './text-keys'

// The Faction panel and the top bar's meter: each of the player's meters with its value, its band and what
// the band gives, what moves it each month, and the faction's own decisions.

export interface MeterView {
  id: string
  name: string
  /** "72.5" */
  value: string
  /** This month's change on the 1st: "+0.5"; null when nothing moves it. */
  change: string | null
  /** "Drift +0.2", "A quarrel at court (lean) +0.5". */
  causes: string[]
  /** The band it is in: "Emperor strong". */
  band: string
  /** What the band gives now: "Attack +10%". */
  effects: string[]
  /**
   * Each band by its lower edge, in points; `share` is its part of the whole range (min to max), the range
   * `position` is on, so the mark falls inside the lit band; `current` is the band the value is in.
   */
  scale: { from: number; name: string; share: number; current: boolean }[]
  /** Where the value stands in the range, 0..1. */
  position: number
}

export interface FactionView {
  meters: MeterView[]
  /** The decisions only the faction has (Restore the Empire, the Royal Prerogative …). */
  decisions: DecisionRowView[]
}

/** The name of each thing that moves a meter, but a lean (named by its source). */
const CAUSE_TEXT: Record<MeterInput['kind'] | 'drift', string> = {
  drift: UI_TEXT.factionCauseDrift,
  perActiveTradeRoute: UI_TEXT.factionCauseRoutes,
  raids: UI_TEXT.factionCauseRaids,
  warLean: UI_TEXT.factionCauseWar,
}

/** Points as the meter shows them: whole, or to a tenth. */
function points(text: Text, value: Fixed): string {
  const n = toNumber(value)
  return text.number(n, { decimals: Number.isInteger(n) ? 0 : 1 })
}

/** What a cause of a meter's move is called: "Drift", "Raids", "A quarrel at court (lean)". */
function causeName(game: GameState, text: Text, country: string, meter: string, cause: string) {
  const { t } = text
  if (cause !== 'lean') return t(CAUSE_TEXT[cause as MeterInput['kind'] | 'drift'])
  const source = game.factions[country]?.meters[meter]?.lean?.source
  if (!source || (source.from !== 'event' && source.from !== 'decision')) {
    return t(UI_TEXT.factionCauseLean)
  }
  const name =
    source.from === 'event' ? t(`event.${source.id}.title`) : t(`decision.${source.id}.name`)
  return t(UI_TEXT.factionCauseLeanFrom, { name })
}

function meterView(game: GameState, rules: GameRules, country: string, m: MeterRules, text: Text) {
  const { t } = text
  const value = game.factions[country]?.meters[m.id]?.value ?? m.start
  const band = bandOf(rules, country, m.id, value)
  const causes = meterCauses(game, rules, country, m.id)
  const total = causes.reduce((sum, c) => sum + c.amount, 0)
  // The stats the current band names, in its order, each with what it gives now.
  const stats = [...new Set(m.bands[band.index]?.effects.map((e) => e.stat) ?? [])]
  const effects = stats.flatMap((stat) => {
    const line = factionLines(game, rules, country, stat).find((l) => l.meter === m.id)
    return line ? [factionStatText(text, rules, stat, line.amount)] : []
  })
  return {
    id: m.id,
    name: t(`meter.${m.id}.name`),
    value: points(text, value),
    change: total === 0 ? null : signedPoints(text, total),
    causes: causes.map((c) =>
      t(UI_TEXT.factionLine, {
        name: causeName(game, text, country, m.id, c.cause),
        change: signedPoints(text, c.amount),
      }),
    ),
    causeRows: causes.map((c) => ({
      label: causeName(game, text, country, m.id, c.cause),
      value: signedPoints(text, c.amount),
    })),
    band: t(`meter.${m.id}.band.${band.index}`),
    effects,
    scale: m.bands.map((b, i) => {
      // The first band starts at min, whatever its edge says; the last ends at max.
      const from = i === 0 ? m.min : b.from
      const to = m.bands[i + 1]?.from ?? m.max
      return {
        from: toNumber(b.from),
        name: t(`meter.${m.id}.band.${i}`),
        share: m.max > m.min ? Math.max(0, to - from) / (m.max - m.min) : 0,
        current: i === band.index,
      }
    }),
    position: m.max > m.min ? (value - m.min) / (m.max - m.min) : 0,
    direction: total > 0 ? ('up' as const) : total < 0 ? ('down' as const) : ('none' as const),
  }
}

/** The player's Faction panel; null when its faction has no meter. */
export function factionView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): FactionView | null {
  const meters = metersOf(rules, player)
  if (meters.length === 0) return null
  const own = new Set(rules.decisions.filter((d) => d.who !== null).map((d) => d.id))
  return {
    meters: meters.map((m) => {
      const v = meterView(game, rules, player, m, text)
      return {
        id: v.id,
        name: v.name,
        value: v.value,
        change: v.change,
        causes: v.causes,
        band: v.band,
        effects: v.effects,
        scale: v.scale,
        position: v.position,
      }
    }),
    decisions: decisionsView(game, rules, player, text).filter((row) => own.has(row.id)),
  }
}

/** The top bar's faction meter: the player's first meter, its month's change and a tooltip; null for none. */
export function topBarMeter(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): StatView | null {
  const m = metersOf(rules, player)[0]
  if (!m) return null
  const { t } = text
  const v = meterView(game, rules, player, m, text)
  return {
    id: 'faction',
    text:
      v.change === null
        ? t(UI_TEXT.factionTopBarStill, { name: v.name, value: v.value })
        : t(UI_TEXT.factionTopBar, { name: v.name, value: v.value, change: v.change }),
    change: v.change,
    direction: v.direction,
    greyed: false,
    breakdown: {
      title: t(UI_TEXT.factionTopBarTitle, { name: v.name, value: v.value, band: v.band }),
      rows: v.causeRows,
      notes: v.effects,
      article: 'faction-meters',
    },
  }
}
