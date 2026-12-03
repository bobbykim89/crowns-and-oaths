// The developer's review of the divided world: a picture with every province outlined and named, and a list
// of every province by region. Throwaway, like the rest of scripts/world-map/.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { traceProvinces } from '../../src/data/map/trace'
import { COUNTRIES, REGIONS, type Pt } from './world'

const OUT = 'docs/design/map-sketch'

export interface ReviewProvince {
  key: string
  name: string
  kind: 'land' | 'sea' | 'wasteland'
  region: string | null
  owner: string | null
  terrain: string
  features: readonly string[]
  center: Pt
  pixels: number
}

const SEA_COLOR = '#a9c8e6'
const WASTELAND_COLOR = '#5a5a5a'
const UNOWNED_COLOR = '#cdbb8f'

export function writeReview(world: {
  province: Uint16Array
  width: number
  height: number
  provinces: readonly ReviewProvince[]
  river: Uint8Array
}): void {
  const { width: W, height: H, provinces } = world
  const countryColor = new Map(COUNTRIES.map((c) => [c.id, c.color]))
  const traced = traceProvinces(world.province, W, H, provinces.length)
  const ring = (r: readonly (readonly [number, number])[]) =>
    `M${r.map(([x, y]) => `${x},${y}`).join('L')}Z`
  const fills = traced.provinces.map((t, k) => {
    const p = provinces[k]!
    const fill =
      p.kind === 'sea'
        ? SEA_COLOR
        : p.kind === 'wasteland'
          ? WASTELAND_COLOR
          : p.owner
            ? countryColor.get(p.owner)!
            : UNOWNED_COLOR
    const d = t.pieces
      .flatMap((piece) => [piece.outer, ...piece.holes])
      .map(ring)
      .join('')
    return `<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`
  })
  const borders = traced.borders
    .map((line) => `M${line.map(([x, y]) => `${x},${y}`).join('L')}`)
    .join('')
  // River pixels as small dots, thinned out so the file stays small.
  const dots: string[] = []
  for (let y = 0; y < H; y += 4) {
    for (let x = 0; x < W; x += 4) if (world.river[y * W + x]) dots.push(`M${x},${y}h3v3h-3z`)
  }
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const labels = provinces.map((p) => {
    const size = p.kind === 'sea' ? 22 : p.pixels > 20_000 ? 18 : 13
    const style = p.kind === 'sea' ? ' class="sea"' : ''
    return `<text x="${p.center[0].toFixed(0)}" y="${p.center[1].toFixed(0)}" font-size="${size}"${style}>${escape(p.name)}</text>`
  })
  writeFileSync(
    join(OUT, 'province-review.svg'),
    [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
      `<style>text{font-family:sans-serif;font-weight:bold;text-anchor:middle;dominant-baseline:middle;fill:#111;paint-order:stroke;stroke:#fff;stroke-width:3px}.sea{fill:#1d4f7a;font-style:italic}</style>`,
      ...fills,
      `<path d="${dots.join('')}" fill="#1f6fd1"/>`,
      `<path d="${borders}" fill="none" stroke="#222" stroke-width="1.2"/>`,
      ...labels,
      '</svg>',
      '',
    ].join('\n'),
  )

  // The list.
  const countryName = new Map(COUNTRIES.map((c) => [c.id, c.name]))
  const line = (p: ReviewProvince) =>
    `- **${p.name}**: ${p.owner ? countryName.get(p.owner) : 'unowned'}, ${p.terrain}` +
    (p.features.length ? `, ${p.features.join(', ')}` : '')
  const out: string[] = [
    '# Province list (for review)',
    '',
    `${provinces.filter((p) => p.kind === 'land').length} land provinces, ` +
      `${provinces.filter((p) => p.kind === 'sea').length} sea zones, ` +
      `${provinces.filter((p) => p.kind === 'wasteland').length} wasteland.`,
    '',
    '## Countries',
    '',
    '| Country | Capital | Provinces | Playable |',
    '|---|---|---|---|',
    ...COUNTRIES.map(
      (c) =>
        `| ${c.name} | ${c.capital} | ${provinces.filter((p) => p.owner === c.id).length} | ${c.playable ? 'yes' : 'no'} |`,
    ),
    '',
    '## Land, by region',
  ]
  for (const r of REGIONS) {
    const mine = provinces.filter((p) => p.region === r.id)
    out.push('', `### ${r.name} (${mine.length})`, '', ...mine.map(line))
  }
  out.push(
    '',
    '## Sea zones',
    '',
    provinces
      .filter((p) => p.kind === 'sea')
      .map((p) => p.name)
      .join(', '),
  )
  out.push(
    '',
    '## Wasteland',
    '',
    provinces
      .filter((p) => p.kind === 'wasteland')
      .map((p) => p.name)
      .join(', '),
    '',
  )
  writeFileSync(join(OUT, 'province-list.md'), out.join('\n'))
}
