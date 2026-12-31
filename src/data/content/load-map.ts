import type { LuxuriesFile } from './luxury-content'
import { labelPixels } from '../map/labels'
import type { ProvinceImage } from '../map/png'
import { traceProvinces, type Traced } from '../map/trace'
import type { z } from '../zod'
import type { provincesSchema, regionsSchema, terrainSchema } from './schemas'

// The map's own checks: the province list against the terrain and region files, then the image against the
// province list. load-content.ts runs them and assembles the result.

export type ProvincesFile = z.infer<typeof provincesSchema>
export type TerrainFile = z.infer<typeof terrainSchema>
export type RegionsFile = z.infer<typeof regionsSchema>
/** Reports a problem as "file: field: message", or "file: message" when it has no field. */
type Report = (file: string, field: string | null, message: string) => void

export const MAP_FILES = {
  provinces: 'map/provinces.json',
  image: 'map/provinces.png',
  regions: 'map/regions.json',
  terrain: 'common/terrain.json',
} as const

/** At most this many lines for one kind of image problem; the rest are counted in one more line. */
const MAX_LINES = 20

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`

/** A province's color as the image stores it, 0xRRGGBB. */
export const colorValue = (color: string) => Number.parseInt(color.slice(1), 16)

/** Checks each province's color, terrain, features and region. Terrain and regions may be missing. */
export function checkProvinceList(
  list: ProvincesFile['provinces'],
  terrain: TerrainFile | undefined,
  regions: RegionsFile | undefined,
  luxuries: LuxuriesFile | undefined,
  report: Report,
): void {
  const file = MAP_FILES.provinces
  const at = (i: number, field?: string) => `provinces.${i}${field ? `.${field}` : ''}`
  const ids = new Set<string>()
  const colors = new Map<number, string>()
  const terrainIds = new Set(terrain?.terrains.map((t) => t.id))
  const featureIds = new Set(terrain?.features.map((f) => f.id))
  const regionIds = new Set(regions?.regions.map((r) => r.id))
  const luxuryIds = new Set(luxuries?.kinds.map((k) => k.id))

  list.forEach((p, i) => {
    if (ids.has(p.id)) report(file, at(i, 'id'), `duplicate province "${p.id}"`)
    ids.add(p.id)
    const value = colorValue(p.color)
    const holder = colors.get(value)
    if (holder !== undefined) {
      report(file, at(i, 'color'), `duplicate color ${hex(value)} (also "${holder}")`)
    } else colors.set(value, p.id)

    if (terrain && !terrainIds.has(p.terrain)) {
      report(file, at(i, 'terrain'), `unknown terrain "${p.terrain}"`)
    } else if ((p.kind === 'sea') !== (p.terrain === 'sea')) {
      report(file, at(i, 'terrain'), 'kind and terrain disagree')
    }
    for (const feature of p.features) {
      if (feature === 'shore') {
        report(file, at(i, 'features'), `"shore" is worked out from the map; don't list it`)
      } else if (terrain && !featureIds.has(feature)) {
        report(file, at(i, 'features'), `unknown feature "${feature}"`)
      }
    }

    if (p.kind === 'land' && p.region === null) {
      report(file, at(i, 'region'), 'a land province needs a region')
    } else if (p.kind !== 'land' && p.region !== null) {
      report(file, at(i, 'region'), 'only land provinces have a region')
    } else if (p.region !== null && regions && !regionIds.has(p.region)) {
      report(file, at(i, 'region'), `unknown region "${p.region}"`)
    }

    if (p.luxury === undefined) return
    if (p.kind !== 'land') {
      report(file, at(i, 'luxury'), 'only land provinces have a luxury')
    } else if (luxuries && !luxuryIds.has(p.luxury)) {
      report(file, at(i, 'luxury'), `unknown luxury "${p.luxury}"`)
    }
  })
}

/**
 * Gives every pixel its province, then traces the outlines. Returns undefined, having reported why, when the
 * image can't be traced: a color no province uses, or a province with no pixels.
 */
export function traceImage(
  image: ProvinceImage,
  list: ProvincesFile['provinces'],
  report: Report,
): { labels: Uint16Array; traced: Traced } | undefined {
  const numbers = new Map(list.map((p, i) => [colorValue(p.color), i + 1]))
  const { labels, unknown } = labelPixels(image.pixels, image.width, numbers)

  let traceable = true
  if (unknown.length > 0) {
    traceable = false
    for (const u of unknown.slice(0, MAX_LINES)) {
      const plural = u.pixels === 1 ? '' : 's'
      report(
        MAP_FILES.image,
        `pixel (${u.x}, ${u.y})`,
        `color ${hex(u.color)} has no province (${u.pixels} pixel${plural})`,
      )
    }
    const more = unknown.length - MAX_LINES
    if (more > 0) {
      report(
        MAP_FILES.image,
        null,
        `and ${more} more color${more === 1 ? '' : 's'} with no province`,
      )
    }
  }

  const counts = new Uint32Array(list.length + 1)
  for (const label of labels) counts[label]!++
  list.forEach((_, i) => {
    if (counts[i + 1] === 0) {
      traceable = false
      report(MAP_FILES.provinces, `provinces.${i}`, `no pixels in ${MAP_FILES.image}`)
    }
  })
  if (!traceable) return undefined

  const traced = traceProvinces(labels, image.width, image.height, list.length)
  // Every province with pixels must have something to draw (and a center for Home).
  let drawable = true
  traced.provinces.forEach((p, i) => {
    if (p.pieces.length === 0) {
      drawable = false
      report(
        MAP_FILES.image,
        null,
        `"${list[i]!.id}" has no outline to draw; make it at least 2 pixels wide`,
      )
    }
  })
  for (const s of traced.stray.slice(0, MAX_LINES)) {
    const plural = s.pixels === 1 ? '' : 's'
    report(
      MAP_FILES.image,
      `pixel (${s.x}, ${s.y})`,
      `a piece of "${list[s.label - 1]!.id}" only ${s.pixels} pixel${plural} big; usually stray anti-aliasing`,
    )
  }
  const more = traced.stray.length - MAX_LINES
  if (more > 0)
    report(MAP_FILES.image, null, `and ${more} more stray piece${more === 1 ? '' : 's'}`)
  return drawable ? { labels, traced } : undefined
}
