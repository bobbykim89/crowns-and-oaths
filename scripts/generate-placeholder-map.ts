// Rewrites src/data/maps/placeholder-map.json from the seeded generator. Run with `pnpm map:generate`.
import { writeFileSync } from 'node:fs'
import {
  formatMapJson,
  generatePlaceholderMap,
  PLACEHOLDER_MAP_SEED,
} from './placeholder-map/generate'

const file = new URL('../src/data/maps/placeholder-map.json', import.meta.url)
const map = generatePlaceholderMap(PLACEHOLDER_MAP_SEED)
writeFileSync(file, formatMapJson(map))
console.log(
  `Wrote ${map.provinces.length} provinces (seed ${PLACEHOLDER_MAP_SEED}) to ${file.pathname}`,
)
