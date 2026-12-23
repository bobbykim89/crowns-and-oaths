import { z } from '../zod'

// common/ai.json: the world's rules (the log's length) and the AI's: its goal profiles, which countries use
// which, and the numbers its turn runs by.

const id = z.string().min(1)
const ratio = z.number().min(0)
const share = z.number().min(0).max(100)

const weightsSchema = z.strictObject({
  gold: z.number(),
  stability: z.number(),
  meter: z.number(),
  relations: z.number(),
  land: z.number(),
  safety: z.number(),
})

const band = z.strictObject({ min: z.number(), max: z.number() })

const temperamentSchema = z.strictObject({
  id,
  chancePercent: share,
  attacks: z.enum(['never', 'rivals', 'rivalsAndNeighbours']).optional(),
  pactsWithNeighbours: z.boolean().default(false),
  decisions: z.array(z.strictObject({ id, strengthRatio: ratio.optional() })),
})

const profileSchema = z.strictObject({
  id,
  friends: z.array(id),
  rivals: z.array(id),
  attacks: z.enum(['never', 'rivals', 'rivalsAndNeighbours']),
  ratio,
  withoutClaim: z.boolean(),
  armySharePercent: share,
  warArmySharePercent: share,
  actionsPerMonth: z.number().int().min(0),
  prefers: z.enum(['provinces', 'trade']),
  tradeMinded: z.boolean(),
  research: z.array(z.enum(['production', 'military', 'government', 'commerce'])),
  advisors: z.array(id),
  embargoRivals: z.boolean(),
  navySharePercent: share,
  guardsColonialLanes: z.boolean(),
  habits: z
    .strictObject({
      raids: z.strictObject({ months: z.array(z.number().int().min(1)) }).optional(),
      temperament: z.strictObject({ kinds: z.array(temperamentSchema).min(1) }).optional(),
      suppression: z.strictObject({ below: z.number() }).optional(),
      colonizes: z.strictObject({ sites: z.number().int().min(1) }).optional(),
    })
    .default({}),
  /** Changes to `choices.weights` for this profile. */
  weights: weightsSchema.partial().default({}),
  meter: z
    .strictObject({
      id,
      ...band.shape,
      war: band.optional(),
      danger: z
        .strictObject({ below: z.number().optional(), above: z.number().optional() })
        .optional(),
      warFrom: z.number().optional(),
    })
    .optional(),
})

export const aiSchema = z.strictObject({
  world: z.strictObject({ logEntries: z.number().int().min(1) }),
  profiles: z.array(profileSchema),
  countries: z.record(id, id),
  armyEveryDays: z.number().int().min(1),
  retreatWithin: z.number().int().min(0),
  gather: z.strictObject({
    percent: z.number().int().min(0).max(100),
    within: z.number().int().min(0),
  }),
  attackRatio: ratio,
  reserveMonths: z.number().int().min(0),
  minStability: z.number(),
  warManpowerPercent: z.number().min(0).max(100),
  // Shares of a lead: within reach at this share of what declaring needs; a busy target needs this share of the ratio.
  reachShare: z.number().gt(0).max(1),
  busyRatio: z.number().gt(0).max(1),
  idleGold: z.strictObject({
    months: z.number().int().min(0),
    drawdownMonths: z.number().int().min(1),
  }),
  peace: z.strictObject({
    demandAt: z.number(),
    whiteAt: z.number(),
    whiteStability: z.number(),
  }),
  economy: z.strictObject({
    tax: z.strictObject({
      high: id,
      moderate: id,
      low: id,
      highFrom: z.number(),
      lowBelow: z.number(),
    }),
    foodShortDays: z.number().int().min(0),
    foodShortWeight: ratio,
    fortressGoldPerMonth: ratio,
    proposeToPlayerMonths: z.number().int().min(0),
    growthYears: z.number().int().min(0),
    equipmentShortWeight: ratio,
    mineralsYears: z.number().int().min(0),
  }),
  navy: z.strictObject({
    readyPercent: share,
    splitFrom: z.number().int().min(1),
  }),
  choices: z.strictObject({
    /** Every profile's weights, but those it changes. */
    weights: weightsSchema,
    localStabilityShare: ratio,
    bonusPerPercent: ratio,
    treatyAsRelation: ratio,
    taskChancePercent: share,
  }),
})

export type AiFile = z.infer<typeof aiSchema>
