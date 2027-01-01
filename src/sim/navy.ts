import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { BattleSideId, Commander } from './military'
import { cargoIn, shipOf, SHIP_TYPES, type CargoFleet, type ShipType } from './navy-rules'
import { goldReceived, type CountryState } from './economy-state'
import { baseCapacity, isActive, routeEnds, routePath, type Route } from './trade'
import { workingBuildings, worksAs } from './classes'
import { isFriendlyLand } from './army-paths'
import { hasTreaty } from './diplomacy'
import { controllerOf } from './ownership'
import { researchBonus } from './research'
import { seaRouteZones } from './sea-paths'

/** The country of pirate fleets: it owns nothing, has no treasury, and fights every country's fleets. */
export const PIRATES = 'pirates'

// The navy's state: fleets of warships, the shipyards' queues, refits, every country's merchant fleet,
// admirals and naval battles; and the questions every navy command and day asks about it.

export interface Ship {
  id: string
  type: ShipType
  /** Hull points, 0 to the type's full hull. */
  hull: Fixed
  /** The military port it calls home. */
  home: string
}

export interface Fleet {
  id: string
  country: string
  /** Shown as "Fleet 3": the lowest number free in its country when it formed. */
  number: number
  /** A sea zone's key, or a port province's key when docked. */
  place: string
  docked: boolean
  ships: readonly Ship[]
  /** An admiral's ID, or null. */
  admiral: string | null
  /** Current morale points (0..maxFleetMorale). */
  morale: Fixed
  /** Places still to enter, next first; empty when idle. */
  path: readonly string[]
  /** Days already spent toward path[0]. */
  progress: number
  /** Beaten and sailing to a friendly port: can't be ordered or attacked until it docks. */
  retreating: boolean
  /** Days away from a friendly port. */
  daysAway: number
  /** Other countries' fleets: the sea zone they hold; null for the player's. */
  station: string | null
}

/** What an order or a refit paid, for refunds. */
export interface Paid {
  gold: Fixed
  goods: Fixed
  manpower: Fixed
  equipment: Fixed
}

export interface ShipOrder {
  id: string
  country: string
  /** The shipyard's province. */
  province: string
  type: ShipType
  daysLeft: number
  /** The days it took when ordered, its shipyard's speed counted. */
  days: number
  /** A replacement a home port ordered: a caravel or carrack docks as a warship when built. */
  replacement: boolean
  paid: Paid
}

export interface Refit {
  id: string
  country: string
  /** The military port's province. */
  province: string
  type: ShipType
  daysLeft: number
  paid: Paid
}

/** A side's power on a day and what made it: terrain, morale and range as shares, admiral and dice as factors. */
export interface NavalPower {
  /** Σ over ships of stat × hull ÷ full hull. */
  ships: Fixed
  terrain: Fixed
  /** Each ship type's attack research (attacking only), weighted like terrain; none for pirates. */
  research: Fixed
  morale: Fixed
  admiral: Fixed
  range: Fixed
  dice: Fixed
  total: Fixed
}

/** A side's day of battle: its die, power, the hull damage it took and the morale it lost. */
export interface NavalBattleDay {
  roll: number
  power: NavalPower
  damage: Fixed
  moraleLost: Fixed
}

export interface NavalBattleSide {
  fleets: readonly string[]
  /** The side's hull when it started, with each joining fleet's hull added. */
  startHull: Fixed
  lostHull: Fixed
  /** Ships sunk. */
  sunk: number
  /** The ships each country brought, by country: at the start, each joining fleet's added as it joined. */
  brought: Readonly<Record<string, number>>
}

export interface NavalBattle {
  id: string
  zone: string
  /** Days fought. */
  day: number
  attacker: NavalBattleSide
  defender: NavalBattleSide
  /** Fleets that arrived and join their side tomorrow. */
  joining: readonly { fleet: string; side: BattleSideId }[]
  last: { attacker: NavalBattleDay; defender: NavalBattleDay } | null
}

/** A job given to fleets by command. */
export interface Operation {
  id: string
  country: string
  kind: 'patrol' | 'convoy' | 'raid' | 'support'
  /** A patrol's zones in the order picked; a raid's or landing support's one zone; empty for a convoy. */
  zones: readonly string[]
  /** A convoy's route ID; null otherwise. */
  route: string | null
  /** In the order they joined. */
  fleets: readonly string[]
  /** Everyone a raid has taken from over its whole life, in the order it first did; empty for the others. */
  victims: readonly string[]
}

/** A raid's month: its country and its victims, each once, in the order it first took from them. */
export interface RaidRecord {
  country: string
  took: readonly string[]
}

/** Where a fleet on an operation is in its job. */
export interface Duty {
  operation: string
  /** The patrol zone (in its beat) or the convoy zone (in the route's zones) it is at or heading for. */
  at: number
  /** A convoy sails out (1) or back (-1). */
  heading: 1 | -1
  /** Days spent in its patrol zone. */
  stay: number
  errand: 'work' | 'restock' | 'help'
}

export interface NavyState {
  fleets: Readonly<Record<string, Fleet>>
  /** Every shipyard's queue, in order; a province's first is the one in work. */
  orders: readonly ShipOrder[]
  refits: readonly Refit[]
  /** Each country's cargo ships. */
  merchant: Readonly<Record<string, CargoFleet>>
  /** Hired admirals by country. */
  admirals: Readonly<Record<string, readonly Commander[]>>
  /** Each landed country's admiral candidates, by country. */
  admiralCandidates: Readonly<Record<string, readonly Commander[]>>
  battles: Readonly<Record<string, NavalBattle>>
  /** Each military port with a target: the warships of each type its owner keeps there. */
  targets: Readonly<Record<string, Readonly<Record<ShipType, number>>>>
  /** Each military port with a target: why its replacements wait, as a text key; null when they don't. */
  waiting: Readonly<Record<string, string | null>>
  /** The day each shipyard last sent a "ship finished" notice. */
  noticed: Readonly<Record<string, number>>
  /** Each country's dominance in each sea zone it has sailed, in Fixed points 0..100; one missing has 0. */
  dominance: Readonly<Record<string, Readonly<Record<string, Fixed>>>>
  /** Each pirate fleet: the day it leaves. */
  pirates: Readonly<Record<string, { leaves: number }>>
  operations: Readonly<Record<string, Operation>>
  /**
   * Each raid that took anything this month, by operation ID; it outlives the operation, so ending a raid
   * before the 1st still settles its relation and its Council power. Cleared on the 1st.
   */
  raided: Readonly<Record<string, RaidRecord>>
  /** Each fleet on an operation, by fleet ID. */
  duties: Readonly<Record<string, Duty>>
  /** Transports sailing home from a landing: they rejoin `country`'s merchant fleet on `day`. */
  returning: readonly ({ country: string; day: number } & CargoFleet)[]
  /** The next number for ship, fleet, order, refit, admiral and battle IDs. */
  nextId: number
}

export function emptyNavy(): NavyState {
  return {
    fleets: {},
    orders: [],
    refits: [],
    merchant: {},
    admirals: {},
    admiralCandidates: {},
    battles: {},
    targets: {},
    waiting: {},
    noticed: {},
    dominance: {},
    pirates: {},
    operations: {},
    raided: {},
    duties: {},
    returning: [],
    nextId: 1,
  }
}

/** `country`'s fleets, by number. */
export function fleetsOf(state: GameState, country: string): Fleet[] {
  return Object.values(state.navy.fleets)
    .filter((f) => f.country === country)
    .sort((a, b) => a.number - b.number)
}

/** The lowest fleet number `country` isn't using. */
export function freeFleetNumber(state: GameState, country: string): number {
  const used = new Set(fleetsOf(state, country).map((f) => f.number))
  let n = 1
  while (used.has(n)) n++
  return n
}

/** Whether `province` has a building with `effect`. */
export function hasBuilding(
  state: GameState,
  rules: GameRules,
  province: string,
  effect: 'shipyard' | 'militaryPort' | 'port',
): boolean {
  return worksAs(state, rules, province, effect)
}

/**
 * The fleet's ships' morale weighted by their hull, × the morale scale; 0 for a fleet with no hull. A pirate
 * fleet's ships each count the pirates' morale.
 */
export function maxFleetMorale(
  rules: GameRules,
  fleet: Pick<Fleet, 'ships'> & { country?: string },
): Fixed {
  let hull = 0
  let weighted = 0
  for (const ship of fleet.ships) {
    hull += ship.hull
    const morale =
      fleet.country === PIRATES ? rules.navy.pirates.morale : shipOf(rules, ship.type).morale
    weighted += mul(morale, ship.hull)
  }
  if (hull === 0) return 0
  return mul(ratio(weighted, hull), rules.military.moraleScale)
}

type Stock = 'gold' | 'goods' | 'minerals' | 'equipment' | 'food' | 'coal' | 'manpower'

/**
 * `country` paying `amount` (or, negative, getting it back) from a stock, on the month's line `line`.
 * Manpower comes from the manpower pool.
 */
export function charge(
  state: GameState,
  country: string,
  stock: Stock,
  line: string,
  amount: Fixed,
): GameState {
  const here = state.countries[country]
  if (!here || amount === 0) return state
  const lines = here.month[stock] as Readonly<Record<string, Fixed>>
  const month = {
    ...here.month,
    [stock]: { ...lines, [line]: (lines[line] ?? 0) - amount },
    goldIn: here.month.goldIn + (stock === 'gold' ? goldReceived(line, -amount) : 0),
  }
  const next: CountryState =
    stock === 'manpower'
      ? { ...here, manpowerPool: here.manpowerPool - amount, month }
      : { ...here, stock: { ...here.stock, [stock]: here.stock[stock] - amount }, month }
  return { ...state, countries: { ...state.countries, [country]: next } }
}

/**
 * `state` with `fleets` replacing those of the same IDs; null removes one, taking it off its operation (an
 * operation left with no fleets ends).
 */
export function withFleets(state: GameState, fleets: Record<string, Fleet | null>): GameState {
  const next: Record<string, Fleet> = { ...state.navy.fleets }
  const removed: string[] = []
  for (const [id, fleet] of Object.entries(fleets)) {
    if (fleet === null) {
      delete next[id]
      removed.push(id)
    } else next[id] = fleet
  }
  const s = { ...state, navy: { ...state.navy, fleets: next } }
  return removed.length === 0 ? s : offDuty(s, removed)
}

/** `state` with `fleets` off their operations; an operation left with no fleets ends. */
export function offDuty(state: GameState, fleets: readonly string[]): GameState {
  const leaving = fleets.filter((id) => state.navy.duties[id] !== undefined)
  if (leaving.length === 0) return state
  const duties = { ...state.navy.duties }
  const operations = { ...state.navy.operations }
  for (const id of leaving) {
    const op = operations[duties[id]!.operation]
    delete duties[id]
    if (!op) continue
    const left = op.fleets.filter((f) => f !== id)
    if (left.length === 0) delete operations[op.id]
    else operations[op.id] = { ...op, fleets: left }
  }
  return { ...state, navy: { ...state.navy, duties, operations } }
}

/**
 * A new warship of `type` docked in `port`, at full hull: it joins `country`'s lowest-numbered idle fleet
 * docked there and on no operation (a galley would keep it off the deep sea), its added morale full, or forms a
 * new fleet.
 */
export function dockWarship(
  state: GameState,
  rules: GameRules,
  country: string,
  port: string,
  type: ShipType,
): GameState {
  const ship: Ship = {
    id: `ship-${state.navy.nextId}`,
    type,
    hull: shipOf(rules, type).hull,
    home: port,
  }
  let nextId = state.navy.nextId + 1
  const idle = fleetsOf(state, country).find(
    (f) =>
      f.docked &&
      f.place === port &&
      f.path.length === 0 &&
      !f.retreating &&
      !state.navy.duties[f.id],
  )
  let fleet: Fleet
  if (idle) {
    const ships = [...idle.ships, ship]
    const before = maxFleetMorale(rules, idle)
    const after = maxFleetMorale(rules, { ships })
    fleet = { ...idle, ships, morale: Math.max(0, idle.morale + after - before) }
  } else {
    const base: Fleet = {
      id: `fleet-${nextId++}`,
      country,
      number: freeFleetNumber(state, country),
      place: port,
      docked: true,
      ships: [ship],
      admiral: null,
      morale: 0,
      path: [],
      progress: 0,
      retreating: false,
      daysAway: 0,
      station: null,
    }
    fleet = { ...base, morale: maxFleetMorale(rules, base) }
  }
  const s = withFleets(state, { [fleet.id]: fleet })
  return { ...s, navy: { ...s.navy, nextId } }
}

/** A standing fleet's station: the first sea zone, in map order, that its port touches. */
export function stationOf(rules: GameRules, port: string): string | undefined {
  return rules.seas.find((z) => z.touches.includes(port))?.key
}

/**
 * The scenario's standing fleets, each on its port's station (docked at the port when it touches no sea),
 * at full hull and morale, home at its port; holding that station unless it is the player's.
 */
export function withStandingFleets(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const start of rules.start.fleets) {
    let nextId = s.navy.nextId
    const ships = SHIP_TYPES.flatMap((type) =>
      Array.from({ length: start.ships[type] }, (): Ship => ({
        id: `ship-${nextId++}`,
        type,
        hull: shipOf(rules, type).hull,
        home: start.port,
      })),
    )
    const station = stationOf(rules, start.port)
    const base: Fleet = {
      id: `fleet-${nextId++}`,
      country: start.country,
      number: freeFleetNumber(s, start.country),
      place: station ?? start.port,
      docked: station === undefined,
      ships,
      admiral: null,
      morale: 0,
      path: [],
      progress: 0,
      retreating: false,
      daysAway: 0,
      station: start.country === s.player ? null : (station ?? null),
    }
    const fleet = { ...base, morale: maxFleetMorale(rules, base) }
    s = withFleets(s, { [fleet.id]: fleet })
    s = { ...s, navy: { ...s.navy, nextId } }
  }
  return s
}

/** `country`'s cargo: its cargo ships, each counted as many as its type carries. */
export function cargoOf(state: GameState, rules: GameRules, country: string): number {
  const fleet = state.navy.merchant[country]
  return fleet ? cargoIn(rules, fleet) : 0
}

/** The cargo `country`'s merchant ships being built will carry. */
export function cargoOnOrder(state: GameState, rules: GameRules, country: string): number {
  return state.navy.orders
    .filter((o) => o.country === country && !o.replacement)
    .reduce((sum, o) => sum + shipOf(rules, o.type).cargo, 0)
}

/** `country`'s running sea routes that move something, with their zones. */
export function movingSeaRoutes(
  state: GameState,
  rules: GameRules,
  country: string,
): { route: Extract<Route, { kind: 'international' }>; zones: readonly string[] }[] {
  const found: { route: Extract<Route, { kind: 'international' }>; zones: readonly string[] }[] = []
  for (const route of state.trade.routes) {
    if (route.kind !== 'international' || route.owner !== country) continue
    if (!isActive(state, rules, route) || routeNeed(state, rules, route) === 0) continue
    const sea = seaRouteZones(state, rules, route.owner, route.partner)
    if (sea) found.push({ route, zones: sea.zones })
  }
  return found
}

/**
 * Cargo ships one route needs: none unless it is abroad, running and by sea; then its month's capacity before
 * Trade Contracts ÷ the gold one cargo ship carries, rounded up, at least 1, for each end that goes by sea. Every
 * country's routes need them.
 */
export function routeNeed(state: GameState, rules: GameRules, route: Route): number {
  if (route.kind === 'domestic' || !isActive(state, rules, route)) return 0
  const bySea = routeEnds(route).filter((e) => routePath(state, rules, route.owner, e) === 'sea')
  if (bySea.length === 0) return 0
  const ships = Math.ceil(baseCapacity(rules, route) / rules.navy.cargoPerGold)
  return Math.max(1, ships) * bySea.length
}

/** The cargo ships all of `country`'s routes need. */
export function cargoNeed(state: GameState, rules: GameRules, country: string): number {
  return state.trade.routes
    .filter((r) => r.owner === country)
    .reduce((sum, r) => sum + routeNeed(state, rules, r), 0)
}

/** The share of its sea routes' trade `country` moves: cargo ÷ need, whole when cargo covers it. */
export function cargoShare(state: GameState, rules: GameRules, country: string): Fixed {
  const need = cargoNeed(state, rules, country)
  const cargo = cargoOf(state, rules, country)
  return need === 0 || cargo >= need ? ONE : ratio(cargo, need)
}

/**
 * The port owner's warships (of `type`, or of every type) calling `port` home: in fleets, refitting there, and
 * galleys or replacements on order there. Another country's ships that called it home before it changed hands
 * don't count.
 */
export function portWarships(state: GameState, port: string, type?: ShipType): number {
  const owner = state.provinces[port]?.owner ?? null
  const counts = (t: ShipType) => type === undefined || t === type
  let count = 0
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.country !== owner) continue
    for (const ship of fleet.ships) if (ship.home === port && counts(ship.type)) count++
  }
  count += state.navy.refits.filter(
    (r) => r.province === port && r.country === owner && counts(r.type),
  ).length
  count += state.navy.orders.filter(
    (o) =>
      o.province === port &&
      o.country === owner &&
      counts(o.type) &&
      (o.type === 'galley' || o.replacement),
  ).length
  return count
}

/**
 * Whether `country`'s fleets may dock in `port`: a military port held by the country, its federation or an
 * ally, or by a defensive-pact partner.
 */
export function mayDock(
  state: GameState,
  rules: GameRules,
  country: string,
  port: string,
): boolean {
  if (!hasBuilding(state, rules, port, 'militaryPort')) return false
  if (isFriendlyLand(state, rules, country, port)) return true
  const holder = controllerOf(state, port)
  return holder !== null && hasTreaty(state, rules, 'defensivePact', country, holder)
}

/** Whether `fleet` fights in a naval battle or is joining one. */
export function inNavalBattle(state: GameState, fleet: string): boolean {
  return Object.values(state.navy.battles).some(
    (b) =>
      b.attacker.fleets.includes(fleet) ||
      b.defender.fleets.includes(fleet) ||
      b.joining.some((j) => j.fleet === fleet),
  )
}

/** The fleet's attack and defense factor from its supplies: whole, or the range penalty past the range. */
export function rangeFactor(rules: GameRules, fleet: Pick<Fleet, 'daysAway'>): Fixed {
  return fleet.daysAway > rules.navy.range.days ? rules.navy.range.penalty : ONE
}

/**
 * The warships `country`'s military port at `port` holds: the rules' capacity + its Naval Docks, × the port's
 * staffing, whole ships.
 */
export function portCapacity(
  state: GameState,
  rules: GameRules,
  country: string,
  port: string,
): number {
  const extra = researchBonus(state, rules, country, 'militaryPort.capacity')
  const full = rules.navy.portCapacity + Math.floor(extra / ONE)
  // Its military port's staffing; a province without one is never asked about its room.
  const staffing = workingBuildings(state, rules, port)
    .filter((w) => w.building.effects.militaryPort)
    .reduce((best, w) => Math.max(best, w.staffing), -1)
  // Rounded up, as merchants are: a port a worker short still holds its fleet.
  return staffing < 0 ? full : Math.ceil((full * staffing) / ONE)
}

/** A warship of `type`'s monthly gold for `country`: its upkeep × (1 + Gunpowder's warship upkeep). */
export function warshipGold(
  state: GameState,
  rules: GameRules,
  country: string,
  type: ShipType,
): Fixed {
  return mul(
    shipOf(rules, type).upkeep.gold,
    ONE + researchBonus(state, rules, country, 'warship.upkeep'),
  )
}

/** The food `country`'s warships eat today: a 30th of their month's food upkeep. */
export function sailorFood(state: GameState, rules: GameRules, country: string): Fixed {
  let monthly = 0
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.country !== country) continue
    for (const ship of fleet.ships) monthly += shipOf(rules, ship.type).upkeep.food
  }
  return roundDiv(monthly, 30)
}
