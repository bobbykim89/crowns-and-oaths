import {
  fixed,
  mul,
  ONE,
  percent,
  UNIT_CLASSES,
  UNIT_SHAPES,
  type Fixed,
  type MilitaryRules,
  type TerrainEffect,
  type UnitClass,
  type UnitRules,
} from '../../sim'
import { z } from '../zod'
import { meterId, textId, uniqueIds } from './schemas'

// The military in data units (gold, soldiers, percents, months) from common/units.json,
// common/rosters.json and common/military.json, turned into the rules' millionths and days.

export const MILITARY_FILES = {
  units: 'common/units.json',
  rosters: 'common/rosters.json',
  military: 'common/military.json',
  armies: 'scenarios/149/armies.json',
  claims: 'scenarios/149/claims.json',
} as const

/** Days in a month of training or of a mercenary's contract. */
const DAYS_PER_MONTH = 30

type Report = (file: string, field: string | null, message: string) => void

const amount = z.number().min(0)
const share = z.number().min(0).max(100)
const terrainChange = z.number().min(-100).max(1000)
const months = z.number().int().min(1)
const count = z.number().int().min(0)
const change = z.number().min(-100).max(100)
const relationship = z.number().int().min(-100).max(100)

const statsSchema = z.strictObject({
  attack: amount,
  defense: amount,
  mobility: amount,
  morale: amount,
  gold: amount,
  equipment: amount,
  /** Equipment a regiment uses a month. */
  equipmentUpkeep: amount,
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
        /** What its stats lean toward, for its tooltip and the wiki: a label only. */
        shape: z.enum(UNIT_SHAPES).optional(),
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
        /** Takes no landing penalty. */
        landsFreely: z.boolean().optional(),
        /** Recruited from the province's slaves instead of the manpower pool (Slave Infantry). */
        fromSlaves: z.boolean().optional(),
        /** Countries it is ordinary for: recruited there with no mercenary contract and no gate. */
        home: z.array(textId).optional(),
        /** Taken only while the country's meter (a regional one's in `region`) is at least `atLeast`. */
        gate: z
          .strictObject({ meter: meterId, region: textId.optional(), atLeast: z.number() })
          .optional(),
        /** The country's meter moves by `amount` points at the order, in the province's region. */
        onRecruit: z.strictObject({ meter: textId, amount: z.number() }).optional(),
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
  .strictObject({
    rosters: z.array(
      z.strictObject({
        id: textId,
        /** Another roster whose units come first (a minor's own units on top of the minor roster). */
        extends: textId.optional(),
        units: z.array(textId),
      }),
    ),
  })
  .superRefine((file, ctx) => uniqueIds(file.rosters, 'rosters', 'roster', ctx))
export type RostersFile = z.infer<typeof rostersSchema>

/** Each roster's units: those of the roster it extends, then its own. */
export function rosterUnits(file: RostersFile): Map<string, string[]> {
  const own = new Map(file.rosters.map((r) => [r.id, r.units]))
  return new Map(
    file.rosters.map((r) => [
      r.id,
      [...(r.extends === undefined ? [] : (own.get(r.extends) ?? [])), ...r.units],
    ]),
  )
}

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
  const units = rosterUnits(rosters)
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
  /** Equipped regiments' strength lost with none of their equipment upkeep met. */
  equipmentShortage: z.strictObject({ strengthAtNonePercent: share }),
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
  war: z.strictObject({
    claims: z.strictObject({
      below: relationship,
      gold: amount,
      goldPerPoint: amount,
      powerPerDay: amount,
      months,
      pointsPerMonth: count,
      years: months,
    }),
    declare: z.strictObject({ below: relationship, power: amount, noClaimStability: change }),
    joining: z.strictObject({
      relationshipOffset: relationship,
      defensivePact: relationship,
      otherSide: relationship,
      refusedRelationship: change,
    }),
    siege: z.strictObject({
      occupyDays: months,
      fortressDays: months,
      minDays: months,
      cutPercent: z.record(textId, share),
    }),
    weights: z.strictObject({
      perPeople: z.number().int().min(1),
      infrastructurePercent: amount,
      perBuilding: amount,
      capitalTimes: z.number().int().min(1),
      min: z.number().gt(0),
    }),
    support: z.strictObject({
      start: share,
      fatigue: z.strictObject({
        stabilityPerPoint: amount,
        taxPercentPerPoint: amount,
        fadePerMonth: z.number().gt(0).max(100),
      }),
      timeLoss: share,
      casualtyLossPerPercent: amount,
      occupationLossPerPercent: amount,
      occupationDoubleAbove: share,
      winningAt: share,
      winningLossPercent: share,
      battle: share,
      termsAt: share,
    }),
    battlePoints: z.strictObject({ won: amount, annihilated: amount }),
    peace: z.strictObject({
      opensAt: share,
      stalemateYears: months,
      stalemateBand: share,
      capitulateAt: share,
      termYears: months,
      askAgainMonths: months,
      provinceCostTimes: z.number().int().min(1),
    }),
    terms: z.strictObject({
      reparations: z.strictObject({ cost: share, taxPercent: share }),
      guaranteedTrade: z.strictObject({ cost: share }),
      humiliation: z.strictObject({ cost: share, stability: change }),
      ransomPerPoint: amount,
    }),
    acceptance: z.strictObject({
      armiesStand: change,
      armiesStandPercent: share,
      capitalHeld: change,
    }),
    capturePercent: share,
    cores: z.strictObject({
      integration: z.strictObject({
        afterYears: z.number().int().min(0),
        peoplePerGold: z.number().int().min(1),
        minGold: z.number().int().min(0),
        baseMonths: months,
        peoplePerMonth: z.number().int().min(1),
      }),
      taxPercent: change,
      manpowerPercent: change,
      localStability: change,
      wholeRegions: z.array(textId),
    }),
    breakawayMonths: months,
    truceYears: months,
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
  regions: ReadonlySet<string>,
  countriesFile: string,
  report: Report,
): void {
  const { units, rosters, military } = files
  const unitIds = new Set(units.units.map((u) => u.id))
  const tags = new Set(units.units.flatMap((u) => u.tags))
  const rosterIds = new Set(rosters.rosters.map((r) => r.id))
  const rosterOf = new Map(countries.map((c) => [c.id, c.roster]))
  const resolved = rosterUnits(rosters)
  units.units.forEach((u, i) => {
    for (const country of u.home ?? []) {
      const roster = rosterOf.get(country)
      if (roster === undefined) {
        report(MILITARY_FILES.units, `units.${i}.home`, `unknown country "${country}"`)
      } else if (!(resolved.get(roster) ?? []).includes(u.id)) {
        report(
          MILITARY_FILES.units,
          `units.${i}.home`,
          `not in the roster of its home "${country}"`,
        )
      }
    }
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
  const extendsOf = new Map(rosters.rosters.map((r) => [r.id, r.extends]))
  rosters.rosters.forEach((r, i) => {
    if (r.extends !== undefined) {
      if (!rosterIds.has(r.extends)) {
        report(MILITARY_FILES.rosters, `rosters.${i}.extends`, `unknown roster "${r.extends}"`)
      } else if (extendsOf.get(r.extends) !== undefined) {
        report(
          MILITARY_FILES.rosters,
          `rosters.${i}.extends`,
          `"${r.extends}" extends another roster`,
        )
      }
    }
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
  for (const unit of Object.keys(military.war.siege.cutPercent)) {
    if (!unitIds.has(unit)) {
      report(MILITARY_FILES.military, `war.siege.cutPercent.${unit}`, `unknown unit "${unit}"`)
    }
  }
  for (const region of military.war.cores.wholeRegions) {
    if (!regions.has(region)) {
      report(
        MILITARY_FILES.military,
        'war.cores.wholeRegions',
        `no province is in region "${region}"`,
      )
    }
  }
}

/** The scenario's historical claims: a country's claim on another's land in a region. */
export const claimsSchema = z.strictObject({
  historical: z.array(z.strictObject({ country: textId, on: textId, region: textId })),
})
export type ClaimsFile = z.infer<typeof claimsSchema>

/** Each historical claim names known countries and a region some province is in. */
export function checkClaims(
  file: ClaimsFile,
  countries: ReadonlySet<string>,
  regions: ReadonlySet<string>,
  report: Report,
): void {
  file.historical.forEach((claim, i) => {
    for (const side of ['country', 'on'] as const) {
      if (!countries.has(claim[side])) {
        report(MILITARY_FILES.claims, `historical.${i}.${side}`, `unknown country "${claim[side]}"`)
      }
    }
    if (!regions.has(claim.region)) {
      report(
        MILITARY_FILES.claims,
        `historical.${i}.region`,
        `no province is in region "${claim.region}"`,
      )
    }
  })
}

/** The English every unit and roster needs. */
export function militaryTextKeys(
  units: UnitsFile | undefined,
  rosters: RostersFile | undefined,
): string[] {
  return [
    ...(units?.units.map((u) => `unit.${u.id}.name`) ?? []),
    // A gated unit's refusal: "Eccitia's loyalty is too low".
    ...(units?.units.filter((u) => u.gate).map((u) => `unit.${u.id}.gated`) ?? []),
    ...(rosters?.rosters.map((r) => `roster.${r.id}.name`) ?? []),
    ...new Set(units?.units.flatMap((u) => (u.shape ? [`unitShape.${u.shape}.name`] : [])) ?? []),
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
    equipmentUpkeepPerMonth: stat('equipmentUpkeep', (v) => raise(v, file.special.costPercent)),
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
    landsFreely: unit.landsFreely ?? false,
    fromSlaves: unit.fromSlaves ?? false,
    gate: unit.gate
      ? {
          meter: unit.gate.meter,
          region: unit.gate.region ?? null,
          atLeast: fixed(unit.gate.atLeast),
        }
      : null,
    onRecruit: unit.onRecruit
      ? { meter: unit.onRecruit.meter, amount: fixed(unit.onRecruit.amount) }
      : null,
    shape: unit.shape ?? null,
    home: unit.home ?? [],
  }
}

export function toMilitaryRules(
  files: { units: UnitsFile; rosters: RostersFile; military: MilitaryFile },
  countries: readonly { id: string; roster: string }[],
): MilitaryRules {
  const { units, rosters, military: m } = files
  return {
    units: units.units.map((u) => toUnitRules(units, u)),
    rosters: Object.fromEntries(rosterUnits(rosters)),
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
    equipmentShortage: { strengthAtNone: percent(m.equipmentShortage.strengthAtNonePercent) },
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
    war: toWarRules(m.war),
  }
}

function toWarRules(w: MilitaryFile['war']): MilitaryRules['war'] {
  return {
    claims: {
      below: w.claims.below,
      gold: fixed(w.claims.gold),
      goldPerPoint: fixed(w.claims.goldPerPoint),
      powerPerDay: fixed(w.claims.powerPerDay),
      months: w.claims.months,
      pointsPerMonth: w.claims.pointsPerMonth,
      years: w.claims.years,
    },
    declare: {
      below: w.declare.below,
      power: fixed(w.declare.power),
      noClaimStability: fixed(w.declare.noClaimStability),
    },
    joining: {
      relationshipOffset: w.joining.relationshipOffset,
      defensivePact: w.joining.defensivePact,
      otherSide: w.joining.otherSide,
      refusedRelationship: fixed(w.joining.refusedRelationship),
    },
    siege: {
      occupyDays: w.siege.occupyDays,
      fortressDays: w.siege.fortressDays,
      minDays: w.siege.minDays,
      cut: Object.fromEntries(
        Object.entries(w.siege.cutPercent).map(([unit, pct]) => [unit, percent(pct)]),
      ),
    },
    weights: {
      perPeople: w.weights.perPeople,
      infrastructure: percent(w.weights.infrastructurePercent),
      perBuilding: fixed(w.weights.perBuilding),
      capitalTimes: w.weights.capitalTimes,
      min: fixed(w.weights.min),
    },
    support: {
      start: fixed(w.support.start),
      fatigue: {
        stability: fixed(w.support.fatigue.stabilityPerPoint),
        tax: percent(w.support.fatigue.taxPercentPerPoint),
        fade: fixed(w.support.fatigue.fadePerMonth),
      },
      timeLoss: fixed(w.support.timeLoss),
      casualtyLossPerPercent: fixed(w.support.casualtyLossPerPercent),
      occupationLossPerPercent: fixed(w.support.occupationLossPerPercent),
      occupationDoubleAbove: fixed(w.support.occupationDoubleAbove),
      winningAt: fixed(w.support.winningAt),
      winningLoss: percent(w.support.winningLossPercent),
      battle: fixed(w.support.battle),
      termsAt: fixed(w.support.termsAt),
    },
    battlePoints: {
      won: fixed(w.battlePoints.won),
      annihilated: fixed(w.battlePoints.annihilated),
    },
    peace: {
      opensAt: fixed(w.peace.opensAt),
      stalemateYears: w.peace.stalemateYears,
      stalemateBand: fixed(w.peace.stalemateBand),
      capitulateAt: fixed(w.peace.capitulateAt),
      termYears: w.peace.termYears,
      askAgainMonths: w.peace.askAgainMonths,
      provinceCostTimes: w.peace.provinceCostTimes,
    },
    terms: {
      reparations: {
        cost: fixed(w.terms.reparations.cost),
        tax: percent(w.terms.reparations.taxPercent),
      },
      guaranteedTrade: { cost: fixed(w.terms.guaranteedTrade.cost) },
      humiliation: {
        cost: fixed(w.terms.humiliation.cost),
        stability: fixed(w.terms.humiliation.stability),
      },
      ransomPerPoint: fixed(w.terms.ransomPerPoint),
    },
    acceptance: {
      armiesStand: fixed(w.acceptance.armiesStand),
      armiesStandShare: percent(w.acceptance.armiesStandPercent),
      capitalHeld: fixed(w.acceptance.capitalHeld),
    },
    capture: percent(w.capturePercent),
    cores: {
      integration: w.cores.integration,
      tax: percent(w.cores.taxPercent),
      manpower: percent(w.cores.manpowerPercent),
      localStability: fixed(w.cores.localStability),
      wholeRegions: w.cores.wholeRegions,
    },
    breakawayMonths: w.breakawayMonths,
    truceYears: w.truceYears,
  }
}
