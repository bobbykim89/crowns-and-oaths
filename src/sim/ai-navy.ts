import { admiralSalary } from './admirals'
import { incomeOf } from './ai-armies'
import { expensesOf } from './economy-state'
import { profileOf } from './ai-rules'
import { commandRefusal, type Command } from './commands'
import { mul, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  fleetsOf,
  hasBuilding,
  inNavalBattle,
  mayDock,
  portCapacity,
  portWarships,
  warshipGold,
  type Fleet,
} from './navy'
import { costProblem, lockedProblem, orderCost, portProblem } from './navy-commands'
import { shipOf, SHIP_TYPES, type ShipType } from './navy-rules'
import { hasUnlock } from './research'
import { nearestFriendlyPort } from './sea-paths'

// The AI's navy: a budget (its profile's share of income) its warships and admirals stay within, the ships it
// builds through its home port's replacement targets, its admirals, and the crisis that sheds warships.

/** What `country` may spend on its navy a month: its profile's navy share of last month's income. */
export function navyBudget(state: GameState, rules: GameRules, country: string): Fixed {
  return mul(profileOf(state, rules, country).navyShare, incomeOf(state, country))
}

/**
 * A month of `country`'s navy: the gold of its warships (in fleets, refitting, and on order as warships) and
 * its admirals' salaries.
 */
export function navySpending(state: GameState, rules: GameRules, country: string): Fixed {
  let total = 0
  for (const fleet of fleetsOf(state, country)) {
    for (const ship of fleet.ships) total += warshipGold(state, rules, country, ship.type)
  }
  for (const refit of state.navy.refits) {
    if (refit.country === country) total += warshipGold(state, rules, country, refit.type)
  }
  for (const order of state.navy.orders) {
    if (order.country !== country || !(order.replacement || order.type === 'galley')) continue
    total += warshipGold(state, rules, country, order.type)
  }
  for (const admiral of state.navy.admirals[country] ?? []) total += admiralSalary(rules, admiral)
  return total
}

/**
 * `country`'s home port: of the military ports it holds and may use, with a shipyard, the one most of its
 * warships call home, the first in map order on a tie; null when it has none.
 */
export function homePort(state: GameState, rules: GameRules, country: string): string | null {
  let best: string | null = null
  let most = -1
  for (const p of rules.provinces) {
    if (state.provinces[p.key]?.owner !== country) continue
    if (!hasBuilding(state, rules, p.key, 'militaryPort')) continue
    if (!hasBuilding(state, rules, p.key, 'shipyard')) continue
    if (portProblem(state, country, p.key) !== null) continue
    const count = portWarships(state, p.key)
    if (count > most) {
      best = p.key
      most = count
    }
  }
  return best
}

/**
 * The home port's lost half rebuilt: with no home port, in the first province `country` owns that holds a shipyard or a
 * military port but not the other, the building that gives the one missing, whenever it may build there.
 */
export function portMove(state: GameState, rules: GameRules, country: string): Command | null {
  if (homePort(state, rules, country) !== null) return null
  const giving = (effect: 'shipyard' | 'militaryPort') =>
    rules.buildings.filter((b) => b.effects[effect] === true).map((b) => b.id)
  const shipyards = giving('shipyard')
  const militaryPorts = giving('militaryPort')
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (here?.owner !== country) continue
    const yard = here.buildings.some((id) => shipyards.includes(id))
    const military = here.buildings.some((id) => militaryPorts.includes(id))
    if (yard === military) continue
    const building = (yard ? militaryPorts : shipyards)[0]
    if (building === undefined) continue
    const command: Command = { type: 'build', province: p.key, building }
    // Its gold and goods for the cost are enough, past its reserve: its navy is idle without the port.
    if (commandRefusal(state, rules, country, command) === null) return command
  }
  return null
}

const targetOf = (state: GameState, port: string, type: ShipType) =>
  state.navy.targets[port]?.[type] ?? 0

/**
 * Whether `country`'s navy is in crisis: spending over its budget while its gold is below 0 or can't carry
 * `reserveMonths` of that spending.
 */
export function navyShort(state: GameState, rules: GameRules, country: string): boolean {
  const spending = navySpending(state, rules, country)
  if (spending <= navyBudget(state, rules, country)) return false
  const gold = state.countries[country]?.stock.gold ?? 0
  return gold < 0 || gold < spending * rules.ai.reserveMonths
}

/**
 * The navy setting: at its home port, each type's target raised to the warships calling it home, so losses are
 * replaced. Nothing while its navy is in crisis.
 */
export function navySettingMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const port = homePort(state, rules, country)
  if (port === null || navyShort(state, rules, country)) return []
  const moves: Command[] = []
  for (const type of SHIP_TYPES) {
    const have = portWarships(state, port, type)
    if (have > targetOf(state, port, type)) {
      moves.push({ type: 'setShipTarget', port, ship: type, count: have })
    }
  }
  return moves
}

/**
 * One more warship at the home port, by raising its target: a heavy ship (a galleon once researched, else a
 * carrack) while it keeps a caravel per carrack and galleon, else a caravel. Only with every target met, room in the port, the ship's upkeep within the budget, and gold
 * for `reserveMonths` of expenses plus the order.
 */
export function shipMove(state: GameState, rules: GameRules, country: string): Command | null {
  const port = homePort(state, rules, country)
  if (port === null) return null
  // A target it can't build (taken with the port, before its research) never fills, so it doesn't wait on one.
  const unmet = (t: ShipType) =>
    portWarships(state, port, t) < targetOf(state, port, t) &&
    lockedProblem(state, rules, country, t) === null
  if (SHIP_TYPES.some(unmet)) return null
  const caravels = targetOf(state, port, 'caravel')
  const heavies = targetOf(state, port, 'carrack') + targetOf(state, port, 'galleon')
  const heavy: ShipType = hasUnlock(state, country, 'ship.galleon') ? 'galleon' : 'carrack'
  const type: ShipType = caravels >= heavies + 1 ? heavy : 'caravel'
  const total = SHIP_TYPES.reduce((sum, t) => sum + targetOf(state, port, t), 0)
  if (total >= portCapacity(state, rules, country, port)) return null
  const upkeep = navySpending(state, rules, country) + warshipGold(state, rules, country, type)
  if (upkeep > navyBudget(state, rules, country)) return null
  const cost = orderCost(rules, country, type, true)
  if (costProblem(state, country, cost) !== null) return null
  const gold = state.countries[country]!.stock.gold
  if (gold < expensesOf(state, country) * rules.ai.reserveMonths + cost.gold) return null
  const count = targetOf(state, port, type) + 1
  return { type: 'setShipTarget', port, ship: type, count }
}

/** `country`'s fleets not in a naval battle, the most ships first, then by number. */
function byShips(state: GameState, country: string): Fleet[] {
  return fleetsOf(state, country)
    .filter((f) => !inNavalBattle(state, f.id))
    .sort((a, b) => b.ships.length - a.ships.length || a.number - b.number)
}

/**
 * An admiral for its largest fleet without one: an idle hired admiral (the best first), else its best
 * candidate when it leads its largest fleet, the salary keeps spending within the budget and gold covers
 * `reserveMonths` of expenses.
 */
export function admiralMove(state: GameState, rules: GameRules, country: string): Command | null {
  const fleets = byShips(state, country)
  const leaderless = fleets.find((f) => f.admiral === null)
  if (!leaderless) return null
  const leading = new Set(fleetsOf(state, country).map((f) => f.admiral))
  const best = (list: readonly { offense: number; defense: number; id: string }[]) =>
    list.reduce<(typeof list)[number] | null>(
      (top, a) => (top === null || a.offense + a.defense > top.offense + top.defense ? a : top),
      null,
    )
  const idle = best((state.navy.admirals[country] ?? []).filter((a) => !leading.has(a.id)))
  if (idle) return { type: 'assignAdmiral', admiral: idle.id, fleet: leaderless.id }
  if (leaderless.id !== fleets[0]!.id) return null
  const candidate = best(state.navy.admiralCandidates[country] ?? [])
  if (!candidate) return null
  const hired = (state.navy.admiralCandidates[country] ?? []).find((c) => c.id === candidate.id)!
  const salary = admiralSalary(rules, hired)
  if (navySpending(state, rules, country) + salary > navyBudget(state, rules, country)) return null
  const gold = state.countries[country]?.stock.gold ?? 0
  if (gold < expensesOf(state, country) * rules.ai.reserveMonths) return null
  return { type: 'hireAdmiral', candidate: candidate.id }
}

/**
 * The navy crisis (`navyShort`): its ports' targets set to the warships it keeps, admirals leading no fleet
 * dismissed (the costliest first), docked warships shed, the costliest first (a galley scrapped, others back to
 * the merchant fleet), until spending fits the budget; still over, the admirals leading its fleets (the
 * costliest first); then every other fleet not in a battle or retreating
 * sails home to be shed at a later think: to its ships' port, else its home port, else (its port lost) the
 * nearest port it may dock at.
 */
export function navyCrisisMoves(state: GameState, rules: GameRules, country: string): Command[] {
  if (!navyShort(state, rules, country)) return []
  const budget = navyBudget(state, rules, country)
  let spending = navySpending(state, rules, country)
  const leading = new Set(fleetsOf(state, country).map((f) => f.admiral))
  const dismissals: Command[] = []
  const idle = (state.navy.admirals[country] ?? [])
    .filter((a) => !leading.has(a.id))
    .sort((a, b) => admiralSalary(rules, b) - admiralSalary(rules, a))
  for (const a of idle) {
    dismissals.push({ type: 'dismissAdmiral', admiral: a.id })
    spending -= admiralSalary(rules, a)
  }
  const fleets = fleetsOf(state, country)
  const docked = fleets.filter(
    (f) =>
      f.docked &&
      !f.retreating &&
      !inNavalBattle(state, f.id) &&
      mayDock(state, rules, country, f.place),
  )
  const sheddable = docked
    .flatMap((fleet) => fleet.ships.map((ship) => ({ fleet, ship })))
    .map((x, i) => ({ ...x, i, gold: warshipGold(state, rules, country, x.ship.type) }))
    .sort((a, b) => b.gold - a.gold || a.i - b.i)
  const shed: Command[] = []
  const gone = new Map<string, number>()
  const lost = new Map<string, Map<ShipType, number>>()
  for (const { fleet, ship, gold } of sheddable) {
    if (spending <= budget) break
    const cargo = shipOf(rules, ship.type).cargo > 0
    shed.push({ type: cargo ? 'decommissionShip' : 'scrapShip', fleet: fleet.id, ship: ship.id })
    spending -= gold
    gone.set(fleet.id, (gone.get(fleet.id) ?? 0) + 1)
    const byType = lost.get(ship.home) ?? new Map<ShipType, number>()
    byType.set(ship.type, (byType.get(ship.type) ?? 0) + 1)
    lost.set(ship.home, byType)
  }
  const targets: Command[] = []
  for (const [port, set] of Object.entries(state.navy.targets)) {
    if (state.provinces[port]?.owner !== country) continue
    for (const type of SHIP_TYPES) {
      const keep = Math.max(0, portWarships(state, port, type) - (lost.get(port)?.get(type) ?? 0))
      if (set[type] > keep) targets.push({ type: 'setShipTarget', port, ship: type, count: keep })
    }
  }
  // Still over: the admirals leading its fleets go too, the costliest first (not in a battle).
  const leaders: Command[] = []
  const led = fleets
    .filter((f) => f.admiral !== null && !inNavalBattle(state, f.id))
    .flatMap((f) => (state.navy.admirals[country] ?? []).filter((a) => a.id === f.admiral))
    .sort((a, b) => admiralSalary(rules, b) - admiralSalary(rules, a))
  for (const a of led) {
    if (spending <= budget) break
    leaders.push({ type: 'dismissAdmiral', admiral: a.id })
    spending -= admiralSalary(rules, a)
  }
  const home: Command[] = []
  if (spending > budget) {
    for (const fleet of fleets) {
      if ((gone.get(fleet.id) ?? 0) === fleet.ships.length) continue
      if (fleet.docked || fleet.retreating || inNavalBattle(state, fleet.id)) continue
      const own = fleet.ships[0]?.home ?? ''
      const port = mayDock(state, rules, country, own)
        ? own
        : (homePort(state, rules, country) ??
          nearestFriendlyPort(state, rules, fleet)?.port ??
          null)
      if (port !== null) home.push({ type: 'moveFleet', fleet: fleet.id, to: port })
    }
  }
  return [...targets, ...dismissals, ...shed, ...leaders, ...home]
}
