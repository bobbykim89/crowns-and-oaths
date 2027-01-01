import type { Piece, Point, Ring } from '../map/trace'

// The map as the game uses it, assembled from the pack's province image, map files, countries, scenario
// and English text. Provinces get numbers here, by their position in map/provinces.json counted from 1;
// files name them by text ID, which is kept as `key`.

export type ProvinceKind = 'land' | 'sea' | 'wasteland'

export interface Province {
  id: number
  /** The text ID the files use. */
  key: string
  name: string
  kind: ProvinceKind
  /** A terrain ID from common/terrain.json. */
  terrain: string
  /** Feature IDs from common/terrain.json, including "shore" when the province touches a sea zone. */
  features: readonly string[]
  /** A region ID for land provinces; null for sea zones and wasteland. */
  region: string | null
  /** The luxury it has of its own, a kind's ID; null for most, and for sea zones and wasteland. */
  luxury: string | null
  /** The owning country's ID; null for sea zones, wasteland and unowned land. */
  owner: string | null
  /** Its outline, in world units (image pixels): one piece per connected part, each with its holes. */
  pieces: readonly Piece[]
  neighbors: readonly number[]
  /** Where Home centers: the centroid of the largest piece. */
  center: Point
}

/** How hard a country's start is to play, 3 the hardest. */
export type Stars = 1 | 2 | 3

export interface Country {
  id: string
  name: string
  /** `#rrggbb`. */
  color: string
  playable: boolean
  /** How hard its start is, by the scenario; null for a country that can't be played. */
  stars: Stars | null
  /** The capital's province ID, or null when the scenario names none. */
  capital: number | null
}

export interface TerrainType {
  id: string
  /** `#rrggbb`, its color in the terrain map mode. */
  color: string
}

export interface Region {
  id: string
  name: string
}

/** A kind of luxury a province may have of its own. */
export interface LuxuryKind {
  id: string
  name: string
  /** `#rrggbb`, its color in the luxuries map mode. */
  color: string
}

export interface GameMap {
  width: number
  height: number
  /** The default country's capital, which the Home key centers on. */
  capitalProvinceId: number
  countries: readonly Country[]
  provinces: readonly Province[]
  terrains: readonly TerrainType[]
  regions: readonly Region[]
  luxuries: readonly LuxuryKind[]
  /** Every feature ID, in file order. */
  features: readonly string[]
  /** Every border between provinces, and along the map's edge, each once. */
  borders: readonly Ring[]
  /** The province number of each pixel, row by row. Every pixel has one. */
  grid: Uint16Array
}
