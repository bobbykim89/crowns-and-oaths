import type { Country, GameMap, Province } from '../data/content/game-map'
import type { Point } from '../input/camera'

/**
 * The eight map modes, and faction select's, which only the faction select screen uses (it has no button or
 * hotkey).
 */
export type MapModeId =
  | 'factionSelect'
  | 'political'
  | 'terrain'
  | 'tradeRoutes'
  | 'navalDominance'
  | 'relationship'
  | 'stability'
  | 'legitimacy'
  | 'luxuries'

/** Every other country's relationship with the player, in whole points, for the relationship mode. */
export interface RelationShades {
  values: ReadonlyMap<string, number>
  player: string
}

/** The player's naval dominance (0-100) in each sea zone, by province ID, for the naval dominance mode. */
export interface DominanceShades {
  values: ReadonlyMap<number, number>
  player: string
}

/** One owned land province's local stability (0-100) and whether it is in revolt. */
export interface StabilityShade {
  local: number
  revolt: boolean
}

const SEA = 0x2f5f8f
const UNOWNED = 0x7f7f7f
/** Wasteland looks the same in every mode: nobody owns it and nothing grows there. */
const WASTELAND = 0x4a4a4a
/** The trade routes mode: a province with a domestic route, in gold. */
export const DOMESTIC_ROUTE = 0xe0b040

/** Each country's, terrain's and luxury's color as a number, keyed by ID, and the countries a player can pick. */
export interface MapColors {
  countries: ReadonlyMap<string, number>
  terrains: ReadonlyMap<string, number>
  luxuries: ReadonlyMap<string, number>
  playable: ReadonlySet<string>
}

const toNumber = (color: string) => Number.parseInt(color.slice(1), 16)

/** Each country's color as a number, keyed by country ID. */
export function countryColorMap(countries: readonly Country[]): Map<string, number> {
  return new Map(countries.map((c) => [c.id, toNumber(c.color)]))
}

/** The colors the map modes draw with, from the map's data. */
export function mapColors(map: Pick<GameMap, 'countries' | 'terrains' | 'luxuries'>): MapColors {
  return {
    countries: countryColorMap(map.countries),
    terrains: new Map(map.terrains.map((t) => [t.id, toNumber(t.color)])),
    luxuries: new Map(map.luxuries.map((l) => [l.id, toNumber(l.color)])),
    playable: new Set(map.countries.filter((c) => c.playable).map((c) => c.id)),
  }
}

const STABILITY_LOW = 0xc0392b
const STABILITY_MID = 0xe6c229
const STABILITY_HIGH = 0x3c9a4a
/** In revolt: a dark red apart from the scale. */
const REVOLT = 0x5a0f12

/** Mixes `from` `amount` (0-1) of the way to `to`, channel by channel. */
function mix(from: number, to: number, amount: number): number {
  const channel = (shift: number) => {
    const a = (from >> shift) & 0xff
    const b = (to >> shift) & 0xff
    return Math.round(a + (b - a) * amount) << shift
  }
  return channel(16) | channel(8) | channel(0)
}

/** The naval dominance mode: a sea zone with none is a pale sea. */
const PALE_SEA = 0xb4cfe6
/**
 * Land in the naval dominance mode: its color mixed this far toward dark grey, so the sea stands out. Faction
 * select dims the countries that can't be played the same way.
 */
const LAND_DIM = 0.6
const DIM_TO = 0x2a2a2a

/** A sea zone's color at `points` (0-100) of the player's dominance: pale sea to the player's color. */
export function dominanceColor(points: number, playerColor: number): number {
  return mix(PALE_SEA, playerColor, Math.min(100, Math.max(0, points)) / 100)
}

/** Red at 0, yellow at 50, green at 100; dark red in revolt. */
export function stabilityColor(shade: StabilityShade): number {
  if (shade.revolt) return REVOLT
  const local = Math.min(100, Math.max(0, shade.local))
  return local <= 50
    ? mix(STABILITY_LOW, STABILITY_MID, local / 50)
    : mix(STABILITY_MID, STABILITY_HIGH, (local - 50) / 50)
}

/** A relationship on the stability scale: red at 0, yellow at 50, green at 100. */
export function relationshipColor(points: number): number {
  return stabilityColor({ local: points, revolt: false })
}

/** A region's legitimacy on the stability scale: red at 0, yellow at 50, green at 100. */
export function legitimacyColor(points: number): number {
  return stabilityColor({ local: points, revolt: false })
}

/**
 * A province's fill color in a map mode, for `owner` (its owner now, not the map data's). The stability mode reads `shades`, by province ID: owned land
 * only, so a province with no shade is drawn as unowned. The relationship mode reads `relations` by owner;
 * the player's own land keeps its country color. The trade routes mode is political, with the provinces in
 * `domestic` (by ID) in gold. The naval dominance mode shades each sea zone by `dominance` and dims land. The legitimacy mode reads
 * `legitimacy` (0-100), by province ID: the player's land in a region with a value; the rest is grey. The luxuries
 * mode colors land by its own luxury, whoever owns it; the rest is grey. Faction
 * select is political, with the land of countries that can't be played dimmed.
 */
export function provinceColor(
  province: Province,
  owner: string | null,
  mode: MapModeId,
  colors: MapColors,
  shades?: ReadonlyMap<number, StabilityShade>,
  relations?: RelationShades,
  domestic?: ReadonlySet<number>,
  dominance?: DominanceShades,
  legitimacy?: ReadonlyMap<number, number>,
): number {
  if (province.kind === 'wasteland') return WASTELAND
  if (mode === 'terrain') return colors.terrains.get(province.terrain) ?? UNOWNED
  if (mode === 'navalDominance') {
    if (province.kind === 'sea') {
      const player = colors.countries.get(dominance?.player ?? '') ?? SEA
      return dominanceColor(dominance?.values.get(province.id) ?? 0, player)
    }
    const owned = owner === null ? undefined : colors.countries.get(owner)
    return mix(owned ?? UNOWNED, DIM_TO, LAND_DIM)
  }
  if (province.kind === 'sea') return SEA
  if (mode === 'luxuries') return colors.luxuries.get(province.luxury ?? '') ?? UNOWNED
  if (mode === 'stability') {
    const shade = shades?.get(province.id)
    return shade ? stabilityColor(shade) : UNOWNED
  }
  if (mode === 'legitimacy') {
    const points = legitimacy?.get(province.id)
    return points === undefined ? UNOWNED : legitimacyColor(points)
  }
  if (mode === 'relationship' && owner !== null && owner !== relations?.player) {
    const points = relations?.values.get(owner)
    return points === undefined ? UNOWNED : relationshipColor(points)
  }
  if (mode === 'tradeRoutes' && domestic?.has(province.id)) return DOMESTIC_ROUTE
  const owned = owner === null ? undefined : colors.countries.get(owner)
  if (mode === 'factionSelect' && owned !== undefined && !colors.playable.has(owner!)) {
    return mix(owned, DIM_TO, LAND_DIM)
  }
  return owned ?? UNOWNED
}

/** The segments of a dashed line from `from` to `to`: `dash` long, `gap` apart, the last cut at `to`. */
export function dashes(from: Point, to: Point, dash: number, gap: number): [Point, Point][] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  const at = (d: number): Point => ({
    x: from.x + (dx * d) / length,
    y: from.y + (dy * d) / length,
  })
  const segments: [Point, Point][] = []
  for (let d = 0; d < length; d += dash + gap) {
    segments.push([at(d), at(Math.min(d + dash, length))])
  }
  return segments
}

/** Mixes a color `amount` (0-1) of the way toward white. */
export function brighten(color: number, amount: number): number {
  const channel = (shift: number) => {
    const c = (color >> shift) & 0xff
    return Math.round(c + (255 - c) * amount) << shift
  }
  return channel(16) | channel(8) | channel(0)
}
