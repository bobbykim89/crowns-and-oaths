import { FREE_TREATIES } from '../../sim'
import { z } from '../zod'
import { meterId, textId, uniqueIds } from './schemas'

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
  | {
      kind:
        'hasAdvisor' | 'foodShortfall' | 'isPlayer' | 'shore' | 'colony' | 'infrastructureBelowMax'
    }
  | { kind: 'months'; in: number[] }
  | { kind: 'hasBuilding'; in?: string[] | undefined }
  | { kind: 'anyOf'; conditions: ConditionFile[] }
  | {
      kind: 'meter'
      meter: string
      atLeast?: number | undefined
      below?: number | undefined
      region?: string | undefined
    }
  | { kind: 'slaveShare'; atLeastPercent?: number | undefined; belowPercent?: number | undefined }
  | { kind: 'inRegion'; in: string[] }
  | { kind: 'atWar'; is: boolean }
  | { kind: 'hasDecision'; decision: string }
  | { kind: 'hasRoute'; partner?: string | undefined }
  | { kind: 'federation'; country?: string | undefined; is?: boolean | undefined }
  | { kind: 'flag'; id: string; is?: boolean | undefined }
  | { kind: 'ownsRegions'; regions: string[]; every: boolean }
  | { kind: 'holdsIn'; country: string; region: string }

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
    /** The event's province is a colony of its owner. */
    z.strictObject({ kind: z.literal('colony') }),
    /** The event's province's infrastructure is below the highest level. */
    z.strictObject({ kind: z.literal('infrastructureBelowMax') }),
    z.strictObject({ kind: z.literal('months'), in: z.array(whole.min(1).max(12)).min(1) }),
    z.strictObject({ kind: z.literal('hasBuilding'), in: z.array(textId).min(1).optional() }),
    z.strictObject({ kind: z.literal('anyOf'), conditions: z.array(conditionSchema).min(2) }),
    /** The country's meter in [atLeast, below), in the meter's points; a regional meter's in `region`. */
    z.strictObject({
      kind: z.literal('meter'),
      meter: meterId,
      atLeast: z.number().optional(),
      below: z.number().optional(),
      region: textId.optional(),
    }),
    /** The province's slave share (a country event: the country's) in [atLeast, below), in percent. */
    z.strictObject({
      kind: z.literal('slaveShare'),
      atLeastPercent: z.number().min(0).max(100).optional(),
      belowPercent: z.number().min(0).max(100).optional(),
    }),
    /** The event's province lies in one of the regions. */
    z.strictObject({ kind: z.literal('inRegion'), in: z.array(textId).min(1) }),
    z.strictObject({ kind: z.literal('atWar'), is: z.boolean() }),
    z.strictObject({ kind: z.literal('hasDecision'), decision: textId }),
    /** A running route to a country or faction; with none, to anyone. */
    z.strictObject({ kind: z.literal('hasRoute'), partner: textId.optional() }),
    /** Whether a country (none: the event's own) is a member of the federation; `is` false for not. */
    z.strictObject({
      kind: z.literal('federation'),
      country: textId.optional(),
      is: z.boolean().optional(),
    }),
    /** Whether the country has the flag set; `is` false for not. */
    z.strictObject({ kind: z.literal('flag'), id: textId, is: z.boolean().optional() }),
    /** Every province of every listed region (`every`), or every province of at least one of them. */
    z.strictObject({
      kind: z.literal('ownsRegions'),
      regions: z.array(textId).min(1),
      every: z.boolean(),
    }),
    /** `country` owns at least one province of `region`. */
    z.strictObject({ kind: z.literal('holdsIn'), country: textId, region: textId }),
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
      /** Gold itself; negative takes. */
      amount: z.number().min(-100_000).max(100_000).optional(),
    })
    .refine(
      (e) => [e.months, e.buildingPercent, e.amount].filter((n) => n !== undefined).length === 1,
      { message: 'gold needs one of months, buildingPercent or amount' },
    ),
  z.strictObject({
    kind: z.literal('food'),
    days: whole.min(-3650).max(3650),
    of: z.enum(['province', 'country']),
  }),
  /** Goods given, or taken (negative) up front. */
  z.strictObject({ kind: z.literal('goods'), amount: z.number().min(-100_000).max(100_000) }),
  /** Equipment given, or taken (negative) up front. */
  z.strictObject({ kind: z.literal('equipment'), amount: z.number().min(-100_000).max(100_000) }),
  z.strictObject({ kind: z.literal('stability'), points: pointChange }),
  z.strictObject({ kind: z.literal('population'), percent: pointChange }),
  /** A share of the slaves in percent: negative frees them, positive brings that many more. */
  z.strictObject({ kind: z.literal('slaves'), percent: pointChange }),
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
  /** Moves the country's meter by points; a lean adds `perMonth` a month for `months`. */
  z.strictObject({
    kind: z.literal('meter'),
    meter: meterId,
    amount: pointChange,
    lean: z.strictObject({ perMonth: pointChange, months: whole.min(1) }).optional(),
    /** A regional meter's region; a province event's defaults to its province's. */
    region: textId.optional(),
  }),
  /** Relation with a country or every country of a faction, or between every pair of the federation. */
  z
    .strictObject({
      kind: z.literal('relation'),
      with: textId.optional(),
      among: z.literal('federation').optional(),
      amount: pointChange,
    })
    .refine((e) => (e.with === undefined) !== (e.among === undefined), {
      message: 'a relation needs with or among, not both',
    }),
  /** A treaty signed at no cost between every pair of the federation's members. */
  z.strictObject({
    kind: z.literal('treaty'),
    treaty: z.enum(FREE_TREATIES),
    among: z.literal('federation'),
  }),
  /** A claim on a country, or on each country of a faction bordering ours (with `every`, on each one). */
  z.strictObject({ kind: z.literal('claim'), on: textId, every: z.literal(true).optional() }),
  /** A permanent faction bonus: percent for a percent stat, add for an add one. */
  z
    .strictObject({
      kind: z.literal('bonus'),
      stat: z.string(),
      percent: z.number().optional(),
      add: z.number().optional(),
    })
    .refine((e) => (e.percent === undefined) !== (e.add === undefined), {
      message: 'a bonus needs percent or add, not both',
    }),
  /** The country's routes with a country or faction (with none, every route), in points. */
  z.strictObject({
    kind: z.literal('routeRelationship'),
    partner: textId.optional(),
    amount: pointChange,
  }),
  z.strictObject({ kind: z.literal('embargo'), on: textId }),
  /** The country's flag set, or cleared with `set` false: a mark conditions read. */
  z.strictObject({ kind: z.literal('flag'), id: textId, set: z.boolean().default(true) }),
  /** Starts a task of tasks.json for the player. */
  z.strictObject({ kind: z.literal('task'), task: textId }),
  /** A modifier on each province `country` owns in `region`. */
  z.strictObject({
    kind: z.literal('regionModifier'),
    country: textId,
    region: textId,
    modifier: modifierKind,
    amount: z.number().min(-100).max(1000),
    months: whole.min(1),
  }),
  /** The country's conquests in `region` become cores in `years` from now on. */
  z.strictObject({ kind: z.literal('coreTime'), region: textId, years: whole.min(0).max(100) }),
  /** The country's provinces in `region` become cores at once. */
  z.strictObject({ kind: z.literal('cores'), region: textId }),
  /** A notice to the player, its text under `notice.<id>`. */
  z.strictObject({ kind: z.literal('notice'), id: meterId }),
  /** The country's meter drifts at `percent` of its rule from now on. */
  z.strictObject({
    kind: z.literal('meterDrift'),
    meter: meterId,
    percent: z.number().min(0).max(1000),
  }),
  /** The country leaves the federation, and its federation meters go. */
  z.strictObject({ kind: z.literal('leaveFederation') }),
  /** The coalition forms against the country now, once. */
  z.strictObject({ kind: z.literal('coalition') }),
  /** A new name (`country.<name>.name`) and ruler's titles (`ui.title.<titles>`), for good. */
  z.strictObject({ kind: z.literal('style'), name: textId, titles: meterId }),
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

/**
 * Raiders disguised as merchants on a random shore of the targets (countries or factions): `chancePercent`
 * to succeed, a third less for each defense; success takes `taxMonths` of the shore's tax, failure moves the
 * relationship by `relation` and gives a claim on us below `claimBelow`.
 */
const raidersSchema = z
  .strictObject({
    kind: z.literal('raiders'),
    targets: z.array(textId).min(1),
    chancePercent: chance,
    taxMonths: whole.min(0),
    relation: pointChange,
    success: repelOutcome,
    failure: repelOutcome,
    claimBelow: points,
  })
  .refine((r) => r.success.id !== r.failure.id, {
    path: ['failure', 'id'],
    message: 'success and failure need different ids',
  })

/**
 * Pirates dressed as one of the targets strike another's sea trade (one with a moving sea route):
 * `chancePercent` to succeed, `convoyChancePercent` while a convoy guards the victim's routes. Success moves
 * the victim's relationship with the disguise by `relation`; failure moves ours with both by `exposed`, and
 * gives each left below `claimBelow` a claim on us.
 */
const estrangementSchema = z
  .strictObject({
    kind: z.literal('estrangement'),
    targets: z.array(textId).min(2),
    chancePercent: chance,
    convoyChancePercent: chance,
    relation: pointChange,
    exposed: pointChange,
    claimBelow: points,
    success: repelOutcome,
    failure: repelOutcome,
  })
  .refine((r) => r.success.id !== r.failure.id, {
    path: ['failure', 'id'],
    message: 'success and failure need different ids',
  })

/** A plot's effects: anything but another plot. */
export const plotEffectSchema = z.union([plainEffectSchema, gambleSchema])

const effectSchema = z.union([
  plainEffectSchema,
  gambleSchema,
  repelSchema,
  raidersSchema,
  estrangementSchema,
  z.strictObject({ kind: z.literal('plot'), plot: textId }),
  /** War at once on a country, with the claim the effect grants; never during a war. */
  z.strictObject({ kind: z.literal('declareWar'), on: textId }),
  /** The current war ends as a white peace. */
  z.strictObject({ kind: z.literal('forcedPeace') }),
])

export type EffectFile = z.infer<typeof effectSchema>
export type PlainEffectFile = z.infer<typeof plainEffectSchema>

/** Whether an effect takes gold, food, goods or equipment up front (not inside a gamble or a repel). */
export function takesUpFront(effect: EffectFile): boolean {
  if (effect.kind === 'gold')
    return (effect.months ?? effect.buildingPercent ?? effect.amount ?? 0) < 0
  if (effect.kind === 'food') return effect.days < 0
  if (effect.kind === 'goods' || effect.kind === 'equipment') return effect.amount < 0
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
    /** Fired once a year for the player, on a rolled day (with weight 0). */
    yearly: z.literal(true).optional(),
    /** A named roll of the events config it rolls on, apart from the shared roll. */
    roll: textId.optional(),
    /** What the campaign record counts its losses and repels as. */
    records: z.enum(['plague', 'piracy']).optional(),
    default: textId,
    options: z
      .array(
        z
          .strictObject({
            id: textId,
            effects: z.array(effectSchema),
            /** While any fails the option is greyed with `blocked`, a text key, as its reason. */
            conditions: z.array(conditionSchema).optional(),
            blocked: z.string().optional(),
          })
          .refine((o) => (o.conditions === undefined) === (o.blocked === undefined), {
            message: 'an option with conditions needs its blocked reason, and only then',
          }),
      )
      .min(1)
      .max(4),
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
    if (event.roll !== undefined && (event.weight === 0 || event.yearly)) {
      ctx.addIssue({
        code: 'custom',
        path: ['roll'],
        message: 'a rolled event is drawn at random: it needs a weight above 0 and no yearly',
      })
    }
    if (event.options.every((o) => o.effects.some(takesUpFront))) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'every option takes gold, food or goods up front',
      })
    }
  })

export type EventFile = z.infer<typeof eventSchema>

/** One file of `common/events/`. */
export const eventsFileSchema = z.strictObject({ events: z.array(eventSchema) })

export const eventsConfigSchema = z.strictObject({
  oneInDays: whole.min(1),
  /** Rolls of their own, by name: the events naming one roll on it at its odds, not on the shared roll. */
  rolls: z.record(textId, z.strictObject({ oneInDays: whole.min(1) })).optional(),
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
        /** A committing decision: taken once, never again. */
        once: z.literal(true).optional(),
      }),
    ),
  })
  .superRefine((file, ctx) => uniqueIds(file.decisions, 'decisions', 'decision', ctx))

export type DecisionsFile = z.infer<typeof decisionsSchema>

/** What a task asks before its deadline. */
const taskConditionSchema = z.discriminatedUnion('kind', [
  /** The player's naval dominance at `atLeast` in a sea zone touching `touching`'s land. */
  z.strictObject({ kind: z.literal('dominance'), touching: textId, atLeast: points }),
  /** An army of the player's in `country`'s land. */
  z.strictObject({ kind: z.literal('armyIn'), country: textId }),
  /** Only the months to pass: met at the deadline. */
  z.strictObject({ kind: z.literal('wait') }),
  /** A level of infrastructure built in the province of the event that set it. */
  z.strictObject({ kind: z.literal('infrastructure') }),
])

export const tasksSchema = z
  .strictObject({
    tasks: z.array(
      z.strictObject({
        id: textId,
        months: whole.min(1),
        condition: taskConditionSchema,
        success: z.array(effectSchema),
        failure: z.array(effectSchema),
      }),
    ),
  })
  .superRefine((file, ctx) => uniqueIds(file.tasks, 'tasks', 'task', ctx))

export type TasksFile = z.infer<typeof tasksSchema>
export type EventsConfigFile = z.infer<typeof eventsConfigSchema>
