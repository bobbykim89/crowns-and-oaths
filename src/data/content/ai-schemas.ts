import { z } from '../zod'
import { conditionSchema } from './event-schemas'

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

/** Each area's share of free income; they add up to 100. */
const prioritiesSchema = z.strictObject({
  army: share,
  navy: share,
  building: share,
  trade: share,
})

const band = z.strictObject({ min: z.number(), max: z.number() })

const temperamentSchema = z.strictObject({
  id,
  chancePercent: share,
  attacks: z.enum(['never', 'rivals', 'rivalsAndNeighbours']).optional(),
  pactsWithNeighbours: z.boolean().default(false),
  decisions: z.array(z.strictObject({ id, strengthRatio: ratio.optional() })),
})

const months = z.number().int().min(1)

/** An exit's condition: an event condition, or one of the AI's own kinds. */
const stageConditionSchema = z.union([
  conditionSchema,
  z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('of'),
      country: id,
      conditions: z.array(conditionSchema).min(1),
      ifGone: z.boolean().default(false),
    }),
    z.strictObject({ kind: z.literal('goldMonths'), months }),
    z.strictObject({ kind: z.literal('lostWar'), months }),
    z.strictObject({ kind: z.literal('federationAtWar'), is: z.boolean() }),
    z.strictObject({ kind: z.literal('ownsHomeRegion') }),
  ]),
])

const stageSchema = z.strictObject({
  id,
  friends: z.array(id).optional(),
  rivals: z.array(id).optional(),
  attacks: z.enum(['never', 'rivals', 'rivalsAndNeighbours']).optional(),
  ratio: ratio.optional(),
  weights: weightsSchema.partial().optional(),
  priorities: prioritiesSchema.optional(),
  /** Regions it holds old claims on while in this stage. */
  claims: z.array(id).default([]),
  targets: z
    .strictObject({
      only: z.array(id).optional(),
      busyOnly: z.boolean().default(false),
      first: z.array(id).default([]),
    })
    .default({ busyOnly: false, first: [] }),
  next: z.array(z.strictObject({ to: id, months, when: z.array(stageConditionSchema).min(1) })),
})

const profileSchema = z.strictObject({
  id,
  friends: z.array(id),
  rivals: z.array(id),
  attacks: z.enum(['never', 'rivals', 'rivalsAndNeighbours']),
  ratio,
  withoutClaim: z.boolean(),
  priorities: prioritiesSchema,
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
  /** Its stages, in order; the first is where a country starts. */
  stages: z.array(stageSchema).default([]),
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
  swapSharePercent: z.number().gt(0).max(100),
  savings: z.strictObject({
    limits: z.strictObject({ army: ratio, navy: ratio, building: ratio, trade: ratio }),
    warPercent: share,
    threatRatio: ratio,
    threatPercent: share,
    luxuriesBelowPercent: share,
    unhappyPercent: share,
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
    equipmentDrawdownMonths: z.number().int().min(1),
    importBudgetPercent: ratio,
    importBelowPercent: share,
    routePaybackMonths: z.number().int().min(1),
    swapPercent: z.number().min(100),
    goodsSurplusYears: z.number().int().min(0),
    goodsFloor: z.number().min(0),
    shipMonths: z.number().int().min(1),
    shipsAtOnce: z.number().int().min(0),
    luxuryBudgetPercent: ratio,
    middlemanPercent: z.number().min(100),
    middlemanChoices: z.number().int().min(1),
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
