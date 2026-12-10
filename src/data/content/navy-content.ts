import {
  fixed,
  percent,
  SHIP_TYPES,
  type NavyRules,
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
} as const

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
    battle: {
      damage: percent(n.battle.damagePercent),
      sunkWithinDays: n.battle.sunkWithinDays,
      sunkBelowShare: percent(n.battle.sunkBelowPercent),
      moraleDrain: fixed(n.battle.moraleDrain),
      admiralCaptured: percent(n.battle.admiralCapturedPercent),
    },
  }
}
