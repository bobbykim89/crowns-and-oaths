import { z } from 'zod'

// Zod probes for eval (`new Function`) to speed up object parsing. Our CSP forbids eval, so the probe would
// be a policy violation on every start-up. Jitless mode skips it; the map is parsed once, so speed is moot.
z.config({ jitless: true })

// The province data format. The placeholder map uses it now, and the real map will be a swap of the data
// file, not of code. Zod checks each field; validateMap checks the rules that span provinces.

const terrainSchema = z.enum(['plains', 'forest', 'hills', 'mountains', 'sea'])

const provinceSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  kind: z.enum(['land', 'sea']),
  terrain: terrainSchema,
  /** Realm ID; null for sea zones and unowned land. */
  owner: z.string().nullable(),
  /** Outline in world units. The first point isn't repeated; the closing edge is implied. */
  polygon: z.array(z.tuple([z.number(), z.number()])),
  neighbors: z.array(z.number().int()),
})

const realmSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
})

export const mapFileSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
  /** The province the Home key centers on. */
  capitalProvinceId: z.number().int(),
  realms: z.array(realmSchema),
  provinces: z.array(provinceSchema),
})

export type Terrain = z.infer<typeof terrainSchema>
export type Province = z.infer<typeof provinceSchema>
export type Realm = z.infer<typeof realmSchema>
export type GameMap = z.infer<typeof mapFileSchema>

/** Every cross-province rule the map breaks, one message each, in rule order. Empty when the map is valid. */
export function validateMap(map: GameMap): string[] {
  const problems: string[] = []
  const byId = new Map<number, Province>()
  for (const p of map.provinces) {
    if (byId.has(p.id)) problems.push(`duplicate province id ${p.id}`)
    byId.set(p.id, p)
  }
  for (const p of map.provinces) {
    for (const n of p.neighbors) {
      if (!byId.has(n)) problems.push(`province ${p.id} lists unknown neighbor ${n}`)
    }
  }
  for (const p of map.provinces) {
    for (const n of p.neighbors) {
      const other = byId.get(n)
      if (other && !other.neighbors.includes(p.id)) {
        problems.push(`province ${p.id} lists ${n} as a neighbor but ${n} does not list ${p.id}`)
      }
    }
  }
  for (const p of map.provinces) {
    if (p.polygon.length < 3) problems.push(`province ${p.id} polygon has fewer than 3 points`)
  }
  for (const p of map.provinces) {
    if (p.kind === 'sea' && p.owner !== null) problems.push(`sea zone ${p.id} has an owner`)
  }
  for (const p of map.provinces) {
    if ((p.kind === 'sea') !== (p.terrain === 'sea')) {
      problems.push(`province ${p.id} kind and terrain disagree`)
    }
  }
  const realmIds = new Set(map.realms.map((r) => r.id))
  for (const p of map.provinces) {
    if (p.owner !== null && !realmIds.has(p.owner)) {
      problems.push(`province ${p.id} has unknown owner ${p.owner}`)
    }
  }
  const capital = byId.get(map.capitalProvinceId)
  if (!capital) problems.push(`capital ${map.capitalProvinceId} does not exist`)
  else if (capital.kind !== 'land') {
    problems.push(`capital ${map.capitalProvinceId} is not a land province`)
  }
  return problems
}

/** Checks a loaded map file. Throws one Error listing every problem found. */
export function parseMap(json: unknown): GameMap {
  const map = mapFileSchema.parse(json)
  const problems = validateMap(map)
  if (problems.length > 0) throw new Error(`Invalid map:\n${problems.join('\n')}`)
  return map
}
