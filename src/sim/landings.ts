import { mayEnter } from './army-paths'
import type { Refusal } from './commands'
import { dominanceOf } from './dominance'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { armySoldiers, type Army } from './military'
import { atWar } from './war'
import { cargoOf } from './navy'
import {
  cargoIn,
  CARGO_SHIP_TYPES,
  noCargo,
  shipOf,
  type CargoFleet,
  type CargoShipType,
  type SeaZoneRules,
} from './navy-rules'

// Landings: an army carried across the sea by cargo ships borrowed from its country's merchant fleet. While
// at sea the army stands on the sea zone its transports are in, and can't be ordered.

export interface Landing {
  id: string
  country: string
  army: string
  /** The shore province it sailed from, and the one it lands in. */
  from: string
  to: string
  /** The voyage's sea zones, in order. */
  zones: readonly string[]
  /** The index in `zones` of the zone the transports are in, and the days spent there. */
  at: number
  days: number
  /** The cargo ships borrowed, still afloat. */
  transports: CargoFleet
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason: `ui.military.refusal.${reason}`,
  params,
})

/** The landing `army` is at sea on, or null. */
export function landingOf(state: GameState, army: string): Landing | null {
  for (const landing of Object.values(state.military.landings)) {
    if (landing.army === army) return landing
  }
  return null
}

/** The days until `landing` comes ashore, if nothing holds it up: what is left in its zone and every zone after. */
export function daysToLand(rules: GameRules, landing: Landing): number {
  return (landing.zones.length - landing.at) * rules.navy.landings.daysPerZone - landing.days
}

/** The cargo `country`'s merchant fleet has away as transports: at sea on landings, or sailing home. */
export function cargoAway(state: GameState, rules: GameRules, country: string): number {
  let away = 0
  for (const landing of Object.values(state.military.landings)) {
    if (landing.country === country) away += cargoIn(rules, landing.transports)
  }
  for (const back of state.navy.returning) {
    if (back.country === country) away += cargoIn(rules, back)
  }
  return away
}

/** The armies at sea, by ID. */
export function armiesAtSea(state: GameState): Set<string> {
  return new Set(Object.values(state.military.landings).map((l) => l.army))
}

/** Whether `province` touches a sea zone. */
export function isShore(rules: GameRules, province: string): boolean {
  return rules.seas.some((z) => z.touches.includes(province))
}

/**
 * Whether `country`'s armies board ships in `province`: a shore they may enter that isn't an enemy's, so its own,
 * an ally's or one no one owns.
 */
export function isFriendlyShore(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): boolean {
  const owner = state.provinces[province]?.owner ?? null
  return (
    isShore(rules, province) &&
    mayEnter(state, rules, country, province) &&
    (owner === null || !atWar(state, country, owner))
  )
}

/** The fewest-zones path over zones `ok` lets through, from any of `sources` to any of `targets`. */
function fewestZones(
  seas: ReadonlyMap<string, SeaZoneRules>,
  sources: readonly string[],
  targets: ReadonlySet<string>,
  ok: (zone: string) => boolean,
): string[] | null {
  const from = new Map<string, string | null>()
  const queue: string[] = []
  for (const zone of sources) {
    if (ok(zone) && !from.has(zone)) {
      from.set(zone, null)
      queue.push(zone)
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!
    if (targets.has(at)) {
      const path: string[] = []
      for (let z: string | null = at; z !== null; z = from.get(z)!) path.unshift(z)
      return path
    }
    for (const next of seas.get(at)?.neighbors ?? []) {
      if (seas.has(next) && ok(next) && !from.has(next)) {
        from.set(next, at)
        queue.push(next)
      }
    }
  }
  return null
}

/**
 * `country`'s voyage from shore `from` to shore `to`: the path whose weakest zone has its highest dominance,
 * then the fewest zones, then map order; null when no sea joins them.
 */
export function landingPath(
  state: GameState,
  rules: GameRules,
  country: string,
  from: string,
  to: string,
): string[] | null {
  const sources = rules.seas.filter((z) => z.touches.includes(from)).map((z) => z.key)
  const targets = new Set(rules.seas.filter((z) => z.touches.includes(to)).map((z) => z.key))
  if (sources.length === 0 || targets.size === 0) return null
  const seas = new Map(rules.seas.map((z) => [z.key, z]))
  const levels = [...new Set(rules.seas.map((z) => dominanceOf(state, country, z.key)))].sort(
    (a, b) => b - a,
  )
  for (const level of levels) {
    const path = fewestZones(seas, sources, targets, (z) => dominanceOf(state, country, z) >= level)
    if (path) return path
  }
  return null
}

/**
 * The penalty `country`'s army landing in `to` takes today: the supported one when a fleet of `country` on a
 * landing support operation stands at sea, not retreating, in a zone `to` touches where `country`'s dominance
 * is at least `supportDominance`; the full one otherwise.
 */
export function landingPenalty(
  state: GameState,
  rules: GameRules,
  country: string,
  to: string,
): Fixed {
  const { penalty, supportedPenalty, supportDominance } = rules.navy.landings
  const zones = new Set(rules.seas.filter((z) => z.touches.includes(to)).map((z) => z.key))
  const supported = Object.values(state.navy.fleets).some((f) => {
    if (f.country !== country || f.docked || f.retreating || !zones.has(f.place)) return false
    const duty = state.navy.duties[f.id]
    const op = duty ? state.navy.operations[duty.operation] : undefined
    return op?.kind === 'support' && dominanceOf(state, country, f.place) >= supportDominance
  })
  return supported ? supportedPenalty : penalty
}

/** The cargo `army` needs to sail: one per `soldiersPerCargo` soldiers, rounded up, at least 1. */
export function cargoNeeded(rules: GameRules, army: Army): number {
  return Math.max(1, Math.ceil(armySoldiers(army) / rules.navy.landings.soldiersPerCargo))
}

/**
 * Why `country` can't land `army` in `to`: it must stand on a friendly shore (its own, an ally's or one no one
 * owns), the target be a shore it may enter, a sea join them, and the merchant fleet hold the cargo.
 */
export function landingProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  army: Army,
  to: string,
): Refusal | null {
  if (!isFriendlyShore(state, rules, country, army.province)) return refuse('notFriendlyShore')
  if (!state.provinces[to] || !isShore(rules, to)) return refuse('notShore')
  if (to === army.province) return refuse('alreadyThere')
  if (!mayEnter(state, rules, country, to)) return refuse('closed', { province: to })
  if (!landingPath(state, rules, country, army.province, to)) return refuse('noSeaPath')
  const need = cargoNeeded(rules, army)
  const free = cargoOf(state, rules, country)
  if (free < need) return refuse('transports', { need: String(need), free: String(free) })
  return null
}

/**
 * `army` put to sea for `to`: its transports borrowed in cargo order (caravels, then carracks, then galleons), it
 * stands on the voyage's first zone.
 */
export function applyLanding(
  state: GameState,
  rules: GameRules,
  army: Army,
  to: string,
): GameState {
  const zones = landingPath(state, rules, army.country, army.province, to)!
  const need = cargoNeeded(rules, army)
  const fleet = state.navy.merchant[army.country] ?? noCargo()
  const transports: Record<CargoShipType, number> = { ...noCargo() }
  let rest = need
  for (const type of CARGO_SHIP_TYPES) {
    const cargo = shipOf(rules, type).cargo
    transports[type] = Math.min(fleet[type], Math.ceil(Math.max(0, rest) / cargo))
    rest -= transports[type] * cargo
  }
  const id = `landing-${state.military.nextId}`
  const landing: Landing = {
    id,
    country: army.country,
    army: army.id,
    from: army.province,
    to,
    zones,
    at: 0,
    days: 0,
    transports,
  }
  const atSea: Army = { ...army, province: zones[0]!, path: [], progress: 0 }
  return {
    ...state,
    military: {
      ...state.military,
      armies: { ...state.military.armies, [army.id]: atSea },
      landings: { ...state.military.landings, [id]: landing },
      nextId: state.military.nextId + 1,
    },
    navy: {
      ...state.navy,
      merchant: {
        ...state.navy.merchant,
        [army.country]: {
          caravel: fleet.caravel - transports.caravel,
          carrack: fleet.carrack - transports.carrack,
          galleon: fleet.galleon - transports.galleon,
        },
      },
    },
  }
}
