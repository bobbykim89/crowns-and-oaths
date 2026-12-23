import { z } from '../zod'
import { textId } from './schemas'

// Diplomacy in data units (points, percents, years): the rules in common/diplomacy.json and the scenario's
// starting relations in scenarios/149/relations.json. diplomacy-content.ts turns them into the rules'
// millionths and checks what spans files.

const whole = z.number().int()
const points = z.number().min(0).max(100)
const pointChange = z.number().min(-100).max(100)
const wholePoints = whole.min(0).max(100)
const percent = z.number().min(0).max(100)

const treaty = z.strictObject({
  /** Diplomatic power. */
  cost: points,
  /** Whole points the relationship is measured against in the acceptance total. */
  threshold: wholePoints,
  embassy: z.boolean().optional(),
  years: whole.min(1).optional(),
})

export const diplomacySchema = z.strictObject({
  power: z.strictObject({
    cap: points,
    start: points,
    perDay: z.number().min(0).max(100),
    embassyPercent: percent,
  }),
  driftPerMonth: points,
  relationAction: z.strictObject({ powerPerDay: points, pointsPerDay: points }),
  // The wait between insults is at least the block, so no one is kept blocked for good.
  insult: z
    .strictObject({
      cost: points,
      points: points,
      blockMonths: z.number().int().min(1),
      againMonths: z.number().int().min(1),
    })
    .refine((i) => i.againMonths >= i.blockMonths, {
      message: 'againMonths must be at least blockMonths',
      path: ['againMonths'],
    }),
  embassyDiscountPercent: percent,
  treaties: z.strictObject({
    embassy: treaty,
    nonAggression: treaty,
    defensivePact: treaty,
    customsUnion: treaty,
    alliance: treaty,
    royalMarriage: treaty,
  }),
  customsUnionBreaksBelow: wholePoints,
  royalMarriageBaseline: points,
  embargo: z.strictObject({ cost: points, below: wholePoints }),
  breaking: z.strictObject({
    partner: pointChange,
    others: pointChange,
    /** A country's own price with the partner, e.g. Mercia's -15. */
    byCountry: z.record(z.string(), z.strictObject({ partner: pointChange })).default({}),
  }),
  acceptance: z.strictObject({
    attitude: z.strictObject({ friendly: whole, neutral: whole, hostile: whole }),
    proposerEmbassy: whole,
    targetEmbassy: whole,
    federation: whole,
    empireAlliance: whole,
    perAlliance: whole,
    embargoed: whole,
  }),
})
export type DiplomacyFile = z.infer<typeof diplomacySchema>

const attitude = z.enum(['friendly', 'neutral', 'hostile'])

export const relationsSchema = z.strictObject({
  /** Faction → its countries. Every country is in exactly one. */
  factions: z.record(textId, z.array(textId)),
  /** The starting value of each attitude. */
  values: z.strictObject({ friendly: points, neutral: points, hostile: points }),
  /** Between two factions (or a faction and itself); any pair not listed is neutral. */
  attitudes: z.array(z.strictObject({ between: z.tuple([textId, textId]), attitude })),
  /** Starting values for single pairs of countries, over the attitude's value. */
  pairs: z.array(z.strictObject({ between: z.tuple([textId, textId]), value: points })),
  /** The faction that is the Northern Federation; null for none. */
  federation: textId.nullable(),
})
export type RelationsFile = z.infer<typeof relationsSchema>
