import type { Refusal } from './commands'
import type { GameRules, GameState } from './game'
import { inNavalBattle, offDuty, withFleets, type Duty, type Fleet, type Operation } from './navy'
import { findSeaPath, seaRouteZones } from './sea-paths'
import { isActive } from './trade'
import { hasTreaty } from './diplomacy'
import { factionOf } from './faction-rules'
import { TREATY_KINDS } from './diplomacy-rules'
import { atWar, sideOf } from './war'

// Operations: jobs given to fleets by command (patrol sea zones, convoy a sea route, raid an enemy shore).
// A fleet on one carries it out on its own; ordering it by hand takes it off.

export type OperationCommand =
  | { type: 'startPatrol'; fleet: string; zones: readonly string[] }
  | { type: 'startConvoy'; fleet: string; route: string }
  | { type: 'startRaid'; fleet: string; zone: string }
  /** Hold a zone off a shore, so armies landing there fight at the supported penalty. */
  | { type: 'startSupport'; fleet: string; zone: string }
  | { type: 'joinOperation'; fleet: string; operation: string }
  | { type: 'endOperation'; operation: string }

export const OPERATION_COMMANDS: readonly OperationCommand['type'][] = [
  'startPatrol',
  'startConvoy',
  'startRaid',
  'startSupport',
  'joinOperation',
  'endOperation',
]

const refuse = (reason: string): Refusal => ({ reason: `ui.navy.refusal.${reason}`, params: {} })

/** The fleet's operation, or null. */
export function operationOf(state: GameState, fleet: string): Operation | null {
  const duty = state.navy.duties[fleet]
  return duty ? (state.navy.operations[duty.operation] ?? null) : null
}

/**
 * The zones fleet `index` of `count` patrols: contiguous runs, the first fleets taking one more when they don't
 * divide evenly; with more fleets than zones, zone `index` mod the zones.
 */
export function beatOf(zones: readonly string[], count: number, index: number): string[] {
  if (zones.length === 0) return []
  if (count > zones.length) return [zones[index % zones.length]!]
  const base = Math.floor(zones.length / count)
  const extra = zones.length % count
  const from = index * base + Math.min(index, extra)
  return zones.slice(from, from + base + (index < extra ? 1 : 0))
}

/** The zones an operation's fleets must reach: a patrol's or raid's, a convoy's route's; null for a lost route. */
export function operationZones(state: GameState, rules: GameRules, op: Operation): string[] | null {
  if (op.kind !== 'convoy') return [...op.zones]
  const route = state.trade.routes.find((r) => r.id === op.route)
  if (!route || route.kind !== 'international' || route.owner !== op.country) return null
  return seaRouteZones(state, rules, route.owner, route.partner)?.zones ?? null
}

/** Why `fleet` can't reach every one of `zones`: a galley kept off the deep sea, or no sea path. */
function reachProblem(
  state: GameState,
  rules: GameRules,
  fleet: Fleet,
  zones: readonly string[],
): Refusal | null {
  for (const zone of zones) {
    if (!rules.seas.some((z) => z.key === zone)) return refuse('noSeaPath')
    const found = findSeaPath(state, rules, fleet, zone)
    if ('refusal' in found) return refuse(found.refusal === 'deepSea' ? 'deepSea' : 'noSeaPath')
  }
  return null
}

/**
 * Whether `raider` may raid `owner`'s shores: at war with it, or at peace when the raider's faction raids at
 * peace (Mercia's) and no treaty but an embassy joins them.
 */
export function mayRaid(
  state: GameState,
  rules: GameRules,
  raider: string,
  owner: string,
): boolean {
  if (raider === owner) return false
  if (atWar(state, raider, owner)) return true
  const faction = factionOf(rules, raider)
  if (faction === null || !rules.factions.raidsAtPeace.includes(faction)) return false
  return !TREATY_KINDS.some(
    (kind) => kind !== 'embassy' && hasTreaty(state, rules, kind, raider, owner),
  )
}

/** Whether `zone` touches land of a country `country` may raid. */
export function enemyShore(
  state: GameState,
  rules: GameRules,
  country: string,
  zone: string,
): boolean {
  const touches = rules.seas.find((z) => z.key === zone)?.touches ?? []
  return touches.some((p) => {
    const owner = state.provinces[p]?.owner ?? null
    return owner !== null && mayRaid(state, rules, country, owner)
  })
}

/** Why `country` can't give, join or end an operation, or null. */
export function operationProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  command: OperationCommand,
): Refusal | null {
  if (command.type === 'endOperation') {
    const op = state.navy.operations[command.operation]
    return op?.country === country ? null : refuse('noOperation')
  }
  const fleet = state.navy.fleets[command.fleet]
  if (!fleet || fleet.country !== country) return refuse('noFleet')
  if (inNavalBattle(state, fleet.id)) return refuse('inBattle')
  if (fleet.retreating) return refuse('retreating')
  switch (command.type) {
    case 'startPatrol':
      if (command.zones.length === 0) return refuse('noZones')
      return reachProblem(state, rules, fleet, command.zones)
    case 'startConvoy': {
      const route = state.trade.routes.find((r) => r.id === command.route)
      if (!route || route.kind !== 'international' || route.owner !== country) {
        return refuse('notSeaRoute')
      }
      const sea = seaRouteZones(state, rules, route.owner, route.partner)
      if (!sea) return refuse('notSeaRoute')
      if (!isActive(state, rules, route)) return refuse('routeInactive')
      return reachProblem(state, rules, fleet, sea.zones)
    }
    case 'startRaid': {
      const faction = factionOf(rules, country)
      const atPeace = faction !== null && rules.factions.raidsAtPeace.includes(faction)
      if (sideOf(state, country) === null && !atPeace) return refuse('notAtWar')
      if (!enemyShore(state, rules, country, command.zone)) return refuse('noEnemyShore')
      return reachProblem(state, rules, fleet, [command.zone])
    }
    case 'startSupport':
      if ((rules.seas.find((z) => z.key === command.zone)?.touches.length ?? 0) === 0) {
        return refuse('noShore')
      }
      return reachProblem(state, rules, fleet, [command.zone])
    case 'joinOperation': {
      const op = state.navy.operations[command.operation]
      if (!op || op.country !== country) return refuse('noOperation')
      const zones = operationZones(state, rules, op)
      if (zones === null) return refuse('notSeaRoute')
      if (op.kind === 'convoy') {
        const route = state.trade.routes.find((r) => r.id === op.route)
        if (route && !isActive(state, rules, route)) return refuse('routeInactive')
      }
      return reachProblem(state, rules, fleet, zones)
    }
  }
}

const freshDuty = (operation: string): Duty => ({
  operation,
  at: 0,
  heading: 1,
  stay: 0,
  errand: 'work',
})

/** `fleet` off any operation and stopped, then on `op`. */
function join(state: GameState, fleet: string, op: Operation): GameState {
  let s = offDuty(state, [fleet])
  const current = s.navy.fleets[fleet]!
  s = withFleets(s, { [fleet]: { ...current, path: [], progress: 0 } })
  const before = s.navy.operations[op.id]
  const joined = { ...op, fleets: [...(before?.fleets ?? op.fleets), fleet] }
  return {
    ...s,
    navy: {
      ...s.navy,
      operations: { ...s.navy.operations, [op.id]: joined },
      duties: { ...s.navy.duties, [fleet]: freshDuty(op.id) },
    },
  }
}

/** `op` ended: its fleets stop where they are, but a retreating fleet keeps its way to port. */
export function stopOperation(state: GameState, op: Operation): GameState {
  const stopped: Record<string, Fleet> = {}
  for (const id of op.fleets) {
    const fleet = state.navy.fleets[id]
    if (fleet && !fleet.retreating) stopped[id] = { ...fleet, path: [], progress: 0 }
  }
  return offDuty(withFleets(state, stopped), op.fleets)
}

export function applyOperationCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: OperationCommand,
): GameState {
  if (command.type === 'endOperation') {
    return stopOperation(state, state.navy.operations[command.operation]!)
  }
  if (command.type === 'joinOperation') {
    return join(state, command.fleet, state.navy.operations[command.operation]!)
  }
  const id = `operation-${state.navy.nextId}`
  const s = { ...state, navy: { ...state.navy, nextId: state.navy.nextId + 1 } }
  const base = { id, country, fleets: [] as string[], took: [] as string[] }
  const op: Operation =
    command.type === 'startPatrol'
      ? { ...base, kind: 'patrol', zones: [...new Set(command.zones)], route: null }
      : command.type === 'startConvoy'
        ? { ...base, kind: 'convoy', zones: [], route: command.route }
        : {
            ...base,
            kind: command.type === 'startRaid' ? 'raid' : 'support',
            zones: [command.zone],
            route: null,
          }
  return join(s, command.fleet, op)
}
