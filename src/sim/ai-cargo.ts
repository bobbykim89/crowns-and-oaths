import type { Command } from './commands'
import { expensesOf } from './economy-state'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { cargoNeed, cargoOf, cargoOnOrder, hasBuilding, movingSeaRoutes } from './navy'
import { lockedProblem, orderCost, portProblem } from './navy-commands'
import { shipOf } from './navy-rules'
import { pirateZones } from './pirates'

// The AI's cargo ships: what they'd cost, whether it can build one, and those its sea routes still need. It doesn't
// import `ai-economy.ts`, which values merchant buildings by routes, and routes by their ships.

/** The ship an AI builds to carry its trade. */
const CARGO_SHIP = 'caravel'

/** What one cargo ship costs `country`. */
export const cargoShipCost = (rules: GameRules, country: string) =>
  orderCost(rules, country, CARGO_SHIP, false)

/** The first shipyard in map order `country` can use; null with none. */
function cargoYard(state: GameState, rules: GameRules, country: string): string | null {
  if (lockedProblem(state, rules, country, CARGO_SHIP) !== null) return null
  const yard = rules.provinces.find(
    (p) =>
      state.provinces[p.key]?.owner === country &&
      hasBuilding(state, rules, p.key, 'shipyard') &&
      portProblem(state, country, p.key) === null,
  )
  return yard?.key ?? null
}

/** The cargo ships `country` can pay for now, `spending` gold first, keeping a month of its expenses. */
function affordable(state: GameState, rules: GameRules, country: string, spending = 0): number {
  const here = state.countries[country]
  if (!here) return 0
  const cost = cargoShipCost(rules, country)
  const gold = here.stock.gold - spending - expensesOf(state, country)
  const by = (stock: Fixed, each: Fixed) => (each <= 0 ? Infinity : Math.floor(stock / each))
  return Math.max(0, Math.min(by(gold, cost.gold), by(here.stock.goods, cost.goods)))
}

/** Whether `country` could order a cargo ship now, `spending` gold on something else first. */
export const canBuildCargo = (
  state: GameState,
  rules: GameRules,
  country: string,
  spending: Fixed = 0,
): boolean =>
  affordable(state, rules, country, spending) > 0 && cargoYard(state, rules, country) !== null

/**
 * The cargo ships `country`'s routes need beyond those it has and is building, at the first shipyard it can use, each
 * leaving it a month of its expenses in gold. No more than `shipsAtOnce` on order: a yard builds one at a time, and
 * they are paid for at once. None while pirates sail on its routes, who would sink them.
 */
export function cargoMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const short =
    cargoNeed(state, rules, country) -
    cargoOf(state, rules, country) -
    cargoOnOrder(state, rules, country)
  if (short <= 0) return []
  const ordered = state.navy.orders.filter((o) => o.country === country && !o.replacement).length
  const count = Math.min(
    Math.ceil(short / shipOf(rules, CARGO_SHIP).cargo),
    rules.ai.economy.shipsAtOnce - ordered,
    affordable(state, rules, country),
  )
  if (count <= 0) return []
  const province = cargoYard(state, rules, country)
  if (province === null) return []
  const pirates = pirateZones(state)
  const lanes = pirates.size === 0 ? [] : movingSeaRoutes(state, rules, country)
  if (lanes.some(({ zones }) => zones.some((z) => pirates.has(z)))) return []
  return Array.from({ length: count }, () => ({ type: 'buildShip', province, ship: CARGO_SHIP }))
}
