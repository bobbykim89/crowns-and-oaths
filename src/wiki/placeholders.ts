import type { Token } from 'marked'
import type { GameContent, SpeedTable } from '../data/content/load-content'
import type { ActionId, KeyBindings } from '../data/key-bindings'
import { formatGameDate, type Text } from '../data/localization'
import { JOB_CLASSES, toNumber } from '../sim'
import { comingNote } from '../ui/action-info'
import { keyLabels, type Keys } from '../ui/hotkey-label'
import { actionNameKey, SPEED_PER_DAY, terrainNameKey, UI_TEXT } from '../ui/text-keys'

/** A piece of article text: plain text, or a `{kind:arg}` placeholder to fill in when shown. */
export type PlaceholderPart = string | { kind: string; arg: string; raw: string }

const PLACEHOLDER = /\{([a-z]+):([A-Za-z0-9.-]+)\}/g

/** Splits text into plain runs and placeholders, in order. Empty runs are left out. */
export function splitPlaceholders(text: string): PlaceholderPart[] {
  const parts: PlaceholderPart[] = []
  let last = 0
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push({ kind: m[1]!, arg: m[2]!, raw: m[0] })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

/**
 * Whether a name is an action in the bindings table. An own-property check: `in` would also accept names
 * every object inherits, such as "constructor", which would then crash the code that reads their keys.
 */
export function isBoundAction(name: string, bindings: KeyBindings): name is ActionId {
  return Object.hasOwn(bindings, name)
}

/** Tables a `{table:…}` placeholder can draw. */
const TABLES = new Set(['hotkeys', 'speeds', 'terrains', 'countries', 'buildings'])

/** The game data that article placeholders read. */
export type PlaceholderData = Pick<GameContent, 'rules' | 'speeds' | 'text' | 'map'>

/** The text of a placeholder that stands for a plain value, such as `{date:start}`, or null for any other. */
export function valuePlaceholderText(
  kind: string,
  arg: string,
  data: PlaceholderData,
): string | null {
  if (kind === 'date' && arg === 'start') {
    return formatGameDate(data.text, data.rules.calendar, data.rules.startDate)
  }
  return null
}

/** Why a placeholder can't be filled in, or null when it can. */
export function placeholderProblem(
  kind: string,
  arg: string,
  bindings: KeyBindings,
): string | null {
  if (kind === 'key') return isBoundAction(arg, bindings) ? null : `{key:${arg}} names no action`
  if (kind === 'table') return TABLES.has(arg) ? null : `{table:${arg}} is not a known table`
  if (kind === 'date') return arg === 'start' ? null : `{date:${arg}} is not a known date`
  return `{${kind}:${arg}}: unknown placeholder kind "${kind}"`
}

/** One row of the Hotkeys table: an action, its name, every key bound to it, and why it waits, if it does. */
export interface HotkeyRow {
  action: ActionId
  name: string
  keys: string[]
  note: string | null
}

/** Every action in the player's bindings, in table order, in the language of `text`. */
export function hotkeyRows(keys: Keys, text: Text): HotkeyRow[] {
  return (Object.keys(keys.bindings) as ActionId[]).map((action) => {
    const note = comingNote(action)
    return {
      action,
      name: text.t(actionNameKey(action)),
      keys: keyLabels(action, keys),
      note: note === null ? null : text.t(note),
    }
  })
}

/** The table a paragraph stands for when it holds nothing but a `{table:…}` placeholder, else null. */
export function soleTablePlaceholder(token: Token): string | null {
  if (token.type !== 'paragraph') return null
  const m = /^\{table:([A-Za-z0-9.-]+)\}$/.exec(token.text.trim())
  return m ? m[1]! : null
}

/** One row of the speeds table: the speed, its days per second, and how long one day takes. */
export interface SpeedRow {
  speed: number
  daysPerSecond: number
  perDay: string
}

export function speedRows(speeds: SpeedTable, text: Text): SpeedRow[] {
  return speeds.map((daysPerSecond, i) => {
    const seconds = Math.round((1 / daysPerSecond) * 100) / 100
    return { speed: i + 1, daysPerSecond, perDay: text.plural(SPEED_PER_DAY, seconds) }
  })
}

/** One row of the terrains table: a terrain's ID, name and map color. */
export interface TerrainRow {
  id: string
  name: string
  color: string
}

/** Every terrain in the map data, in file order. */
export function terrainRows(data: Pick<PlaceholderData, 'map' | 'text'>): TerrainRow[] {
  return data.map.terrains.map((t) => ({
    id: t.id,
    name: data.text.t(terrainNameKey(t.id)),
    color: t.color,
  }))
}

/** One row of the countries table: a country, its map color, its capital, how much land it holds, and whether
 * it can be played. */
export interface CountryRow {
  id: string
  name: string
  color: string
  /** The capital province's name, or null when it has none. */
  capital: string | null
  /** The land provinces it owns. */
  provinces: number
  playable: boolean
}

/** Every country in the map data, in file order. */
export function countryRows(data: Pick<PlaceholderData, 'map'>): CountryRow[] {
  const { countries, provinces } = data.map
  return countries.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    capital: c.capital === null ? null : provinces[c.capital - 1]!.name,
    provinces: provinces.filter((p) => p.kind === 'land' && p.owner === c.id).length,
    playable: c.playable,
  }))
}

/** One row of the buildings table. Gold, goods and upkeep are whole units, not millionths. */
export interface BuildingRow {
  id: string
  name: string
  effect: string
  where: string
  gold: number
  goods: number
  /** At base speed. */
  days: number
  /** Gold a month. */
  upkeep: number
  /** "2,000 middle class, 1,000 elites"; empty for none. */
  jobs: string
}

const JOB_TEXT = {
  lowWage: UI_TEXT.buildingsJobLowWage,
  middle: UI_TEXT.buildingsJobMiddle,
  elites: UI_TEXT.buildingsJobElites,
} as const

/**
 * Every building in the data, in file order, then raising infrastructure (id "infrastructure"), whose gold
 * and goods are per level.
 */
export function buildingRows(data: Pick<PlaceholderData, 'rules' | 'text'>): BuildingRow[] {
  const { t } = data.text
  const { infrastructure } = data.rules
  return [
    ...data.rules.buildings.map((b) => ({
      id: b.id,
      name: t(`building.${b.id}.name`),
      effect: t(`building.${b.id}.effect`),
      where: t(`building.${b.id}.where`),
      gold: toNumber(b.cost.gold),
      goods: toNumber(b.cost.goods),
      days: b.cost.days,
      upkeep: toNumber(b.upkeepPerMonth),
      jobs: JOB_CLASSES.filter((job) => b.jobs[job] > 0)
        .map((job) => t(JOB_TEXT[job], { count: data.text.number(b.jobs[job], { decimals: 0 }) }))
        .join(t(UI_TEXT.listSeparator)),
    })),
    {
      id: 'infrastructure',
      name: t(UI_TEXT.buildingsInfrastructure),
      effect: t(UI_TEXT.buildingsInfrastructureEffect),
      where: t(UI_TEXT.buildingsInfrastructureWhere, { max: infrastructure.maxLevel }),
      gold: toNumber(infrastructure.goldPerLevel),
      goods: toNumber(infrastructure.goodsPerLevel),
      days: infrastructure.days,
      upkeep: 0,
      jobs: '',
    },
  ]
}
