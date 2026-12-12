import { z } from '../zod'
import { textId, uniqueIds } from './schemas'

// Events and decisions: conditions and effects from a fixed set of kinds, in data units (points, percents,
// days, months). event-content.ts turns them into the rules' millionths and checks the names they use.

const whole = z.number().int()
const points = z.number().min(0).max(100)
const pointChange = z.number().min(-100).max(100)
const chance = whole.min(0).max(100)

export type ConditionFile =
  | { kind: 'stabilityBelow' | 'stabilityAtLeast' | 'localStabilityBelow'; points: number }
  | { kind: 'taxLevelAtLeast' | 'taxLevelAtMost'; level: string }
  | { kind: 'harvest'; in: string[] }
  | { kind: 'corruptionAtLeast'; percent: number }
  | { kind: 'hasAdvisor' | 'foodShortfall' | 'isPlayer' | 'shore' }
  | { kind: 'months'; in: number[] }
  | { kind: 'hasBuilding'; in?: string[] | undefined }
  | { kind: 'anyOf'; conditions: ConditionFile[] }

export const conditionSchema: z.ZodType<ConditionFile> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('stabilityBelow'), points }),
    z.strictObject({ kind: z.literal('stabilityAtLeast'), points }),
    z.strictObject({ kind: z.literal('localStabilityBelow'), points }),
    z.strictObject({ kind: z.literal('taxLevelAtLeast'), level: textId }),
    z.strictObject({ kind: z.literal('taxLevelAtMost'), level: textId }),
    z.strictObject({ kind: z.literal('harvest'), in: z.array(textId).min(1) }),
    z.strictObject({ kind: z.literal('corruptionAtLeast'), percent: z.number().min(0).max(100) }),
    z.strictObject({ kind: z.literal('hasAdvisor') }),
    z.strictObject({ kind: z.literal('foodShortfall') }),
    z.strictObject({ kind: z.literal('isPlayer') }),
    z.strictObject({ kind: z.literal('shore') }),
    z.strictObject({ kind: z.literal('months'), in: z.array(whole.min(1).max(12)).min(1) }),
    z.strictObject({ kind: z.literal('hasBuilding'), in: z.array(textId).min(1).optional() }),
    z.strictObject({ kind: z.literal('anyOf'), conditions: z.array(conditionSchema).min(2) }),
  ]),
)

const modifierKind = z.enum(['stabilityTarget', 'localStability', 'tax', 'farming', 'corruption'])

const plainEffectSchema = z.discriminatedUnion('kind', [
  z
    .strictObject({
      kind: z.literal('gold'),
      /** Months of tax; negative takes. */
      months: z.number().min(-120).max(120).optional(),
      /** A share of the event's building's gold price, in percent; negative takes. */
      buildingPercent: z.number().min(-1000).max(1000).optional(),
    })
    .refine((e) => (e.months === undefined) !== (e.buildingPercent === undefined), {
      message: 'gold needs months or buildingPercent, not both',
    }),
  z.strictObject({
    kind: z.literal('food'),
    days: whole.min(-3650).max(3650),
    of: z.enum(['province', 'country']),
  }),
  z.strictObject({ kind: z.literal('stability'), points: pointChange }),
  z.strictObject({ kind: z.literal('population'), percent: pointChange }),
  z.strictObject({
    kind: z.literal('modifier'),
    modifier: modifierKind,
    /** Points for stabilityTarget, localStability and corruption; percent for tax and farming. */
    amount: z.number().min(-100).max(1000),
    months: whole.min(1),
    on: z.enum(['country', 'province']),
  }),
  z.strictObject({
    kind: z.literal('taxLevel'),
    steps: whole.refine((n) => n !== 0, 'must not be 0'),
  }),
  z.strictObject({ kind: z.literal('revolt') }),
  z.strictObject({ kind: z.literal('loseBuilding') }),
  z.strictObject({
    kind: z.literal('spread'),
    percent: chance,
    percentPerInfrastructure: pointChange.optional(),
    halvedBy: textId.optional(),
    minPercent: chance.optional(),
  }),
  z.strictObject({ kind: z.literal('advisorLeaves') }),
  z.strictObject({ kind: z.literal('leaveFamily') }),
  z.strictObject({ kind: z.literal('dies') }),
  /** Weds the ruler to the marriage offer's match at this index. */
  z.strictObject({ kind: z.literal('marry'), match: whole.min(0) }),
])

const gambleSchema = z.strictObject({
  kind: z.literal('gamble'),
  outcomes: z
    .array(z.strictObject({ id: textId, chance, effects: z.array(plainEffectSchema) }))
    .min(2)
    .superRefine((outcomes, ctx) => {
      const total = outcomes.reduce((sum, o) => sum + o.chance, 0)
      if (total !== 100) {
        ctx.addIssue({ code: 'custom', message: `chances add up to ${total}, not 100` })
      }
      const seen = new Set<string>()
      outcomes.forEach((o, i) => {
        if (seen.has(o.id)) {
          ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `duplicate outcome "${o.id}"` })
        }
        seen.add(o.id)
      })
    }),
})

const repelOutcome = z.strictObject({ id: textId, effects: z.array(plainEffectSchema) })

/** Pirates landing: each protection of the event's province gives `percentPerProtection` to repel them. */
const repelSchema = z
  .strictObject({
    kind: z.literal('repel'),
    percentPerProtection: chance,
    dominanceAtLeast: points,
    repelled: repelOutcome,
    raided: repelOutcome,
  })
  .refine((r) => r.repelled.id !== r.raided.id, {
    path: ['raided', 'id'],
    message: 'repelled and raided need different ids',
  })

/** A plot's effects: anything but another plot. */
export const plotEffectSchema = z.union([plainEffectSchema, gambleSchema])

const effectSchema = z.union([
  plainEffectSchema,
  gambleSchema,
  repelSchema,
  z.strictObject({ kind: z.literal('plot'), plot: textId }),
])

export type EffectFile = z.infer<typeof effectSchema>
export type PlainEffectFile = z.infer<typeof plainEffectSchema>

/** Whether an effect takes gold or food up front (not inside a gamble or a repel). */
export function takesUpFront(effect: EffectFile): boolean {
  if (effect.kind === 'gold') return (effect.months ?? effect.buildingPercent ?? 0) < 0
  if (effect.kind === 'food') return effect.days < 0
  return false
}

const eventSchema = z
  .strictObject({
    id: textId,
    scope: z.enum(['country', 'province']),
    who: z.array(textId).min(1).optional(),
    conditions: z.array(conditionSchema),
    /** 0: never drawn at random; only the rules that own it fire it. */
    weight: whole.min(0),
    cooldownMonths: whole.min(0),
    default: textId,
    options: z
      .array(z.strictObject({ id: textId, effects: z.array(effectSchema) }))
      .min(1)
      .max(3),
  })
  .superRefine((event, ctx) => {
    uniqueIds(event.options, 'options', 'option', ctx)
    if (!event.options.some((o) => o.id === event.default)) {
      ctx.addIssue({
        code: 'custom',
        path: ['default'],
        message: `default option "${event.default}" is not one of its options`,
      })
    }
    if (event.options.every((o) => o.effects.some(takesUpFront))) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'every option takes gold or food up front',
      })
    }
  })

export type EventFile = z.infer<typeof eventSchema>

/** One file of `common/events/`. */
export const eventsFileSchema = z.strictObject({ events: z.array(eventSchema) })

export const eventsConfigSchema = z.strictObject({
  oneInDays: whole.min(1),
  minMonthOfTaxGold: z.number().min(0),
  revolt: z.strictObject({ localStability: pointChange, months: whole.min(1) }),
  spreadDelayDays: whole.min(1),
})

export const decisionsSchema = z
  .strictObject({
    decisions: z.array(
      z.strictObject({
        id: textId,
        who: z.array(textId).min(1).optional(),
        conditions: z.array(conditionSchema),
        effects: z.array(effectSchema),
        cooldownMonths: whole.min(0),
      }),
    ),
  })
  .superRefine((file, ctx) => uniqueIds(file.decisions, 'decisions', 'decision', ctx))

export type DecisionsFile = z.infer<typeof decisionsSchema>
export type EventsConfigFile = z.infer<typeof eventsConfigSchema>
