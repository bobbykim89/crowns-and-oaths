// Turns the sketch into the trace: labels each sheet's areas from its seeds, paints the ranges, places the
// sheets into one world, and writes the area image (the source for dividing the world into provinces) and a
// review picture with every area named.
// Run: pnpm exec tsx scripts/world-map/compose.ts [debug-folder]
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { pointInRing, ringArea, ringCentroid } from '../../src/data/map/geometry'
import { traceProvinces } from '../../src/data/map/trace'
import { AREAS, SHEETS, type Sheet } from './sheets'
import {
  Canvas,
  dilate,
  drawPolyline,
  growSeeds,
  inkMask,
  longStrokes,
  readJpegGray,
} from './raster'

const OUT = 'docs/design/map-sketch'
const isMain = import.meta.url === pathToFileURL(process.argv[1]!).href
const debug = isMain ? process.argv[2] : undefined
const areaIndex = new Map(AREAS.map((a, i) => [a.id, i + 1]))
const number = (id: string) => {
  const n = areaIndex.get(id)
  if (!n) throw new Error(`Unknown area "${id}"`)
  return n
}

/** The pixels whose centers lie inside a polygon. */
function polygonPixels(
  polygon: Sheet['paints'][number]['polygon'],
  width: number,
  height: number,
): number[] {
  const xs = polygon.map((p) => p[0])
  const ys = polygon.map((p) => p[1])
  const pixels: number[] = []
  for (
    let y = Math.max(0, Math.floor(Math.min(...ys)));
    y <= Math.min(height - 1, Math.max(...ys));
    y++
  ) {
    for (
      let x = Math.max(0, Math.floor(Math.min(...xs)));
      x <= Math.min(width - 1, Math.max(...xs));
      x++
    ) {
      if (pointInRing(x + 0.5, y + 0.5, polygon)) pixels.push(y * width + x)
    }
  }
  return pixels
}

function labelSheet(sheet: Sheet): {
  labels: Uint16Array
  strokes: Uint8Array
  width: number
  height: number
} {
  const gray = readJpegGray(sheet.photo)
  const { width, height } = gray
  const joined = dilate(inkMask(gray, sheet.threshold, sheet.ignore), width, height, sheet.join)
  const strokes = longStrokes(joined, width, height, sheet.minStroke)
  const wall = strokes.slice()
  for (const line of sheet.extraStrokes) drawPolyline(wall, width, height, line, 4)
  // Painted areas are walls while the seeds grow, so an area can't spill through a range, then get filled.
  const paintPixels = sheet.paints.map((paint) => polygonPixels(paint.polygon, width, height))
  for (const pixels of paintPixels) for (const i of pixels) wall[i] = 1
  const labels = growSeeds(
    wall,
    width,
    height,
    sheet.seeds.map(([area, x, y]) => ({ x, y, label: number(area) })),
  )
  sheet.paints.forEach((paint, k) => {
    const n = number(paint.area)
    for (const i of paintPixels[k]!) labels[i] = n
  })
  if (debug) {
    const c = new Canvas(width, height)
    for (let i = 0; i < labels.length; i++) {
      const area = AREAS[labels[i]! - 1]
      const color = area ? Number.parseInt(area.color.slice(1), 16) : 0xff00ff
      c.setIndex(i, wall[i] ? 0x000000 : color)
    }
    c.save(join(debug, `${sheet.id}-labels.png`))
  }
  return { labels, strokes, width, height }
}

/**
 * The world: every sheet's clip, placed. `labels` holds each pixel's area number (`AREAS` index + 1), open
 * sea where no sheet reaches; `strokes` marks the sketch's long ink strokes, placed the same way.
 */
export function composeWorld(): {
  labels: Uint16Array
  strokes: Uint8Array
  width: number
  height: number
} {
  const placed = SHEETS.map((sheet) => ({ sheet, ...labelSheet(sheet) }))
  const W = Math.ceil(Math.max(...SHEETS.map((s) => s.clip[2] * s.place.scale + s.place.x)))
  const H = Math.ceil(Math.max(...SHEETS.map((s) => s.clip[3] * s.place.scale + s.place.y)))
  const world = new Uint16Array(W * H)
  const worldStrokes = new Uint8Array(W * H)
  for (const { sheet, labels, strokes, width } of placed) {
    const { scale, x: ox, y: oy } = sheet.place
    const [cx0, cy0, cx1, cy1] = sheet.clip
    for (
      let wy = Math.max(0, Math.floor(cy0 * scale + oy));
      wy < Math.min(H, cy1 * scale + oy);
      wy++
    ) {
      for (
        let wx = Math.max(0, Math.floor(cx0 * scale + ox));
        wx < Math.min(W, cx1 * scale + ox);
        wx++
      ) {
        const sx = Math.floor((wx - ox) / scale)
        const sy = Math.floor((wy - oy) / scale)
        if (sx < cx0 || sy < cy0 || sx >= cx1 || sy >= cy1) continue
        const label = labels[sy * width + sx]!
        if (label) world[wy * W + wx] = label
        worldStrokes[wy * W + wx] = strokes[sy * width + sx]!
      }
    }
  }
  // What no sheet covers, or no seed reached, is open sea.
  const sea = number('sea')
  return { labels: world.map((label) => label || sea), strokes: worldStrokes, width: W, height: H }
}

function writeTrace(): void {
  const { labels: filled, width: W, height: H } = composeWorld()

  // The area image: each area in its review color.
  const areaImage = new Canvas(W, H)
  for (let i = 0; i < filled.length; i++) {
    areaImage.setIndex(i, Number.parseInt(AREAS[filled[i]! - 1]!.color.slice(1), 16))
  }
  areaImage.save(join(OUT, 'trace-areas.png'))

  // The review picture: the areas, outlined by the game's own tracer, each piece named.
  const traced = traceProvinces(filled, W, H, AREAS.length)
  const title = (id: string) =>
    id
      .split('_')
      .map((w) => w[0]!.toUpperCase() + w.slice(1))
      .join(' ')
  const paths: string[] = []
  const names: string[] = []
  traced.provinces.forEach((province, i) => {
    const area = AREAS[i]!
    if (province.pieces.length === 0) return
    const d = province.pieces
      .flatMap((piece) => [piece.outer, ...piece.holes])
      .map((ring) => `M${ring.map(([x, y]) => `${x},${y}`).join('L')}Z`)
      .join('')
    paths.push(`<path d="${d}" fill="${area.color}" fill-rule="evenodd"/>`)
    for (const piece of province.pieces) {
      if (ringArea(piece.outer) < 12_000 || area.kind === 'sea') continue
      const c = ringCentroid(piece.outer)
      names.push(
        `<text x="${c.x.toFixed(0)}" y="${c.y.toFixed(0)}">${title(area.id)}${area.owner && area.owner !== area.id ? ` (${title(area.owner)})` : ''}</text>`,
      )
    }
  })
  const borders = traced.borders
    .map((line) => `M${line.map(([x, y]) => `${x},${y}`).join('L')}`)
    .join('')
  writeFileSync(
    join(OUT, 'trace-review.svg'),
    [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
      `<style>text{font:bold 30px sans-serif;text-anchor:middle;fill:#111;paint-order:stroke;stroke:#fff;stroke-width:5px}</style>`,
      ...paths,
      `<path d="${borders}" fill="none" stroke="#222" stroke-width="2"/>`,
      ...names,
      '</svg>',
      '',
    ].join('\n'),
  )
  console.log(
    `World ${W} x ${H}; areas used: ${traced.provinces.filter((p) => p.pieces.length > 0).length}`,
  )
}

if (isMain) writeTrace()
