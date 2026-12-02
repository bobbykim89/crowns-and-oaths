import { fromDayNumber, toDayNumber, type Calendar, type GameDate } from './calendar'
import { seedDice, type DiceState } from './dice'

/** The game data the rules need. Passed in, never imported, so tests can hand in small rules. */
export interface GameRules {
  calendar: Calendar
  startDate: GameDate
}

/** Everything about a game in progress, as plain data: it can be copied, compared and saved. */
export interface GameState {
  /** Today, as days since 1 January of year 1. */
  day: number
  dice: DiceState
}

export function newGame(rules: GameRules, seed: number): GameState {
  return { day: toDayNumber(rules.calendar, rules.startDate), dice: seedDice(seed) }
}

/** The game one day later. Never changes `state`. */
export function advanceDay(state: GameState, rules: GameRules): GameState {
  void rules // later systems read it: the economy daily, monthly totals on the first of the month, …
  return { ...state, day: state.day + 1 }
}

export function currentDate(state: GameState, rules: GameRules): GameDate {
  return fromDayNumber(rules.calendar, state.day)
}
