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

export const provincesSchema = z.strictObject({
  width: z.number().positive(),
  height: z.number().positive(),
  provinces: z.array(
    z.strictObject({
      id: textId,
      kind: z.enum(['land', 'sea']),
      terrain: z.enum(['plains', 'forest', 'hills', 'mountains', 'sea']),
      polygon: z.array(z.tuple([z.number(), z.number()])),
      neighbors: z.array(textId),
    }),
  ),
})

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
