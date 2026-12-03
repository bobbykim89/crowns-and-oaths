// The map as the game uses it, assembled from the pack's map, countries, scenario and English text.
// Provinces get numbers here, by their position in map/provinces.json counted from 1; files name them by
// text ID, which is kept as `key`.

export type Terrain = 'plains' | 'forest' | 'hills' | 'mountains' | 'sea'

export interface Province {
  id: number
  /** The text ID the files use. */
  key: string
  name: string
  kind: 'land' | 'sea'
  terrain: Terrain
  /** The owning country's ID; null for sea zones and unowned land. */
  owner: string | null
  /** Outline in world units. The first point isn't repeated; the closing edge is implied. */
  polygon: readonly (readonly [number, number])[]
  neighbors: readonly number[]
}

export interface Country {
  id: string
  name: string
  /** `#rrggbb`. */
  color: string
  playable: boolean
}

export interface GameMap {
  width: number
  height: number
  /** The default country's capital, which the Home key centers on. */
  capitalProvinceId: number
  countries: readonly Country[]
  provinces: readonly Province[]
}
