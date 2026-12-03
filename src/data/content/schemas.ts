import { z } from '../zod'

// One schema per pack file. Each checks a file on its own; load-content.ts checks the rules that span files.

/** The text IDs files use for countries, provinces, months and topics. */
export const textId = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, 'must be lower-case letters, digits and _, starting with a letter')

const whole = z.number().int()

export const packSchema = z.strictObject({
  id: textId,
  name: z.string().min(1),
  version: z.string().min(1),
})

export const calendarSchema = z
  .strictObject({
    months: z.array(z.strictObject({ id: textId, days: whole.min(28).max(31) })).length(12),
  })
  .superRefine((cal, ctx) => {
    const seen = new Set<string>()
    cal.months.forEach((m, i) => {
      if (seen.has(m.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['months', i, 'id'],
          message: `duplicate month "${m.id}"`,
        })
      }
      seen.add(m.id)
    })
    const total = cal.months.reduce((sum, m) => sum + m.days, 0)
    if (total !== 365) {
      ctx.addIssue({
        code: 'custom',
        path: ['months'],
        message: `the year must have 365 days, not ${total}`,
      })
    }
  })

const speed = z.number().positive()
export const speedsSchema = z
  .strictObject({ daysPerSecond: z.tuple([speed, speed, speed, speed, speed]) })
  .superRefine((s, ctx) => {
    if (s.daysPerSecond.some((v, i) => i > 0 && v <= s.daysPerSecond[i - 1]!)) {
      ctx.addIssue({
        code: 'custom',
        path: ['daysPerSecond'],
        message: 'speeds must be strictly increasing from x1 to x5',
      })
    }
  })

export const countriesSchema = z.strictObject({
  countries: z.array(
    z.strictObject({
      id: textId,
      color: z.string().regex(/^#[0-9a-f]{6}$/i, 'must be a color like #c0504d'),
      playable: z.boolean(),
    }),
  ),
})

const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'must be a color like #c0504d')

/** Adds a "duplicate" issue for every entry whose id was already used. */
function uniqueIds(
  list: readonly { id: string }[],
  path: string,
  what: string,
  ctx: z.RefinementCtx,
) {
  const seen = new Set<string>()
  list.forEach((entry, i) => {
    if (seen.has(entry.id)) {
      ctx.addIssue({
        code: 'custom',
        path: [path, i, 'id'],
        message: `duplicate ${what} "${entry.id}"`,
      })
    }
    seen.add(entry.id)
  })
}

/** Everything about each province except its shape, which is its color's pixels in map/provinces.png. */
export const provincesSchema = z.strictObject({
  provinces: z.array(
    z.strictObject({
      id: textId,
      /** Its color in map/provinces.png. */
      color,
      kind: z.enum(['land', 'sea', 'wasteland']),
      /** A terrain ID from common/terrain.json. */
      terrain: textId,
      /** Feature IDs set by hand; "shore" is worked out from the map. */
      features: z.array(textId),
      /** A region ID for land provinces; null for sea zones and wasteland. */
      region: textId.nullable(),
    }),
  ),
})

export const terrainSchema = z
  .strictObject({
    terrains: z.array(z.strictObject({ id: textId, color })),
    features: z.array(z.strictObject({ id: textId })),
  })
  .superRefine((file, ctx) => {
    uniqueIds(file.terrains, 'terrains', 'terrain', ctx)
    uniqueIds(file.features, 'features', 'feature', ctx)
    if (!file.terrains.some((t) => t.id === 'sea')) {
      ctx.addIssue({ code: 'custom', path: ['terrains'], message: 'needs a "sea" terrain' })
    }
    if (!file.features.some((f) => f.id === 'shore')) {
      ctx.addIssue({ code: 'custom', path: ['features'], message: 'needs a "shore" feature' })
    }
  })

export const regionsSchema = z
  .strictObject({ regions: z.array(z.strictObject({ id: textId })) })
  .superRefine((file, ctx) => uniqueIds(file.regions, 'regions', 'region', ctx))

export const scenarioSchema = z.strictObject({
  startDate: z.strictObject({ year: whole.min(1), month: whole.min(1), day: whole.min(1) }),
  /** The country whose capital the Home key centers on, until faction select exists. */
  defaultCountry: textId,
  /** Province ID → country ID. Land not listed has no owner. */
  owners: z.record(textId, textId),
  /** Country ID → province ID. */
  capitals: z.record(textId, textId),
})

export const wikiTopicsSchema = z
  .strictObject({
    /** The article the wiki opens on the first time. */
    start: z.string().min(1),
    /** Every topic, in display order. */
    topics: z.array(z.strictObject({ id: textId })),
  })
  .superRefine((file, ctx) => {
    // A repeated topic would list its articles twice, and the wiki's search index refuses duplicate articles.
    const seen = new Set<string>()
    file.topics.forEach((t, i) => {
      if (seen.has(t.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['topics', i, 'id'],
          message: `duplicate topic "${t.id}"`,
        })
      }
      seen.add(t.id)
    })
  })
