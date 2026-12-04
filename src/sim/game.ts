import { fromDayNumber, toDayNumber, type Calendar, type GameDate } from './calendar'
import { seedDice, type DiceState } from './dice'
import type {
  BuildingRules,
  EconomyRules,
  InfrastructureRules,
  ProvinceRules,
} from './economy-rules'
import {
  startingCountries,
  startingProvinces,
  type CountryState,
  type ProvinceState,
} from './economy-state'
import type { Fixed } from './fixed'
import { rollHarvests } from './month'

/** The game data the rules need. Passed in, never imported, so tests can hand in small rules. */
export interface GameRules {
  calendar: Calendar
  startDate: GameDate
  /** Land provinces only, in map order. Sea zones and wasteland take no part in the economy. */
  provinces: readonly ProvinceRules[]
  /** Country IDs in file order: the order countries are processed in. */
  countries: readonly string[]
  /** Farming modifier of each terrain and feature, as a ratio: hills -15% is -150_000. */
  farming: Readonly<Record<string, Fixed>>
  economy: EconomyRules
  buildings: readonly BuildingRules[]
  infrastructure: InfrastructureRules
  /** The scenario's starting provinces. Infrastructure absent from the list is 1. */
  start: {
    population: Readonly<Record<string, number>>
    infrastructure: Readonly<Record<string, number>>
    buildings: Readonly<Record<string, readonly string[]>>
  }
}

/** Everything about a game in progress, as plain data: it can be copied, compared and saved. */
export interface GameState {
  /** Today, as days since 1 January of year 1. */
  day: number
  dice: DiceState
  /** Every land province, by its text ID. */
  provinces: Readonly<Record<string, ProvinceState>>
  /** Every country, by its ID. */
  countries: Readonly<Record<string, CountryState>>
}

/** A game on the scenario's start date, with its first year's harvest rolled. */
export function newGame(rules: GameRules, seed: number): GameState {
  const provinces = startingProvinces(rules)
  const state: GameState = {
    day: toDayNumber(rules.calendar, rules.startDate),
    dice: seedDice(seed),
    provinces,
    countries: startingCountries({ provinces }, rules),
  }
  return rollHarvests(state, rules)
}

/** The game one day later. Never changes `state`. */
export function advanceDay(state: GameState, rules: GameRules): GameState {
  void rules // later systems read it: the economy daily, monthly totals on the first of the month, …
  return { ...state, day: state.day + 1 }
}

export function currentDate(state: GameState, rules: GameRules): GameDate {
  return fromDayNumber(rules.calendar, state.day)
}
