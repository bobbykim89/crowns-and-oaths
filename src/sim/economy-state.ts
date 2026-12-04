import type { StockId } from './economy-rules'
import { ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'

// What the economy keeps in the game state: each land province's people and buildings, and each country's
// stocks, harvest and monthly record. All plain data.

/** A month of one country's economy, line by line. Losses are negative, so a stock's lines add up. */
export interface Ledger {
  /** Upkeep is what buildings cost to keep, construction what commands paid (both ≤ 0). */
  gold: { tax: Fixed; corruption: Fixed; upkeep: Fixed; construction: Fixed }
  food: { farming: Fixed; eaten: Fixed; spoiled: Fixed }
  minerals: { mined: Fixed; workshops: Fixed }
  goods: { made: Fixed; workshops: Fixed; construction: Fixed }
  equipment: { workshops: Fixed }
  /** Not stock changes: food demand that wasn't met, and luxuries made and wanted. */
  foodUnmet: Fixed
  luxuriesMade: Fixed
  luxuriesWanted: Fixed
}

export function emptyLedger(): Ledger {
  return {
    gold: { tax: 0, corruption: 0, upkeep: 0, construction: 0 },
    food: { farming: 0, eaten: 0, spoiled: 0 },
    minerals: { mined: 0, workshops: 0 },
    goods: { made: 0, workshops: 0, construction: 0 },
    equipment: { workshops: 0 },
    foodUnmet: 0,
    luxuriesMade: 0,
    luxuriesWanted: 0,
  }
}

/** A stock's change over a ledger: the sum of its lines. */
export function ledgerChange(ledger: Ledger, stock: StockId): Fixed {
  return Object.values(ledger[stock]).reduce((sum: number, v: number) => sum + v, 0)
}

/** Last month's population change in a province. */
export interface PopulationChange {
  grew: number
  movedAway: number
  movedIn: number
  died: number
}

/** What a province is building: a building, or its next infrastructure level. Progress runs 0 to ONE. */
export type Construction =
  | { kind: 'building'; building: string; progress: Fixed }
  | { kind: 'infrastructure'; progress: Fixed }

export interface ProvinceState {
  population: number
  infrastructure: number
  buildings: readonly string[]
  /** This month so far: what its own farming made and what its people ate. */
  foodMade: Fixed
  foodEaten: Fixed
  /** Null until a month has ended. */
  lastChange: PopulationChange | null
  /** One construction at a time; null when nothing is being built. */
  construction: Construction | null
}

export interface CountryState {
  stock: Readonly<Record<StockId, Fixed>>
  /** A harvest ID, rolled each 1 January. */
  harvest: string
  /** This month so far. */
  month: Ledger
  /** Null until the first month ends. */
  lastMonth: Ledger | null
  /** The share of workshop demand met on the last day; ONE at the start. */
  workshopShare: Fixed
}

/** One province's daily food demand. */
export function eatenBy(population: number, rules: GameRules): Fixed {
  return roundDiv(population * ONE, rules.economy.food.eatenPerPopulation)
}

/** One country's daily food demand: what all its provinces' people eat. */
export function foodDemand(state: GameState, rules: GameRules, country: string): Fixed {
  let total = 0
  for (const p of rules.provinces) {
    if (p.owner === country) total += eatenBy(state.provinces[p.key]!.population, rules)
  }
  return total
}

/** Every land province as the scenario starts it. */
export function startingProvinces(rules: GameRules): Record<string, ProvinceState> {
  return Object.fromEntries(
    rules.provinces.map((p) => [
      p.key,
      {
        population: rules.start.population[p.key] ?? 0,
        infrastructure: rules.start.infrastructure[p.key] ?? 1,
        buildings: rules.start.buildings[p.key] ?? [],
        foodMade: 0,
        foodEaten: 0,
        lastChange: null,
        construction: null,
      },
    ]),
  )
}

/** Every country's starting stocks, with `foodDays` of its demand in store. The harvest is rolled later. */
export function startingCountries(
  state: Pick<GameState, 'provinces'>,
  rules: GameRules,
): Record<string, CountryState> {
  const { start } = rules.economy
  return Object.fromEntries(
    rules.countries.map((id) => [
      id,
      {
        stock: {
          gold: start.gold,
          food: foodDemand(state as GameState, rules, id) * start.foodDays,
          minerals: start.minerals,
          equipment: start.equipment,
          goods: start.goods,
        },
        harvest: rules.economy.harvests[0]!.id,
        month: emptyLedger(),
        lastMonth: null,
        workshopShare: ONE,
      },
    ]),
  )
}
