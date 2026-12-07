import type { Country, GameMap, Province } from '../data/content/game-map'

/** Map modes that draw something. F3 and F4 come in later phases. */
export type MapModeId = 'political' | 'terrain' | 'relationship' | 'stability'

/** Every other country's relationship with the player, in whole points, for the relationship mode. */
export interface RelationShades {
  values: ReadonlyMap<string, number>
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

/** Each country's and each terrain's color as a number, keyed by ID. */
export interface MapColors {
  countries: ReadonlyMap<string, number>
  terrains: ReadonlyMap<string, number>
}

const toNumber = (color: string) => Number.parseInt(color.slice(1), 16)

/** Each country's color as a number, keyed by country ID. */
export function countryColorMap(countries: readonly Country[]): Map<string, number> {
  return new Map(countries.map((c) => [c.id, toNumber(c.color)]))
}

/** The colors the map modes draw with, from the map's data. */
export function mapColors(map: Pick<GameMap, 'countries' | 'terrains'>): MapColors {
  return {
    countries: countryColorMap(map.countries),
    terrains: new Map(map.terrains.map((t) => [t.id, toNumber(t.color)])),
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

/**
 * A province's fill color in a map mode. The stability mode reads `shades`, by province ID: owned land
 * only, so a province with no shade is drawn as unowned. The relationship mode reads `relations` by owner;
 * the player's own land keeps its country color.
 */
export function provinceColor(
  province: Province,
  mode: MapModeId,
  colors: MapColors,
  shades?: ReadonlyMap<number, StabilityShade>,
  relations?: RelationShades,
): number {
  if (province.kind === 'wasteland') return WASTELAND
  if (mode === 'terrain') return colors.terrains.get(province.terrain) ?? UNOWNED
  if (province.kind === 'sea') return SEA
  if (mode === 'stability') {
    const shade = shades?.get(province.id)
    return shade ? stabilityColor(shade) : UNOWNED
  }
  if (mode === 'relationship' && province.owner !== null && province.owner !== relations?.player) {
    const points = relations?.values.get(province.owner)
    return points === undefined ? UNOWNED : relationshipColor(points)
  }
  const owned = province.owner === null ? undefined : colors.countries.get(province.owner)
  return owned ?? UNOWNED
}

/** Mixes a color `amount` (0-1) of the way toward white. */
export function brighten(color: number, amount: number): number {
  const channel = (shift: number) => {
    const c = (color >> shift) & 0xff
    return Math.round(c + (255 - c) * amount) << shift
  }
  return channel(16) | channel(8) | channel(0)
}
