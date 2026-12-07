import { daysInYear, fromDayNumber } from './calendar'
import type { CountryState, Modifier } from './economy-state'
import type { ModifierKind } from './event-rules'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'

// Timed modifiers: changes events and decisions make for some months, each feeding a formula the rules
// already have (stability's target, local stability, tax, farming, corruption).

/** Days in `months`: a twelfth of the year each, rounded (12 months is 365 days, 6 is 183). */
export function monthsToDays(rules: GameRules, months: number): number {
  return Math.round((daysInYear(rules.calendar) * months) / 12)
}

/** The day number of the next 1st after `day`: when the month closes and ended modifiers go. */
export function nextFirst(rules: GameRules, day: number): number {
  const date = fromDayNumber(rules.calendar, day)
  return day + rules.calendar.months[date.month - 1]!.days - date.day + 1
}

/** The country with `modifier` added; one from the same source and province replaces the older. */
export function addModifier(country: CountryState, modifier: Modifier): CountryState {
  const kept = country.modifiers.filter(
    (m) =>
      !(
        m.from === modifier.from &&
        m.source === modifier.source &&
        m.kind === modifier.kind &&
        m.province === modifier.province
      ),
  )
  return { ...country, modifiers: [...kept, modifier] }
}

/**
 * The sum of a kind's amounts: the whole country's (province null), or with a province, that province's own
 * (not the country's).
 */
export function modifierTotal(
  country: CountryState,
  kind: ModifierKind,
  province: string | null,
): Fixed {
  let total = 0
  for (const m of country.modifiers) {
    if (m.kind === kind && m.province === province) total += m.amount
  }
  return total
}

/** On a 1st, every modifier whose end day has come is removed. */
export function expireModifiers(state: GameState, rules: GameRules): GameState {
  if (fromDayNumber(rules.calendar, state.day).day !== 1) return state
  let countries: Record<string, CountryState> | null = null
  for (const id of rules.countries) {
    const here = state.countries[id]!
    if (!here.modifiers.some((m) => m.until <= state.day)) continue
    countries ??= { ...state.countries }
    countries[id] = { ...here, modifiers: here.modifiers.filter((m) => m.until > state.day) }
  }
  return countries ? { ...state, countries } : state
}
