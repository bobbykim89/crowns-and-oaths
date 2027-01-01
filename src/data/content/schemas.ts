import { z } from '../zod'

// One schema per pack file. Each checks a file on its own; load-content.ts checks the rules that span files.

/** The text IDs files use for countries, provinces, months and topics. */
export const textId = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, 'must be lower-case letters, digits and _, starting with a letter')

/** A meter's ID, as factions.json names it: camelCase, like `balanceOfPower`. */
export const meterId = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9_]*$/, 'must be letters, digits and _, starting with a lower-case letter')

const whole = z.number().int()
const positiveWhole = whole.min(1)
/** A non-negative amount; decimals are fine, the loader turns them into millionths. */
const amount = z.number().min(0)
const percent = z.number().min(-100).max(1000)
/** A farming modifier: -100% to +100%. */
const farming = z.number().min(-100).max(100)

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

/** The difficulty levels, easiest first: each changes the player's production by a percent. */
export const difficultySchema = z
  .strictObject({
    levels: z.array(z.strictObject({ id: textId, productionPercent: z.number().min(-100) })).min(1),
    default: textId,
    /** When a country's start counts as hard or easy, for the reasons faction select lists. */
    start: z.strictObject({
      smallProvinces: whole.min(0),
      unfriendlyBelow: whole.min(0).max(100),
      strongerTimes: z.number().min(1),
      foodSurplusPercent: z.number().min(100),
      names: whole.min(1),
    }),
  })
  .superRefine((d, ctx) => {
    const ids = d.levels.map((l) => l.id)
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) {
        ctx.addIssue({
          code: 'custom',
          path: ['levels', i, 'id'],
          message: `duplicate level "${id}"`,
        })
      }
    })
    if (!ids.includes(d.default)) {
      ctx.addIssue({ code: 'custom', path: ['default'], message: `unknown level "${d.default}"` })
    }
  })

export const countriesSchema = z.strictObject({
  countries: z.array(
    z.strictObject({
      id: textId,
      color: z.string().regex(/^#[0-9a-f]{6}$/i, 'must be a color like #c0504d'),
      playable: z.boolean(),
      government: z.enum(['kingdom', 'empire', 'duchy', 'chiefdom', 'order', 'none']),
      /** The culture its names come from; a country with no ruler has none. */
      culture: textId.optional(),
      /** The roster of units it recruits. */
      roster: textId,
      /** Its faction in common/factions.json; a country with none has no meters. */
      faction: textId.optional(),
      /** Starts with no provinces, to wake in a great revolt. */
      dormant: z.boolean().optional(),
    }),
  ),
})

export const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'must be a color like #c0504d')

/** Adds a "duplicate" issue for every entry whose id was already used. */
export function uniqueIds(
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
      /** The luxury a land province has of its own: a kind from common/luxuries.json. */
      luxury: textId.optional(),
    }),
  ),
})

export const terrainSchema = z
  .strictObject({
    terrains: z.array(z.strictObject({ id: textId, color, farming })),
    features: z.array(z.strictObject({ id: textId, farming })),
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
  /** Country ID → how hard its start is, 1-3: every playable country's, and no other's. */
  stars: z.record(textId, z.union([z.literal(1), z.literal(2), z.literal(3)])).default({}),
  /** Country ID → province ID. */
  capitals: z.record(textId, textId),
  /** Land province ID → its starting population. Every land province needs one. */
  population: z.record(textId, positiveWhole),
  /** Province ID → starting infrastructure level. Provinces not listed start at 1. */
  infrastructure: z.record(textId, whole).default({}),
  /** Province ID → the buildings it starts with. */
  buildings: z.record(textId, z.array(textId)).default({}),
  /** Country ID → its meter starts where they differ from common/factions.json's. */
  meters: z.record(textId, z.record(z.string(), z.number())).default({}),
  /** Region ID → the percent of its people who start as slaves, where the owner keeps slaves. */
  slaves: z.record(textId, z.number().min(0).max(100)).default({}),
  /** The sea zones linking Leon to its colonies (the bond's colonial link). */
  colonialLanes: z.array(textId).default([]),
})

const classTax = z.strictObject({
  slaves: amount,
  serfs: amount,
  lowWage: amount,
  middle: amount,
  elites: amount,
  nobles: amount,
})

const classNeeds = z.strictObject({
  slaves: amount.optional(),
  serfs: amount.optional(),
  lowWage: amount.optional(),
  middle: amount.optional(),
  elites: amount.optional(),
  nobles: amount.optional(),
})

export const economySchema = z.strictObject({
  classes: z.strictObject({
    noblesPercent: z.number().min(0).max(100),
    perPopulation: positiveWhole,
    taxPerMonth: classTax,
    hiringPercent: z.strictObject({
      lowWage: z.number().min(0).max(100),
      middle: z.number().min(0).max(100),
      elites: z.number().min(0).max(100),
    }),
    /** What each class wants a day per `perPopulation` people; a class left out wants none. */
    needsPerDay: z.strictObject({ goods: classNeeds, luxuries: classNeeds }),
  }),
  /** A market's gold: its share of the value of what its province consumed, at these values a unit. */
  market: z.strictObject({ goldPercent: percent, goodsValue: amount, luxuriesValue: amount }),
  corruption: z.strictObject({
    basePercent: z.number().min(0).max(100),
    cutPercentPerInfrastructure: z.number().min(0).max(100),
    maxPercent: z.number().min(0).max(100),
  }),
  food: z.strictObject({
    base: amount,
    perInfrastructure: amount,
    eatenPerPopulation: positiveWhole,
    storeDays: positiveWhole,
  }),
  harvests: z
    .array(
      z.strictObject({
        id: textId,
        percent: z.number().min(-100).max(100),
        chance: whole.min(0).max(100),
      }),
    )
    .min(1)
    .superRefine((list, ctx) => {
      const seen = new Set<string>()
      list.forEach((h, i) => {
        if (seen.has(h.id)) {
          ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `duplicate harvest "${h.id}"` })
        }
        seen.add(h.id)
      })
      const total = list.reduce((sum, h) => sum + h.chance, 0)
      if (total !== 100) {
        ctx.addIssue({ code: 'custom', message: `chances add up to ${total}, not 100` })
      }
    }),
  minerals: z.strictObject({ perInfrastructure: amount }),
  goods: z.strictObject({ perInfrastructure: amount }),
  population: z.strictObject({
    growthPercent: amount,
    surplusBonusPercent: amount,
    moveAwayPercent: amount,
    deathsPercent: amount,
  }),
  start: z.strictObject({
    gold: amount,
    goods: amount,
    minerals: amount,
    equipment: amount,
    /** Months of its armies' equipment upkeep a country starts, or wakes, with, beside `equipment`. */
    equipmentUpkeepMonths: whole.min(0),
    foodDays: whole.min(0),
  }),
})

const effectsSchema = z.strictObject({
  taxPercent: percent.optional(),
  corruptionCutPercent: z.number().min(0).max(100).optional(),
  foodPercent: percent.optional(),
  foodPerDay: amount.optional(),
  mineralsPercent: percent.optional(),
  mineralsPerDay: amount.optional(),
  coalPerDay: amount.optional(),
  luxuriesPerDay: amount.optional(),
  localStability: z.number().min(-100).max(100).optional(),
  /** Research points a day. */
  researchPerDay: amount.optional(),
  workshop: z
    .strictObject({ mineralsPerDay: amount, goodsPerDay: amount, equipmentPerDay: amount })
    .optional(),
  /** An artisan guild's minerals: with them, it makes these luxuries on top of its own. */
  guild: z.strictObject({ mineralsPerDay: amount, luxuriesPerDay: amount }).optional(),
  /** Merchants it gives its country. */
  merchants: z.number().int().min(0).optional(),
  tariffPercent: percent.optional(),
  tradeGrowthPercent: percent.optional(),
  /** A trading port: sea routes may start here. */
  port: z.boolean().optional(),
  shipyard: z.boolean().optional(),
  militaryPort: z.boolean().optional(),
  /** Days cut from training infantry or cavalry beside it. */
  trainingCutPercent: z
    .strictObject({
      infantry: z.number().min(0).max(100).optional(),
      cavalry: z.number().min(0).max(100).optional(),
    })
    .optional(),
  /** A fortress: its defense in battle for the province's controller. */
  fortress: z.strictObject({ defensePercent: z.number().min(0).max(100) }).optional(),
  /** Its province's buildings hire this many percent faster: a school's is 100. */
  hiringPercent: amount.optional(),
  /** The percent of its province's needs served first from the national stocks: a market's is 100. */
  marketSharePercent: z.number().min(0).max(100).optional(),
  /** The percent of plague deaths it spares in its province. */
  plagueCutPercent: z.number().min(0).max(100).optional(),
  /** Percent a year added to its province's population growth. */
  growthPercentPerYear: amount.optional(),
})
export type EffectsFile = z.infer<typeof effectsSchema>

export const buildingsSchema = z
  .strictObject({
    infrastructure: z.strictObject({
      baseSlots: positiveWhole,
      maxLevel: positiveWhole,
      goldPerLevel: amount,
      goodsPerLevel: amount,
      days: positiveWhole,
    }),
    /** Every this many goods a day a province makes adds its base building speed once more. */
    // At least one millionth: anything smaller would load as 0 and divide by zero.
    construction: z.strictObject({ goodsPerSpeed: z.number().min(0.000001) }),
    buildings: z.array(
      z.strictObject({
        id: textId,
        where: z
          .strictObject({
            capital: z.boolean().optional(),
            features: z.array(textId).optional(),
            anyFeatures: z.array(textId).optional(),
            notTerrains: z.array(textId).optional(),
            notFeatures: z.array(textId).optional(),
          })
          .optional(),
        stackable: z.boolean().optional(),
        /** The people it hires for each kind of job; a building listing none needs no staff. */
        jobs: z
          .strictObject({
            lowWage: whole.min(0).optional(),
            middle: whole.min(0).optional(),
            elites: whole.min(0).optional(),
          })
          .optional(),
        effects: effectsSchema,
        /** Terrain ID → effects that replace the base ones there. */
        inTerrain: z.record(textId, effectsSchema).optional(),
        cost: z.strictObject({ gold: amount, goods: amount, days: positiveWhole }),
        upkeepGoldPerMonth: amount.optional(),
      }),
    ),
  })
  .superRefine((file, ctx) => uniqueIds(file.buildings, 'buildings', 'building', ctx))

/** Points of stability, which run 0-100. */
const points = z.number().min(0).max(100)
const pointChange = z.number().min(-100).max(100)

export const governmentSchema = z
  .strictObject({
    /** Lowest to highest. */
    taxLevels: z
      .array(z.strictObject({ id: textId, taxPercent: percent, stability: pointChange }))
      .min(1),
    startTaxLevel: textId,
    stability: z.strictObject({
      base: points,
      movePerMonth: amount,
      negativeTreasury: pointChange,
      /** Harvest ID → points on 1 January. */
      harvests: z.record(textId, pointChange),
      effectPercentPerPoint: amount,
    }),
    localStability: z.strictObject({ foodShortfall: pointChange }),
    revolt: z.strictObject({ threshold: points, riskPercentPerPoint: amount }),
    /** Happy and unhappy people's stability at all of them, and a happy class's extra tax. */
    contentment: z.strictObject({
      happy: pointChange,
      unhappy: pointChange,
      happyTaxPercent: percent,
    }),
    manpower: z.strictObject({
      basePercent: z.number().min(0).max(100),
      percentPerPoint: amount,
      minPercent: z.number().min(0).max(100),
      maxPercent: z.number().min(0).max(100),
      /** Months an empty manpower pool takes to fill. */
      refillMonths: z.number().int().min(1),
    }),
  })
  .superRefine((file, ctx) => {
    uniqueIds(file.taxLevels, 'taxLevels', 'tax level', ctx)
    const { basePercent, minPercent, maxPercent } = file.manpower
    if (basePercent < minPercent || basePercent > maxPercent) {
      ctx.addIssue({
        code: 'custom',
        path: ['manpower'],
        message: 'the base must lie between the lowest and highest share',
      })
    }
    const start = file.taxLevels.find((l) => l.id === file.startTaxLevel)
    if (!start) {
      ctx.addIssue({
        code: 'custom',
        path: ['startTaxLevel'],
        message: `unknown tax level "${file.startTaxLevel}"`,
      })
    } else if (start.taxPercent !== 0 || start.stability !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['startTaxLevel'],
        message: `"${start.id}" must change neither tax nor stability`,
      })
    }
  })

export const advisorsSchema = z
  .strictObject({
    /** Each post; a per-stat effect left out is 0. */
    types: z
      .array(
        z.strictObject({
          id: textId,
          stabilityPerStat: pointChange.optional(),
          taxPercentPerStat: percent.optional(),
          corruptionCutPercentPerStat: z.number().min(0).max(100).optional(),
          powerPercentPerStat: percent.optional(),
          tradePercentPerStat: percent.optional(),
        }),
      )
      .min(1),
    candidatesPerType: positiveWhole,
    /** The chance of stat 1, 2, … in percent. */
    statChances: z.array(whole.min(0).max(100)).min(1),
    salaryPerStat: amount,
    names: z.strictObject({
      given: z.array(textId).min(1),
      family: z.array(textId).min(1),
    }),
  })
  .superRefine((file, ctx) => {
    uniqueIds(file.types, 'types', 'advisor type', ctx)
    const total = file.statChances.reduce((sum, c) => sum + c, 0)
    if (total !== 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['statChances'],
        message: `chances add up to ${total}, not 100`,
      })
    }
    for (const list of ['given', 'family'] as const) {
      const seen = new Set<string>()
      file.names[list].forEach((id, i) => {
        if (seen.has(id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['names', list, i],
            message: `duplicate name "${id}"`,
          })
        }
        seen.add(id)
      })
    }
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
