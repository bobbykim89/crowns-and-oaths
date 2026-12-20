import type { Text } from '../data/localization'
import {
  bandOf,
  factionLines,
  meterBandAmount,
  hasSlaveRegiments,
  idleArmiesIn,
  meterCauses,
  metersOf,
  meterValue,
  monthsUntil,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
  type MeterInput,
  type MeterRules,
} from '../sim'
import { textProvinceName } from './event-view'
import { heritageView, type HeritageView } from './heritage-view'
import { decisionsView, type DecisionRowView } from './decisions-view'
import type { StatView } from './economy-view'
import { factionStatText, signedPoints } from './faction-text'
import { FACTION_TASK_LEFT, regionNameKey, UI_TEXT } from './text-keys'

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
  /** A regional meter's row for each region it covers, in map order; null for a country meter. */
  regions: RegionRowView[] | null
}

/** One region of a regional meter: "Aravell 58 (-1)", what moves it and its band. */
export interface RegionRowView {
  region: string
  name: string
  value: string
  change: string | null
  causes: string[]
  band: string
  /** "Not suppressing: an army here has Slave Infantry", when that is all that stands there; else null. */
  note: string | null
}

export interface FactionView {
  meters: MeterView[]
  /** The decisions only the faction has (Restore the Empire, the Royal Prerogative …). */
  decisions: DecisionRowView[]
  /** The player's open tasks, with the months left: "Pirate problems: 7 months left". */
  tasks: string[]
  /** The player's heritage, or null for none. */
  heritage: HeritageView | null
}

/** The name of each thing that moves a meter, but a lean (named by its source). */
const CAUSE_TEXT: Record<MeterInput['kind'] | 'drift', string> = {
  drift: UI_TEXT.factionCauseDrift,
  perActiveTradeRoute: UI_TEXT.factionCauseRoutes,
  raids: UI_TEXT.factionCauseRaids,
  warLean: UI_TEXT.factionCauseWar,
  slaveShare: UI_TEXT.factionCauseSlaveShare,
  suppression: UI_TEXT.factionCauseSuppression,
  colonyBuildings: UI_TEXT.factionCauseColonyBuildings,
  coloniesSettled: UI_TEXT.factionCauseColoniesSettled,
  colonialLink: UI_TEXT.factionCauseColonialLink,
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

/** A regional meter's lowest region, the first in map order among equals; null with none. */
function lowestRegion(game: GameState, country: string, m: MeterRules): string | null {
  let lowest: [string, Fixed] | null = null
  for (const [region, value] of Object.entries(
    game.factions[country]?.meters[m.id]?.regions ?? {},
  )) {
    if (lowest === null || value < lowest[1]) lowest = [region, value]
  }
  return lowest?.[0] ?? null
}

/** A meter as it stands: a country meter's value, or a regional one's in `region` (its lowest by default). */
function meterView(
  game: GameState,
  rules: GameRules,
  country: string,
  m: MeterRules,
  text: Text,
  at: string | null = m.regional ? lowestRegion(game, country, m) : null,
) {
  const { t } = text
  const current = game.factions[country]?.meters[m.id]
  const value = (at === null ? current?.value : current?.regions?.[at]) ?? m.start
  const band = bandOf(rules, country, m.id, value)
  // A regional meter with no region has nothing moving it.
  const causes = m.regional && at === null ? [] : meterCauses(game, rules, country, m.id, at)
  const total = causes.reduce((sum, c) => sum + c.amount, 0)
  // The stats the current band names, in its order, each with what it gives now.
  const stats = [...new Set(m.bands[band.index]?.effects.map((e) => e.stat) ?? [])]
  const effects = stats.flatMap((stat) => {
    // A regional or covering meter's band works on provinces, never the country: its amount comes straight
    // from the band.
    const amount =
      m.regional || m.covers
        ? meterBandAmount(game, rules, country, m.id, value, stat)
        : (factionLines(game, rules, country, stat).find((l) => l.meter === m.id)?.amount ?? 0)
    return amount !== 0 ? [factionStatText(text, rules, stat, amount)] : []
  })
  // What the band does beyond its stats, in its own words.
  if (m.bands[band.index]?.note) effects.push(t(`meter.${m.id}.note.${band.index}`))
  return {
    region: at,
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
  const heritage = heritageView(rules, player, text)
  if (metersOf(rules, player).length === 0 && heritage === null) return null
  // A meter its state no longer holds (Federation Dominance after leaving) is gone from the panel.
  const meters = metersOf(rules, player).filter(
    (m) => game.factions[player]?.meters[m.id] !== undefined,
  )
  const { t } = text
  const own = new Set(rules.decisions.filter((d) => d.who !== null).map((d) => d.id))
  return {
    meters: meters.map((m) => {
      const v = meterView(game, rules, player, m, text)
      const regions = m.regional
        ? Object.keys(game.factions[player]?.meters[m.id]?.regions ?? {}).map((region) => {
            const r = meterView(game, rules, player, m, text, region)
            return {
              region,
              name: t(regionNameKey(region)),
              value: r.value,
              change: r.change,
              causes: r.causes,
              band: r.band,
              note: suppressionNote(game, rules, player, m, region, text),
            }
          })
        : null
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
        regions,
      }
    }),
    decisions: decisionsView(game, rules, player, text).filter((row) => own.has(row.id)),
    tasks: (game.countries[player]?.tasks ?? []).map((task) =>
      text.plural(FACTION_TASK_LEFT, monthsUntil(rules, game.day, task.until), {
        task:
          task.province === undefined
            ? t(`task.${task.task}.name`)
            : t(task.level === undefined ? UI_TEXT.factionTaskIn : UI_TEXT.factionTaskInLevel, {
                task: t(`task.${task.task}.name`),
                province: textProvinceName(text)(task.province),
                // Met above the level it started at, so the next level up is the goal.
                level: text.number((task.level ?? 0) + 1, { decimals: 0 }),
              }),
      }),
    ),
    heritage,
  }
}

/** The top bar's faction meter: the player's first meter, its month's change and a tooltip; null for none. */
/**
 * Whether the top bar keeps the grey placeholder for `player`'s faction meter: only for a faction with no
 * meters at all. A faction whose meters are gone (Seirone after leaving the federation) shows nothing.
 */
export function meterPlaceholder(rules: GameRules, player: string): boolean {
  return metersOf(rules, player).length === 0
}

export function topBarMeter(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): StatView | null {
  const m = metersOf(rules, player).find((x) => game.factions[player]?.meters[x.id] !== undefined)
  if (!m) return null
  const { t } = text
  const v = meterView(game, rules, player, m, text)
  // A regional meter names its lowest region.
  const region = v.region === null ? null : t(regionNameKey(v.region))
  const params = { name: v.name, value: v.value, change: v.change ?? '', band: v.band }
  const shown =
    region === null
      ? v.change === null
        ? t(UI_TEXT.factionTopBarStill, params)
        : t(UI_TEXT.factionTopBar, params)
      : v.change === null
        ? t(UI_TEXT.factionTopBarRegionStill, { ...params, region })
        : t(UI_TEXT.factionTopBarRegion, { ...params, region })
  return {
    id: 'faction',
    text: shown,
    change: v.change,
    direction: v.direction,
    greyed: false,
    breakdown: {
      title:
        region === null
          ? t(UI_TEXT.factionTopBarTitle, params)
          : t(UI_TEXT.factionTopBarRegionTitle, { ...params, region }),
      rows: v.causeRows,
      notes: v.effects,
      article: 'faction-meters',
    },
  }
}

/**
 * The legitimacy map mode's shades: the player's provinces, by province ID, each colored by its region's
 * value of the player's first regional meter (0-100). Provinces in a region the meter doesn't cover, such
 * as the homeland, and every other country's are left out. Empty when the player has no regional meter.
 */
export function legitimacyShades(
  game: GameState,
  rules: GameRules,
  player: string,
  ids: ReadonlyMap<string, number>,
): Map<number, number> {
  const shades = new Map<number, number>()
  const m = metersOf(rules, player).find((x) => x.regional)
  if (!m) return shades
  for (const p of rules.provinces) {
    const id = ids.get(p.key)
    if (id === undefined || p.region === null || game.provinces[p.key]?.owner !== player) continue
    const value = meterValue(game, rules, player, m.id, p.region)
    if (value !== null) shades.set(id, toNumber(value))
  }
  return shades
}

/** "Legitimacy 58": each of the player's regional meters in the region of `key`, a province of the player's. */
export function provinceMeters(
  game: GameState,
  rules: GameRules,
  key: string,
  player: string,
  text: Text,
): string[] {
  const region = rules.provinces.find((p) => p.key === key)?.region ?? null
  if (region === null || game.provinces[key]?.owner !== player) return []
  return metersOf(rules, player).flatMap((m) => {
    const value = m.regional ? meterValue(game, rules, player, m.id, region) : null
    return value === null
      ? []
      : [
          text.t(UI_TEXT.provinceMeter, {
            meter: text.t(`meter.${m.id}.name`),
            value: points(text, value),
          }),
        ]
  })
}

/**
 * Why no army suppresses `region` when one stands there idle: each has Slave Infantry. Null when the meter has
 * no suppression, when an army suppresses, or when none stands there.
 */
function suppressionNote(
  game: GameState,
  rules: GameRules,
  player: string,
  m: MeterRules,
  region: string,
  text: Text,
): string | null {
  if (!m.inputs.some((i) => i.kind === 'suppression')) return null
  const armies = idleArmiesIn(game, rules, player, region)
  if (armies.length === 0 || armies.some((a) => !hasSlaveRegiments(rules, a))) return null
  return text.t(UI_TEXT.factionNotSuppressing)
}
