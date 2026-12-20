import {
  fixed,
  percent,
  CARGO_SHIP_TYPES,
  RESEARCH_UNLOCKS,
  SHIP_TYPES,
  type NavyRules,
  type ResearchUnlock,
  type ShipRules,
  type ShipTerrain,
  type ShipType,
} from '../../sim'
import { z } from '../zod'

// The navy in data units (gold, soldiers, percents) from common/ships.json and common/navy.json, turned into
// the rules' millionths.

export const NAVY_FILES = {
  ships: 'common/ships.json',
  navy: 'common/navy.json',
  fleets: 'scenarios/149/fleets.json',
} as const

type Report = (file: string, field: string | null, message: string) => void

const amount = z.number().min(0)
const share = z.number().min(0).max(100)
const days = z.number().int().min(1)
const count = z.number().int().min(0)
const terrainSchema = z.strictObject({
  attackPercent: share.optional(),
  defensePercent: share.optional(),
})

const shipSchema = z.strictObject({
  attack: amount,
  defense: amount,
  hull: z.number().positive(),
  speed: z.number().int().min(1),
  morale: amount,
  cost: z.strictObject({ gold: amount, goods: amount, days }),
  crew: amount,
  equipment: amount,
  upkeep: z.strictObject({ gold: amount, food: amount }),
  /** Gold a month as a cargo ship; absent for one that is never cargo. */
  cargoUpkeep: amount.optional(),
  cargo: count,
  terrain: z
    .strictObject({ coastal: terrainSchema.optional(), deep: terrainSchema.optional() })
    .optional(),
  /** False: it can't enter deep zones. */
  deepWater: z.boolean(),
  /** Added to its attack in battle, beside research (the Galleon's gunpowder). */
  attackPercent: z.number().min(0).optional(),
  /** The research unlock it needs to be built. */
  unlock: z.string().optional(),
})

export const shipsSchema = z.strictObject({
  ships: z.strictObject(
    Object.fromEntries(SHIP_TYPES.map((t) => [t, shipSchema])) as Record<
      ShipType,
      typeof shipSchema
    >,
  ),
  carrackRule: z.strictObject({ extraDamagePercent: share }),
})
export type ShipsFile = z.infer<typeof shipsSchema>

export const navySchema = z.strictObject({
  movement: z.number().int().min(1),
  range: z.strictObject({ days, penaltyPercent: share }),
  repair: z.strictObject({ perMonthPercent: share }),
  moraleRecovery: z.strictObject({ portPercent: share, seaPercent: share }),
  refitDays: days,
  cargoPerGold: z.number().positive(),
  startingCargo: z.strictObject({ caravel: count, carrack: count }),
  portCapacity: z.number().int().min(1),
  admirals: z.strictObject({
    candidates: count,
    ageMin: z.number().int().min(16),
    ageMax: z.number().int().min(16),
    salaryPerPoint: amount,
    bonusPerPointPercent: share,
  }),
  operations: z.strictObject({ patrolStayDays: days, raidPercent: share }),
  pirates: z.strictObject({
    spawnBelowDominance: share,
    spawnPercent: share,
    zonesPerFleet: z.number().int().min(1),
    sizes: z.array(z.number().int().min(1)).length(6),
    ships: z.strictObject({ coastal: z.enum(SHIP_TYPES), deep: z.enum(SHIP_TYPES) }),
    morale: amount,
    months: z.number().int().min(1),
    sinkEveryDays: days,
    shipsPerSinking: z.number().int().min(1),
  }),
  landings: z.strictObject({
    soldiersPerCargo: z.number().int().min(1),
    daysPerZone: days,
    sinkPerShip: z.number().int().min(0),
    penaltyPercent: share,
    supportedPenaltyPercent: share,
    supportDominance: share,
  }),
  dominance: z.strictObject({
    gainPoints: share,
    lossPoints: share,
    hostileLossPoints: share,
  }),
  battle: z.strictObject({
    damagePercent: share,
    sunkWithinDays: count,
    sunkBelowPercent: share,
    moraleDrain: amount,
    admiralCapturedPercent: share,
  }),
})
export type NavyFile = z.infer<typeof navySchema>

const toTerrain = (t: z.infer<typeof terrainSchema> | undefined): ShipTerrain => ({
  attack: percent(t?.attackPercent ?? 0),
  defense: percent(t?.defensePercent ?? 0),
})

export function toNavyRules(files: { ships: ShipsFile; navy: NavyFile }): NavyRules {
  const { ships: s, navy: n } = files
  const ships = SHIP_TYPES.map((id): ShipRules => {
    const f = s.ships[id]
    return {
      id,
      attack: fixed(f.attack),
      defense: fixed(f.defense),
      hull: fixed(f.hull),
      speed: f.speed,
      morale: fixed(f.morale),
      cost: { gold: fixed(f.cost.gold), goods: fixed(f.cost.goods), days: f.cost.days },
      crew: fixed(f.crew),
      equipment: fixed(f.equipment),
      upkeep: { gold: fixed(f.upkeep.gold), food: fixed(f.upkeep.food) },
      cargoUpkeep: f.cargoUpkeep === undefined ? null : fixed(f.cargoUpkeep),
      cargo: f.cargo,
      terrain: { coastal: toTerrain(f.terrain?.coastal), deep: toTerrain(f.terrain?.deep) },
      deepWater: f.deepWater,
      attackBonus: percent(f.attackPercent ?? 0),
      unlock: (f.unlock as ResearchUnlock | undefined) ?? null,
    }
  })
  return {
    ships,
    carrackRule: { extraDamage: percent(s.carrackRule.extraDamagePercent) },
    movement: n.movement,
    range: { days: n.range.days, penalty: percent(n.range.penaltyPercent) },
    repair: { perMonth: percent(n.repair.perMonthPercent) },
    moraleRecovery: {
      port: percent(n.moraleRecovery.portPercent),
      sea: percent(n.moraleRecovery.seaPercent),
    },
    refitDays: n.refitDays,
    cargoPerGold: fixed(n.cargoPerGold),
    startingCargo: { ...n.startingCargo },
    portCapacity: n.portCapacity,
    admirals: {
      candidates: n.admirals.candidates,
      ageMin: n.admirals.ageMin,
      ageMax: n.admirals.ageMax,
      salaryPerPoint: fixed(n.admirals.salaryPerPoint),
      bonusPerPoint: percent(n.admirals.bonusPerPointPercent),
    },
    operations: {
      patrolStay: n.operations.patrolStayDays,
      raidShare: percent(n.operations.raidPercent),
    },
    pirates: {
      spawnBelow: fixed(n.pirates.spawnBelowDominance),
      spawnChance: percent(n.pirates.spawnPercent),
      zonesPerFleet: n.pirates.zonesPerFleet,
      sizes: n.pirates.sizes,
      ships: n.pirates.ships,
      morale: fixed(n.pirates.morale),
      months: n.pirates.months,
      sinkEveryDays: n.pirates.sinkEveryDays,
      shipsPerSinking: n.pirates.shipsPerSinking,
    },
    landings: {
      soldiersPerCargo: fixed(n.landings.soldiersPerCargo),
      daysPerZone: n.landings.daysPerZone,
      sinkPerShip: n.landings.sinkPerShip,
      penalty: -percent(n.landings.penaltyPercent),
      supportedPenalty: -percent(n.landings.supportedPenaltyPercent),
      supportDominance: fixed(n.landings.supportDominance),
    },
    dominance: {
      gain: fixed(n.dominance.gainPoints),
      loss: fixed(n.dominance.lossPoints),
      hostileLoss: fixed(n.dominance.hostileLossPoints),
    },
    battle: {
      damage: percent(n.battle.damagePercent),
      sunkWithinDays: n.battle.sunkWithinDays,
      sunkBelowShare: percent(n.battle.sunkBelowPercent),
      moraleDrain: fixed(n.battle.moraleDrain),
      admiralCaptured: percent(n.battle.admiralCapturedPercent),
    },
  }
}

/** The scenario's standing fleets: each a country's ships by type, home at one of its ports. */
export const fleetsSchema = z.strictObject({
  fleets: z.array(
    z.strictObject({
      country: z.string(),
      port: z.string(),
      ships: z
        .record(z.string(), z.number().int().min(1))
        .refine((r) => Object.keys(r).length > 0, 'needs at least one ship'),
    }),
  ),
})
export type FleetsFile = z.infer<typeof fleetsSchema>

/** Each standing fleet belongs to a known country, is home at a port of its land, and has known ships. */
export function checkFleets(
  file: FleetsFile,
  countries: ReadonlySet<string>,
  provinces: ReadonlySet<string>,
  owners: Readonly<Record<string, string>>,
  report: Report,
): void {
  file.fleets.forEach((fleet, i) => {
    if (!countries.has(fleet.country)) {
      report(NAVY_FILES.fleets, `fleets.${i}.country`, `unknown country "${fleet.country}"`)
    } else if (!provinces.has(fleet.port)) {
      report(NAVY_FILES.fleets, `fleets.${i}.port`, `unknown port "${fleet.port}"`)
    } else if (owners[fleet.port] !== fleet.country) {
      report(
        NAVY_FILES.fleets,
        `fleets.${i}.port`,
        `"${fleet.port}" is not land of ${fleet.country}`,
      )
    }
    for (const ship of Object.keys(fleet.ships)) {
      if (!(SHIP_TYPES as readonly string[]).includes(ship)) {
        report(NAVY_FILES.fleets, `fleets.${i}.ships.${ship}`, `unknown ship "${ship}"`)
      }
    }
  })
}

/** The standing fleets with every ship type counted, absent ones as 0. */
export function toStartFleets(
  file: FleetsFile,
): { country: string; port: string; ships: Record<ShipType, number> }[] {
  return file.fleets.map((f) => ({
    country: f.country,
    port: f.port,
    ships: Object.fromEntries(SHIP_TYPES.map((t) => [t, f.ships[t] ?? 0])) as Record<
      ShipType,
      number
    >,
  }))
}

/** Every cargo ship type carries cargo and has a cargo upkeep, and no other does; every unlock is known. */
export function checkShips(file: ShipsFile, report: Report): void {
  for (const type of SHIP_TYPES) {
    const ship = file.ships[type]
    const field = `ships.${type}`
    if ((CARGO_SHIP_TYPES as readonly string[]).includes(type)) {
      if (ship.cargo < 1) report(NAVY_FILES.ships, `${field}.cargo`, 'a cargo ship carries cargo')
      if (ship.cargoUpkeep === undefined) {
        report(NAVY_FILES.ships, `${field}.cargoUpkeep`, 'a cargo ship needs a cargo upkeep')
      }
    } else if (ship.cargo !== 0) {
      report(NAVY_FILES.ships, `${field}.cargo`, 'only a cargo ship type carries cargo')
    }
    if (
      ship.unlock !== undefined &&
      !(RESEARCH_UNLOCKS as readonly string[]).includes(ship.unlock)
    ) {
      report(NAVY_FILES.ships, `${field}.unlock`, `unknown unlock "${ship.unlock}"`)
    }
  }
}
