import type { GameRules, GameState } from './game'
import { hasBuilding, mayDock, type Fleet } from './navy'
import { shipOf, type SeaZoneRules } from './navy-rules'
import { ownedBy } from './ownership'
import { landingPorts, routeEnds, routePath, type Route } from './trade'

// How fleets get about: their speed, the days a zone takes, and paths over sea zones to a zone or a port.

/** The fleet's slowest ship's speed. */
export function fleetSpeed(rules: GameRules, fleet: Pick<Fleet, 'ships'>): number {
  return Math.min(...fleet.ships.map((s) => shipOf(rules, s.type).speed))
}

/** Days to enter a zone or a port: the navy's movement ÷ the fleet's speed, rounded up. */
export function zoneDays(rules: GameRules, fleet: Pick<Fleet, 'ships'>): number {
  return Math.ceil(rules.navy.movement / fleetSpeed(rules, fleet))
}

/** Whether every ship of the fleet may enter deep zones. */
export function canSailDeep(rules: GameRules, fleet: Pick<Fleet, 'ships'>): boolean {
  return fleet.ships.every((s) => shipOf(rules, s.type).deepWater)
}

/** Days left to the end of the fleet's path. */
export function daysToSail(rules: GameRules, fleet: Fleet): number {
  return Math.max(0, fleet.path.length * zoneDays(rules, fleet) - fleet.progress)
}

function seaOf(rules: GameRules, key: string): SeaZoneRules | undefined {
  return rules.seas.find((s) => s.key === key)
}

/** The sea zones next to `place`: a zone's sea neighbours, or the zones a port's province touches. */
function zonesFrom(rules: GameRules, place: string): readonly string[] {
  const sea = seaOf(rules, place)
  if (sea) return sea.neighbors
  return rules.provinces.find((p) => p.key === place)?.seaZones ?? []
}

/**
 * The fewest-zones path from `from` to the first place `isGoal` accepts, ties in map order; a goal may be a
 * zone or a port next to one (`ports` lists the ports a zone offers). Deep zones are skipped unless `deep`.
 */
function search(
  rules: GameRules,
  from: string,
  deep: boolean,
  isGoal: (place: string) => boolean,
  ports: (zone: string) => readonly string[],
): string[] | null {
  if (isGoal(from)) return []
  // A port the starting zone touches is one step away.
  if (seaOf(rules, from)) {
    const port = ports(from).find(isGoal)
    if (port !== undefined) return [port]
  }
  const back = new Map<string, string>([[from, '']])
  const queue = [from]
  const pathTo = (place: string) => {
    const path: string[] = []
    for (let at = place; at !== from; at = back.get(at)!) path.unshift(at)
    return path
  }
  while (queue.length > 0) {
    const here = queue.shift()!
    for (const zone of zonesFrom(rules, here)) {
      if (back.has(zone)) continue
      const sea = seaOf(rules, zone)
      if (!sea || (!deep && sea.kind === 'deep')) continue
      back.set(zone, here)
      if (isGoal(zone)) return pathTo(zone)
      for (const port of ports(zone)) {
        if (!back.has(port) && isGoal(port)) {
          back.set(port, zone)
          return pathTo(port)
        }
      }
      queue.push(zone)
    }
  }
  return null
}

/**
 * The places the fleet enters, next first, from where it is to `to`: a sea zone, or a port it may dock in;
 * or why it can't go: a galley kept off the deep sea, no sea path at all, or no port it may dock in there.
 */
export function findSeaPath(
  state: GameState,
  rules: GameRules,
  fleet: Fleet,
  to: string,
): { path: string[] } | { refusal: 'noSeaPath' | 'deepSea' | 'cantDock' } {
  const toSea = seaOf(rules, to) !== undefined
  if (!toSea && !mayDock(state, rules, fleet.country, to)) return { refusal: 'cantDock' }
  const ports = (zone: string) => seaOf(rules, zone)?.touches ?? []
  const goal = (place: string) => place === to
  const deep = canSailDeep(rules, fleet)
  const path = search(rules, fleet.place, deep, goal, ports)
  if (path) return { path }
  if (!deep && search(rules, fleet.place, true, goal, ports)) return { refusal: 'deepSea' }
  return { refusal: 'noSeaPath' }
}

/** The friendly port fewest zones away (ties in map order) and the path to it; null when none is reachable. */
export function nearestFriendlyPort(
  state: GameState,
  rules: GameRules,
  fleet: Fleet,
): { port: string; path: string[] } | null {
  const friendly = (place: string) =>
    seaOf(rules, place) === undefined &&
    hasBuilding(state, rules, place, 'militaryPort') &&
    mayDock(state, rules, fleet.country, place)
  if (fleet.docked && friendly(fleet.place)) return { port: fleet.place, path: [] }
  const ports = (zone: string) => seaOf(rules, zone)?.touches ?? []
  const path = search(rules, fleet.place, canSailDeep(rules, fleet), friendly, ports)
  return path && path.length > 0 ? { port: path[path.length - 1]!, path } : null
}

/** `country`'s provinces with a trading port, in map order. */
function tradingPorts(state: GameState, rules: GameRules, country: string): string[] {
  return ownedBy(state, rules, country)
    .filter((p) => hasBuilding(state, rules, p.key, 'port'))
    .map((p) => p.key)
}

/**
 * The zones a sea route between `owner` and `partner` sails, fewest first (ties in map order), and the trading port
 * provinces at its ends; null when the route doesn't go by sea. `to` is the partner's port, or, `overland`, the
 * nearest friendly port its goods land at to go on over land.
 */
export function seaRouteZones(
  state: GameState,
  rules: GameRules,
  owner: string,
  partner: string,
): { from: string; zones: string[]; to: string; overland: boolean } | null {
  if (routePath(state, rules, owner, partner) !== 'sea') return null
  const fromPorts = tradingPorts(state, rules, owner)
  const landings = landingPorts(state, rules, owner, partner)
  if (landings.length === 0) {
    const sea = sail(rules, fromPorts, tradingPorts(state, rules, partner))
    return sea && { ...sea, overland: false }
  }
  let nearest: ReturnType<typeof sail> = null
  for (const port of landings) {
    const sea = sail(rules, fromPorts, [port])
    if (sea && (nearest === null || sea.zones.length < nearest.zones.length)) nearest = sea
  }
  return nearest && { ...nearest, overland: true }
}

/** The fewest zones from one of `fromPorts` to one of `toPorts` (ties in map order), and the ports at the ends. */
function sail(
  rules: GameRules,
  fromPorts: readonly string[],
  toPorts: readonly string[],
): { from: string; zones: string[]; to: string } | null {
  const order = new Map(rules.seas.map((z, i) => [z.key, i]))
  const zonesOf = (ports: readonly string[]) =>
    [...new Set(ports.flatMap((p) => rules.provinces.find((q) => q.key === p)?.seaZones ?? []))]
      .filter((z) => order.has(z))
      .sort((a, b) => order.get(a)! - order.get(b)!)
  const goals = new Set(zonesOf(toPorts))
  const back = new Map<string, string | null>()
  const queue: string[] = []
  for (const zone of zonesOf(fromPorts)) {
    back.set(zone, null)
    queue.push(zone)
  }
  while (queue.length > 0) {
    const here = queue.shift()!
    if (goals.has(here)) {
      const zones: string[] = []
      for (let at: string | null = here; at !== null; at = back.get(at)!) zones.unshift(at)
      const touches = (zone: string) => seaOf(rules, zone)?.touches ?? []
      const from = fromPorts.find((p) => touches(zones[0]!).includes(p))!
      const to = toPorts.find((p) => touches(here).includes(p))!
      return { from, zones, to }
    }
    for (const next of seaOf(rules, here)?.neighbors ?? []) {
      if (back.has(next)) continue
      back.set(next, here)
      queue.push(next)
    }
  }
  return null
}

/**
 * The zones `route`'s goods sail, each once: none by land or at home; a middleman's from its seller's port home, then
 * on to its buyer's.
 */
export function routeZones(state: GameState, rules: GameRules, route: Route): readonly string[] {
  const out = routeEnds(route).map(
    (end) => seaRouteZones(state, rules, route.owner, end)?.zones ?? [],
  )
  if (route.kind !== 'middleman') return out.flat()
  return [...new Set([...out[0]!].reverse().concat(out[1]!))]
}
