// The navy's rules: the sea zones fleets sail.
import type { Fixed } from './fixed'
import type { ResearchUnlock } from './research-rules'

/** A sea zone as the rules see it. */
export interface SeaZoneRules {
  key: string
  /** Coastal when it touches any land province, deep otherwise. */
  kind: 'coastal' | 'deep'
  /** Its sea neighbours' keys, in map order. */
  neighbors: readonly string[]
  /** The land provinces it touches, in map order. */
  touches: readonly string[]
  /** Its body of water, named by its first sea zone's key in map order (as ProvinceRules.waters). */
  water: string
}

export const SHIP_TYPES = ['caravel', 'carrack', 'galley', 'galleon'] as const
export type ShipType = (typeof SHIP_TYPES)[number]

/** The ship types that sail as cargo in a merchant fleet, in the order cargo is borrowed and lost. */
export const CARGO_SHIP_TYPES = ['caravel', 'carrack', 'galleon'] as const
export type CargoShipType = (typeof CARGO_SHIP_TYPES)[number]

/** How many cargo ships of each type: a merchant fleet, a landing's transports, ships sailing home. */
export type CargoFleet = Readonly<Record<CargoShipType, number>>

/** No cargo ships. */
export function noCargo(): CargoFleet {
  return { caravel: 0, carrack: 0, galleon: 0 }
}

/** Whether `type` is a cargo ship type. */
export function isCargoType(type: string): type is CargoShipType {
  return (CARGO_SHIP_TYPES as readonly string[]).includes(type)
}

/** A modifier to attack and defense, as ratios: +10% is 100_000. */
export interface ShipTerrain {
  attack: Fixed
  defense: Fixed
}

export interface ShipRules {
  id: ShipType
  attack: Fixed
  defense: Fixed
  /** Full hull points. */
  hull: Fixed
  /** Zones-worth of sailing: days to enter a zone = movement ÷ the slowest ship's speed, rounded up. */
  speed: number
  /** Morale points; × the morale scale for the bar, as units. */
  morale: Fixed
  cost: { gold: Fixed; goods: Fixed; days: number }
  /** Crew, from manpower. */
  crew: Fixed
  /** Paid at a refit, or with a galley's order. */
  equipment: Fixed
  /** A month, as a warship. */
  upkeep: { gold: Fixed; food: Fixed }
  /** Gold a month as a cargo ship; null for one that is never cargo. */
  cargoUpkeep: Fixed | null
  /** How many cargo ships it counts as; 0 for one that is never cargo. */
  cargo: number
  /** Added to its attack and defense in coastal and in deep zones. */
  terrain: { coastal: ShipTerrain; deep: ShipTerrain }
  /** False: it can't enter deep zones. */
  deepWater: boolean
  /** Added to its attack in battle, in the sum research percents join (the Galleon's gunpowder). */
  attackBonus: Fixed
  /** The research unlock it needs to be built, or null. */
  unlock: ResearchUnlock | null
}

export interface NavyRules {
  /** In SHIP_TYPES order. */
  ships: readonly ShipRules[]
  /** A side's carracks take this much more damage × the enemy's share of galleys, unless matched by caravels. */
  carrackRule: { extraDamage: Fixed }
  /** Days to enter a zone = movement ÷ speed, rounded up. */
  movement: number
  /** Past `days` away from a friendly port, attack and defense × `penalty`. */
  range: { days: number; penalty: Fixed }
  /** A month's repair, as a share of full hull. */
  repair: { perMonth: Fixed }
  /** A day's morale recovery as a share of the maximum: docked in a friendly port, and at sea. */
  moraleRecovery: { port: Fixed; sea: Fixed }
  refitDays: number
  /** Gold a month of route capacity one cargo ship carries. */
  cargoPerGold: Fixed
  /** The cargo ships every country with a trading port starts with. */
  startingCargo: Readonly<Record<'caravel' | 'carrack', number>>
  /** Warships a military port is home to. */
  portCapacity: number
  admirals: {
    candidates: number
    ageMin: number
    ageMax: number
    /** A month's salary per point of offense and defense. */
    salaryPerPoint: Fixed
    /** Attack per point of offense and defense per point of defense, as a ratio. */
    bonusPerPoint: Fixed
  }
  operations: {
    /** Days a patrolling fleet stays in each of its zones. */
    patrolStay: number
    /** A raid's share of the day's gold and food of the enemy shores on its zone. */
    raidShare: Fixed
  }
  pirates: {
    /** Pirates appear only where the player's dominance is below this (Fixed points). */
    spawnBelow: Fixed
    /** A zone's chance at 0 dominance, as a ratio. */
    spawnChance: Fixed
    /** At most one pirate fleet per this many zones of a body of water, at least one. */
    zonesPerFleet: number
    /** A pirate fleet's ships by a d6, index 0 for a 1. */
    sizes: readonly number[]
    /** Their ships in coastal and in deep zones. */
    ships: { coastal: ShipType; deep: ShipType }
    /** Morale points a ship, in place of its type's. */
    morale: Fixed
    /** They leave after this many months. */
    months: number
    /** They sink cargo on every day number divisible by this. */
    sinkEveryDays: number
    /** One cargo ship sunk per this many pirate ships, rounded up. */
    shipsPerSinking: number
  }
  landings: {
    /** One cargo per this many soldiers, rounded up; a sunk transport takes this many per cargo it carried. */
    soldiersPerCargo: Fixed
    /** Days the transports spend in each zone of the voyage. */
    daysPerZone: number
    /** Transports each hostile ship in their zone sinks a day. */
    sinkPerShip: number
    /** A landing army's attack and defense in a battle on its landing day, as a ratio (≤ 0). */
    penalty: Fixed
    /** The same with landing support at `supportDominance` or more. */
    supportedPenalty: Fixed
    /** The player's dominance (Fixed points) landing support needs in its zone. */
    supportDominance: Fixed
  }
  /** Points a day: the player's dominance moves `gain` toward its share; falls `loss`, or `hostileLoss` with hostile ships there. */
  dominance: { gain: Fixed; loss: Fixed; hostileLoss: Fixed }
  battle: {
    /** A day's damage, as a share of the side's hull, × the power ratio. */
    damage: Fixed
    /** Beaten within this many days: sunk entirely. */
    sunkWithinDays: number
    /** Beaten under this share of the hull it started with: sunk entirely. */
    sunkBelowShare: Fixed
    /** A day's morale loss × the enemy's power ratio. */
    moraleDrain: Fixed
    /** A sunk fleet's admiral is captured with this chance in a war, killed otherwise. */
    admiralCaptured: Fixed
  }
}

/** The ship type `type`. Throws for an unknown one: callers check first. */
export function shipOf(rules: { navy: NavyRules }, type: ShipType): ShipRules {
  const ship = rules.navy.ships.find((s) => s.id === type)
  if (!ship) throw new Error(`no ship "${type}"`)
  return ship
}

/** The cargo `fleet` carries: each ship counted as many as its type carries. */
export function cargoIn(rules: { navy: NavyRules }, fleet: CargoFleet): number {
  return CARGO_SHIP_TYPES.reduce((sum, t) => sum + fleet[t] * shipOf(rules, t).cargo, 0)
}

/** A month's gold for `fleet` as cargo ships. */
export function cargoUpkeepIn(rules: { navy: NavyRules }, fleet: CargoFleet): Fixed {
  return CARGO_SHIP_TYPES.reduce(
    (sum, t) => sum + fleet[t] * (shipOf(rules, t).cargoUpkeep ?? 0),
    0,
  )
}

/** `a` and `b` added, type by type. */
export function addCargo(a: CargoFleet, b: CargoFleet): CargoFleet {
  return {
    caravel: a.caravel + b.caravel,
    carrack: a.carrack + b.carrack,
    galleon: a.galleon + b.galleon,
  }
}
