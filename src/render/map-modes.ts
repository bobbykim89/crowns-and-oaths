import type { Country, Province, Terrain } from '../data/content/game-map'

/** Map modes that draw something. F3-F6 come in later phases. */
export type MapModeId = 'political' | 'terrain'

const SEA = 0x2f5f8f
const UNOWNED = 0x7f7f7f
const TERRAIN_COLORS: Record<Terrain, number> = {
  plains: 0x9bbf6a,
  forest: 0x3f7f3f,
  hills: 0xa89060,
  mountains: 0x8a8a8a,
  sea: SEA,
}

/** Each country's color as a number, keyed by country ID. */
export function countryColorMap(countries: readonly Country[]): Map<string, number> {
  return new Map(countries.map((c) => [c.id, Number.parseInt(c.color.slice(1), 16)]))
}

/** A province's fill color in a map mode. */
export function provinceColor(
  province: Province,
  mode: MapModeId,
  countryColors: ReadonlyMap<string, number>,
): number {
  if (mode === 'terrain') return TERRAIN_COLORS[province.terrain]
  if (province.kind === 'sea') return SEA
  const owned = province.owner === null ? undefined : countryColors.get(province.owner)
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
