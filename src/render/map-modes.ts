import type { Country, GameMap, Province } from '../data/content/game-map'

/** Map modes that draw something. F3-F6 come in later phases. */
export type MapModeId = 'political' | 'terrain'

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

/** A province's fill color in a map mode. */
export function provinceColor(province: Province, mode: MapModeId, colors: MapColors): number {
  if (province.kind === 'wasteland') return WASTELAND
  if (mode === 'terrain') return colors.terrains.get(province.terrain) ?? UNOWNED
  if (province.kind === 'sea') return SEA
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
