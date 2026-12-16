import { z } from '../zod'

// common/ai.json: the world's rules (the log's length) and the AI's: its goal profiles, which countries use
// which, and the numbers its turn runs by.

const id = z.string().min(1)
const ratio = z.number().min(0)
const share = z.number().min(0).max(100)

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
    })
    .default({}),
})

export const aiSchema = z.strictObject({
  world: z.strictObject({ logEntries: z.number().int().min(1) }),
  profiles: z.array(profileSchema),
  countries: z.record(id, id),
  armyEveryDays: z.number().int().min(1),
  retreatWithin: z.number().int().min(0),
  attackRatio: ratio,
  reserveMonths: z.number().int().min(0),
  minStability: z.number(),
  warManpowerPercent: z.number().min(0).max(100),
  peace: z.strictObject({
    demandAt: z.number(),
    whiteAt: z.number(),
    whiteStability: z.number(),
    whiteYears: z.number().int().min(1),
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
  }),
  navy: z.strictObject({
    readyPercent: share,
    splitFrom: z.number().int().min(1),
  }),
})

export type AiFile = z.infer<typeof aiSchema>
