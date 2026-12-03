// Rewrites the placeholder map's files in content/base/ from the seeded generator. Run with `pnpm map:generate`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  generatePlaceholderMap,
  PLACEHOLDER_MAP_SEED,
  placeholderPackFiles,
} from './placeholder-map/generate'

const map = generatePlaceholderMap(PLACEHOLDER_MAP_SEED)
for (const [path, content] of Object.entries(placeholderPackFiles(map))) {
  const file = new URL(`../content/base/${path}`, import.meta.url)
  mkdirSync(dirname(file.pathname), { recursive: true })
  writeFileSync(file, content)
}
console.log(
  `Wrote ${map.provinces.length} provinces (seed ${PLACEHOLDER_MAP_SEED}) to content/base/`,
)
