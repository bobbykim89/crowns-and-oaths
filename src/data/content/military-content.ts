import {
  fixed,
  mul,
  ONE,
  percent,
  UNIT_CLASSES,
  type Fixed,
  type MilitaryRules,
  type TerrainEffect,
  type UnitClass,
  type UnitRules,
} from '../../sim'
import { z } from '../zod'
import { textId, uniqueIds } from './schemas'

// The military in data units (gold, soldiers, percents, months) from common/units.json,
// common/rosters.json and common/military.json, turned into the rules' millionths and days.

export const MILITARY_FILES = {
  units: 'common/units.json',
  rosters: 'common/rosters.json',
  military: 'common/military.json',
  armies: 'scenarios/149/armies.json',
} as const

/** Days in a month of training or of a mercenary's contract. */
const DAYS_PER_MONTH = 30

type Report = (file: string, field: string | null, message: string) => void

const amount = z.number().min(0)
const share = z.number().min(0).max(100)
const terrainChange = z.number().min(-100).max(1000)
const months = z.number().int().min(1)

const statsSchema = z.strictObject({
  attack: amount,
  defense: amount,
  mobility: amount,
  morale: amount,
  gold: amount,
  equipment: amount,
  upkeep: amount,
  trainMonths: months,
})

export const unitsSchema = z
  .strictObject({
    classes: z.strictObject(
      Object.fromEntries(UNIT_CLASSES.map((c) => [c, statsSchema])) as Record<
        UnitClass,
        typeof statsSchema
      >,
    ),
    /** What a special unit adds to its class: attack and defense, and its gold, equipment and upkeep. */
    special: z.strictObject({ attackPercent: share, defensePercent: share, costPercent: share }),
    units: z.array(
      z.strictObject({
        id: textId,
        class: z.enum(UNIT_CLASSES),
        tags: z.array(textId),
        /** Takes the special bonus over its class stats. */
        special: z.boolean().optional(),
        /** Stats of its own, in place of its class's (after the special bonus). */
        stats: statsSchema.partial().optional(),
        /** Defaults to heavy infantry, heavy cavalry and special units. */
        elite: z.boolean().optional(),
        strongAgainst: z.array(textId).optional(),
        weakAgainst: z.array(textId).optional(),
        /** Each regiment's bonus to its army. */
        auxiliary: z
          .strictObject({
            attackPercent: share.optional(),
            mobilityPercent: share.optional(),
            foodPercent: share.optional(),
          })
          .optional(),
        /** The share of terrain penalties it takes: Hussars 0, Cataphracts 50. */
        terrainPenaltyPercent: share.optional(),
        mercenary: z.strictObject({ months, maxMonths: months }).optional(),
        needsRouteWithRoster: textId.optional(),
      }),
    ),
    /**
     * Terrain effects. For each unit and each terrain or feature, the first entry that names that place
     * and matches the unit applies.
     */
    terrain: z.array(
      z.strictObject({
        where: textId,
        who: z.union([
          z.strictObject({ unit: textId }),
          z.strictObject({ tag: textId }),
          z.strictObject({ class: z.enum(UNIT_CLASSES) }),
          z.strictObject({ all: z.literal(true) }),
        ]),
        attack: terrainChange.optional(),
        defense: terrainChange.optional(),
        mobility: terrainChange.optional(),
      }),
    ),
  })
  .superRefine((file, ctx) => {
    uniqueIds(file.units, 'units', 'unit', ctx)
    file.units.forEach((u, i) => {
      if (u.mercenary && u.mercenary.maxMonths < u.mercenary.months) {
        ctx.addIssue({
          code: 'custom',
          path: ['units', i, 'mercenary'],
          message: 'the most months must be at least one contract',
        })
      }
    })
  })
export type UnitsFile = z.infer<typeof unitsSchema>

export const rostersSchema = z
  .strictObject({ rosters: z.array(z.strictObject({ id: textId, units: z.array(textId) })) })
  .superRefine((file, ctx) => uniqueIds(file.rosters, 'rosters', 'roster', ctx))
export type RostersFile = z.infer<typeof rostersSchema>

/** The scenario's standing armies: each a country's regiments by unit, in one of its provinces. */
export const armiesSchema = z.strictObject({
  armies: z.array(
    z.strictObject({
      country: textId,
      province: textId,
      regiments: z
        .record(textId, z.number().int().min(1))
        .refine((r) => Object.keys(r).length > 0, 'needs at least one regiment'),
    }),
  ),
})
export type ArmiesFile = z.infer<typeof armiesSchema>

/** Each standing army stands in its own country's land and has only units of that country's roster. */
export function checkArmies(
  file: ArmiesFile,
  rosters: RostersFile,
  countries: readonly { id: string; roster: string }[],
  owners: Readonly<Record<string, string>>,
  report: Report,
): void {
  const rosterOf = new Map(countries.map((c) => [c.id, c.roster]))
  const units = new Map(rosters.rosters.map((r) => [r.id, r.units]))
  file.armies.forEach((army, i) => {
    const roster = rosterOf.get(army.country)
    if (roster === undefined) {
      report(MILITARY_FILES.armies, `armies.${i}.country`, `unknown country "${army.country}"`)
      return
    }
    if (!Object.hasOwn(owners, army.province) || owners[army.province] !== army.country) {
      report(
        MILITARY_FILES.armies,
        `armies.${i}.province`,
        `"${army.province}" is not land of ${army.country}`,
      )
    }
    for (const unit of Object.keys(army.regiments)) {
      if (!(units.get(roster) ?? []).includes(unit)) {
        report(
          MILITARY_FILES.armies,
          `armies.${i}.regiments.${unit}`,
          `not in ${army.country}'s roster`,
        )
      }
    }
  })
}

export const militarySchema = z.strictObject({
  regimentSize: z.number().int().min(1),
  minorRoster: textId,
  movement: z.strictObject({
    daysBase: z.number().int().min(1),
    terrainCost: z.record(textId, z.number().min(0.01)),
    infrastructurePercentPerLevel: share,
  }),
  supply: z.strictObject({
    base: z.number().int().min(0),
    perInfrastructure: z.number().int().min(0),
    ownLand: amount,
    desert: amount,
    coldWinter: amount,
    winterMonths: z.array(z.number().int().min(1)),
  }),
  attrition: z.strictObject({
    percentPerTenOver: share,
    desertPercent: share,
    percentPerTenShort: share,
  }),
  food: z.strictObject({ perSoldiers: z.number().int().min(1), perDay: amount }),
  shortage: z.strictObject({ percentPerTen: share }),
  refillPercentPerMonth: share,
  moraleRecovery: z.strictObject({ friendlyPercent: share, elsewherePercent: share }),
  moraleScale: amount,
  auxiliaryCaps: z.strictObject({
    attackPercent: share,
    mobilityPercent: share,
    foodPercent: share,
  }),
  commanders: z.strictObject({
    candidates: z.number().int().min(1),
    statChances: z.array(z.number().int().min(0)).min(1),
    ageMin: z.number().int().min(0),
    ageMax: z.number().int().min(0),
    salaryPerPoint: amount,
    death: z.strictObject({
      basePercent: share,
      fromAge: z.number().int().min(0),
      percentPerYear: share,
    }),
    retire: z.strictObject({ fromAge: z.number().int().min(0), percent: share }),
  }),
  mercenaries: z.strictObject({
    costMultiplier: amount,
    upkeepMultiplier: amount,
    noticeDays: z.number().int().min(0),
  }),
  battle: z.strictObject({
    /** The multiplier for each roll of a die, 1 to 6. */
    dice: z.array(z.number().min(0.01)).length(6),
    lossPercent: share,
    ratioLimit: z.number().min(1),
    eliteLossCutPercent: share,
    commanderPercentPerPoint: share,
    moralePenalty: amount,
    matchupPercent: z.strictObject({ strong: share, weak: share }),
    moraleDrain: amount,
    /** By unit tag: extra morale points per enemy regiment, on every day or only the first `days`. */
    moraleDamage: z.record(
      textId,
      z.strictObject({ points: amount, days: z.number().int().min(1).optional() }),
    ),
    extraDamage: z.strictObject({ elite: amount, base: amount }),
    annihilate: z.strictObject({ withinDays: z.number().int().min(0), belowPercent: share }),
    attackMoralePercent: share,
  }),
  rebels: z.strictObject({
    roster: textId,
    peoplePerRegiment: z.number().int().min(1),
    beaten: z.strictObject({ localStability: z.number(), months }),
  }),
})
export type MilitaryFile = z.infer<typeof militarySchema>

/**
 * The checks between the military files and the rest of the pack: rosters name known units, matchups name
 * tags some unit has, terrain effects name known places and units, every country has a known roster, and
 * every terrain a land province uses has a movement cost.
 */
export function checkMilitary(
  files: { units: UnitsFile; rosters: RostersFile; military: MilitaryFile },
  countries: readonly { id: string; roster: string }[],
  places: { terrains: ReadonlySet<string>; features: ReadonlySet<string> },
  landTerrains: ReadonlySet<string>,
  countriesFile: string,
  report: Report,
): void {
  const { units, rosters, military } = files
  const unitIds = new Set(units.units.map((u) => u.id))
  const tags = new Set(units.units.flatMap((u) => u.tags))
  const rosterIds = new Set(rosters.rosters.map((r) => r.id))
  units.units.forEach((u, i) => {
    for (const side of ['strongAgainst', 'weakAgainst'] as const) {
      for (const tag of u[side] ?? []) {
        if (!tags.has(tag)) {
          report(MILITARY_FILES.units, `units.${i}.${side}`, `no unit has the tag "${tag}"`)
        }
      }
    }
    if (u.needsRouteWithRoster !== undefined && !rosterIds.has(u.needsRouteWithRoster)) {
      report(
        MILITARY_FILES.units,
        `units.${i}.needsRouteWithRoster`,
        `unknown roster "${u.needsRouteWithRoster}"`,
      )
    }
  })
  units.terrain.forEach((t, i) => {
    if (!places.terrains.has(t.where) && !places.features.has(t.where)) {
      report(MILITARY_FILES.units, `terrain.${i}.where`, `unknown terrain or feature "${t.where}"`)
    }
    if ('unit' in t.who && !unitIds.has(t.who.unit)) {
      report(MILITARY_FILES.units, `terrain.${i}.who.unit`, `unknown unit "${t.who.unit}"`)
    }
    if ('tag' in t.who && !tags.has(t.who.tag)) {
      report(MILITARY_FILES.units, `terrain.${i}.who.tag`, `no unit has the tag "${t.who.tag}"`)
    }
  })
  rosters.rosters.forEach((r, i) => {
    for (const id of r.units) {
      if (!unitIds.has(id))
        report(MILITARY_FILES.rosters, `rosters.${i}.units`, `unknown unit "${id}"`)
    }
  })
  if (!rosterIds.has(military.minorRoster)) {
    report(MILITARY_FILES.military, 'minorRoster', `unknown roster "${military.minorRoster}"`)
  }
  const rebels = rosters.rosters.find((r) => r.id === military.rebels.roster)
  if (!rebels) {
    report(MILITARY_FILES.military, 'rebels.roster', `unknown roster "${military.rebels.roster}"`)
  } else {
    const unit = units.units.find((u) => u.id === rebels.units[0])
    if (rebels.units.length !== 1 || !unit || unit.mercenary) {
      report(
        MILITARY_FILES.rosters,
        rebels.id,
        'the rebels roster needs exactly one unit, not a mercenary',
      )
    }
  }
  for (const tag of Object.keys(military.battle.moraleDamage)) {
    if (!tags.has(tag)) {
      report(MILITARY_FILES.military, `battle.moraleDamage.${tag}`, `no unit has the tag "${tag}"`)
    }
  }
  countries.forEach((c, i) => {
    if (!rosterIds.has(c.roster)) {
      report(countriesFile, `countries.${i}.roster`, `unknown roster "${c.roster}"`)
    }
  })
  for (const terrain of landTerrains) {
    if (!Object.hasOwn(military.movement.terrainCost, terrain)) {
      report(MILITARY_FILES.military, 'movement.terrainCost', `no cost for terrain "${terrain}"`)
    }
  }
}

/** The English every unit and roster needs. */
export function militaryTextKeys(
  units: UnitsFile | undefined,
  rosters: RostersFile | undefined,
): string[] {
  return [
    ...(units?.units.map((u) => `unit.${u.id}.name`) ?? []),
    ...(rosters?.rosters.map((r) => `roster.${r.id}.name`) ?? []),
    ...new Set(
      units?.units.flatMap((u) =>
        [...(u.strongAgainst ?? []), ...(u.weakAgainst ?? [])].map((tag) => `unitTag.${tag}.name`),
      ) ?? [],
    ),
  ]
}

const HEAVY_CLASSES: readonly UnitClass[] = ['heavyInfantry', 'heavyCavalry']

function toUnitRules(file: UnitsFile, unit: UnitsFile['units'][number]): UnitRules {
  const base = file.classes[unit.class]
  const special = unit.special === true
  const raise = (value: number, pct: number): Fixed =>
    special ? mul(fixed(value), ONE + percent(pct)) : fixed(value)
  const own = unit.stats ?? {}
  const stat = (key: keyof typeof base, raised: (v: number) => Fixed = fixed): Fixed =>
    own[key] !== undefined ? fixed(own[key]) : raised(base[key])
  const penalty = percent(unit.terrainPenaltyPercent ?? 100)
  const softened = (pct: number | undefined): Fixed => {
    const change = percent(pct ?? 0)
    return change < 0 ? mul(change, penalty) : change
  }
  const terrain: Record<string, TerrainEffect> = {}
  for (const t of file.terrain) {
    if (Object.hasOwn(terrain, t.where)) continue
    const who = t.who
    const matches =
      'all' in who ||
      ('unit' in who && who.unit === unit.id) ||
      ('tag' in who && unit.tags.includes(who.tag)) ||
      ('class' in who && who.class === unit.class)
    if (!matches) continue
    terrain[t.where] = {
      attack: softened(t.attack),
      defense: softened(t.defense),
      mobility: softened(t.mobility),
    }
  }
  return {
    id: unit.id,
    class: unit.class,
    tags: unit.tags,
    attack: stat('attack', (v) => raise(v, file.special.attackPercent)),
    defense: stat('defense', (v) => raise(v, file.special.defensePercent)),
    mobility: stat('mobility'),
    morale: stat('morale'),
    gold: stat('gold', (v) => raise(v, file.special.costPercent)),
    equipment: stat('equipment', (v) => raise(v, file.special.costPercent)),
    upkeepPerMonth: stat('upkeep', (v) => raise(v, file.special.costPercent)),
    trainDays: (own.trainMonths ?? base.trainMonths) * DAYS_PER_MONTH,
    elite: unit.elite ?? (special || HEAVY_CLASSES.includes(unit.class)),
    strongAgainst: unit.strongAgainst ?? [],
    weakAgainst: unit.weakAgainst ?? [],
    terrain,
    auxiliary: {
      attack: percent(unit.auxiliary?.attackPercent ?? 0),
      mobility: percent(unit.auxiliary?.mobilityPercent ?? 0),
      food: percent(unit.auxiliary?.foodPercent ?? 0),
    },
    mercenary: unit.mercenary
      ? {
          days: unit.mercenary.months * DAYS_PER_MONTH,
          maxDays: unit.mercenary.maxMonths * DAYS_PER_MONTH,
        }
      : null,
    needsRouteWithRoster: unit.needsRouteWithRoster ?? null,
  }
}

export function toMilitaryRules(
  files: { units: UnitsFile; rosters: RostersFile; military: MilitaryFile },
  countries: readonly { id: string; roster: string }[],
): MilitaryRules {
  const { units, rosters, military: m } = files
  return {
    units: units.units.map((u) => toUnitRules(units, u)),
    rosters: Object.fromEntries(rosters.rosters.map((r) => [r.id, r.units])),
    countryRoster: Object.fromEntries(countries.map((c) => [c.id, c.roster])),
    regimentSize: fixed(m.regimentSize),
    movement: {
      daysBase: m.movement.daysBase,
      terrainCost: Object.fromEntries(
        Object.entries(m.movement.terrainCost).map(([t, cost]) => [t, fixed(cost)]),
      ),
      infrastructurePerLevel: percent(m.movement.infrastructurePercentPerLevel),
    },
    supply: {
      base: m.supply.base,
      perInfrastructure: m.supply.perInfrastructure,
      ownLand: fixed(m.supply.ownLand),
      desert: fixed(m.supply.desert),
      coldWinter: fixed(m.supply.coldWinter),
      winterMonths: m.supply.winterMonths,
    },
    attrition: {
      perTenPercentOver: percent(m.attrition.percentPerTenOver),
      desert: percent(m.attrition.desertPercent),
      perTenPercentShort: percent(m.attrition.percentPerTenShort),
    },
    food: { perSoldiers: m.food.perSoldiers, perDay: fixed(m.food.perDay) },
    shortage: { perTenPercent: percent(m.shortage.percentPerTen) },
    refillPerMonth: percent(m.refillPercentPerMonth),
    moraleRecovery: {
      friendly: percent(m.moraleRecovery.friendlyPercent),
      elsewhere: percent(m.moraleRecovery.elsewherePercent),
    },
    moraleScale: fixed(m.moraleScale),
    auxiliaryCaps: {
      attack: percent(m.auxiliaryCaps.attackPercent),
      mobility: percent(m.auxiliaryCaps.mobilityPercent),
      food: percent(m.auxiliaryCaps.foodPercent),
    },
    commanders: {
      candidates: m.commanders.candidates,
      statChances: m.commanders.statChances,
      ageMin: m.commanders.ageMin,
      ageMax: m.commanders.ageMax,
      salaryPerPoint: fixed(m.commanders.salaryPerPoint),
      death: {
        base: percent(m.commanders.death.basePercent),
        fromAge: m.commanders.death.fromAge,
        perYear: percent(m.commanders.death.percentPerYear),
      },
      retire: {
        fromAge: m.commanders.retire.fromAge,
        chance: percent(m.commanders.retire.percent),
      },
    },
    mercenaries: {
      costMultiplier: fixed(m.mercenaries.costMultiplier),
      upkeepMultiplier: fixed(m.mercenaries.upkeepMultiplier),
      noticeDays: m.mercenaries.noticeDays,
    },
    minorRoster: m.minorRoster,
    battle: {
      dice: m.battle.dice.map(fixed),
      loss: percent(m.battle.lossPercent),
      ratioLimit: fixed(m.battle.ratioLimit),
      eliteLossCut: percent(m.battle.eliteLossCutPercent),
      commanderPerPoint: percent(m.battle.commanderPercentPerPoint),
      moralePenalty: fixed(m.battle.moralePenalty),
      matchup: {
        strong: percent(m.battle.matchupPercent.strong),
        weak: percent(m.battle.matchupPercent.weak),
      },
      moraleDrain: fixed(m.battle.moraleDrain),
      moraleDamage: Object.fromEntries(
        Object.entries(m.battle.moraleDamage).map(([tag, d]) => [
          tag,
          { points: fixed(d.points), days: d.days ?? null },
        ]),
      ),
      extraDamage: {
        elite: fixed(m.battle.extraDamage.elite),
        base: fixed(m.battle.extraDamage.base),
      },
      annihilate: {
        withinDays: m.battle.annihilate.withinDays,
        below: percent(m.battle.annihilate.belowPercent),
      },
      attackMorale: percent(m.battle.attackMoralePercent),
    },
    rebels: {
      roster: m.rebels.roster,
      peoplePerRegiment: m.rebels.peoplePerRegiment,
      beaten: {
        localStability: fixed(m.rebels.beaten.localStability),
        months: m.rebels.beaten.months,
      },
    },
  }
}
