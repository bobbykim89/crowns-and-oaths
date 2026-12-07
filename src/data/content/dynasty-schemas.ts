import { z } from '../zod'
import { plotEffectSchema } from './event-schemas'
import { textId, uniqueIds } from './schemas'

// The royal families: traits, the dynasty's chances and ages, and the scenario's starting families, in data
// units (points, percents, years). dynasty-content.ts turns them into the rules' millionths and checks what
// spans files.

const whole = z.number().int()
const age = whole.min(0).max(120)
const percentChance = z.number().min(0).max(100)
const pointChange = z.number().min(-100).max(100)
const percentChange = z.number().min(-100).max(1000)
const sex = z.enum(['male', 'female'])

const ageRange = z
  .tuple([age, age])
  .refine(([low, high]) => low <= high, { message: 'the first age must not be above the second' })

export const traitsSchema = z
  .strictObject({
    traits: z
      .array(
        z.strictObject({
          id: textId,
          /** Its odds at birth: 1 in this. */
          oneIn: z.number().min(1),
          stability: pointChange.optional(),
          /** Points of the corruption rate. */
          corruption: pointChange.optional(),
          production: percentChange.optional(),
          research: percentChange.optional(),
          diplomacy: percentChange.optional(),
          trade: percentChange.optional(),
          attack: percentChange.optional(),
          defense: percentChange.optional(),
        }),
      )
      .min(1),
  })
  .superRefine((file, ctx) => {
    uniqueIds(file.traits, 'traits', 'trait', ctx)
    const total = file.traits.reduce((sum, t) => sum + 1 / t.oneIn, 0)
    if (Math.abs(total - 1) > 1e-9) {
      ctx.addIssue({
        code: 'custom',
        path: ['traits'],
        message: `odds add up to ${Math.round(total * 10_000) / 10_000}, not 1`,
      })
    }
  })

export type TraitsFile = z.infer<typeof traitsSchema>

export const dynastySchema = z.strictObject({
  cultures: z.record(
    textId,
    z.strictObject({ male: z.array(textId).min(1), female: z.array(textId).min(1) }),
  ),
  deathPercentByAge: z
    .array(z.strictObject({ from: age, percent: percentChance }))
    .min(1)
    .superRefine((bands, ctx) => {
      if (bands[0]!.from !== 0) {
        ctx.addIssue({ code: 'custom', path: [0, 'from'], message: 'the first band starts at 0' })
      }
      bands.forEach((b, i) => {
        if (i > 0 && b.from <= bands[i - 1]!.from) {
          ctx.addIssue({ code: 'custom', path: [i, 'from'], message: 'ages must rise' })
        }
      })
    }),
  childDeathPercent: percentChance,
  birth: z.strictObject({ percent: percentChance, motherFrom: age, motherTo: age }),
  revealAge: age,
  adultAge: age,
  regencyStability: pointChange,
  crisis: z.strictObject({
    stabilityTarget: pointChange,
    months: whole.min(1),
    age: ageRange,
  }),
  electionAge: ageRange,
  heirCost: z.strictObject({ passOver: pointChange, daughter: pointChange }),
  announced: z.array(textId),
  chronicleLength: whole.min(1),
  marriage: z.strictObject({
    event: textId,
    delayMonths: whole.min(0),
    retryMonths: whole.min(1),
    age: ageRange,
    matches: whole.min(1),
  }),
  natureShows: z.strictObject({ event: textId, traits: z.array(textId) }),
  plots: z
    .array(
      z.strictObject({
        id: textId,
        target: z.enum(['child', 'ruler']),
        cooldownYears: whole.min(0).default(0),
        effects: z.array(plotEffectSchema).min(1),
      }),
    )
    .superRefine((plots, ctx) => uniqueIds(plots, 'plots', 'plot', ctx)),
})

export type DynastyFile = z.infer<typeof dynastySchema>

const startPerson = z.strictObject({ given: textId, sex, age })

export const dynastiesSchema = z.strictObject({
  dynasties: z.record(
    textId,
    z.strictObject({
      house: textId.optional(),
      successionLaw: z.boolean().default(false),
      ruler: startPerson.extend({ regnal: whole.min(1).default(1), trait: textId.optional() }),
      spouse: z.strictObject({ given: textId, age }).optional(),
      children: z.array(startPerson).optional(),
    }),
  ),
})

export type DynastiesFile = z.infer<typeof dynastiesSchema>
