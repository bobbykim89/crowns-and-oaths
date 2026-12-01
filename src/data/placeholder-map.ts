import json from './maps/placeholder-map.json'
import { parseMap, type GameMap } from './map-schema'

/** The placeholder map the game loads, checked against the map rules. `pnpm map:generate` rewrites the file. */
export const placeholderMap: GameMap = parseMap(json)
