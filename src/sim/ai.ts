import { regimentStrength } from './ai-strength'
import { armyDue, armyOrder, recruitMoves } from './ai-armies'
import { peaceMoves, warMoves } from './ai-war'
import { profileOf } from './ai-rules'
import { fromDayNumber } from './calendar'
import { applyCommand, type Command } from './commands'
import { isDormant } from './faction-rules'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'

// The AI's turn: each AI country thinks once a month on its own day (crisis first, then its goals), issuing
// commands through `applyCommand` like the player; a refused command is skipped.

/** The countries the AI plays: those holding land, but the player and the sleeping. */
export function aiCountries(state: GameState, rules: GameRules): readonly string[] {
  return rules.countries.filter(
    (c) =>
      c !== state.player &&
      state.countries[c] !== undefined &&
      !isDormant(state, rules, c) &&
      ownedBy(state, rules, c).length > 0,
  )
}

/** Whether `country` thinks today: on the day of the month its place in the country list, mod 28, + 1. */
export function thinksToday(state: GameState, rules: GameRules, country: string): boolean {
  const index = rules.countries.indexOf(country)
  return index >= 0 && fromDayNumber(rules.calendar, state.day).day === (index % 28) + 1
}

/** `command` applied for `country` if allowed; otherwise `state` unchanged. */
function tryCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Command,
): { state: GameState; ok: boolean } {
  const result = applyCommand(state, rules, country, command)
  return result.ok ? { state: result.state, ok: true } : { state, ok: false }
}

/**
 * The crisis a think handles first, as one command or null. In debt: a mercenary regiment disbanded, else its
 * weakest regiment (one a think, so the upkeep falls a month at a time).
 */
function crisisCommand(state: GameState, rules: GameRules, country: string): Command | null {
  if (state.countries[country]!.stock.gold >= 0) return null
  const regiments = Object.values(state.military.armies)
    .filter((a) => a.country === country)
    .flatMap((a) => a.regiments)
  const mercenary = regiments.find((r) => r.mercenary !== null)
  const weakest = regiments.reduce<(typeof regiments)[number] | null>(
    (low, r) =>
      low === null || regimentStrength(rules, r) < regimentStrength(rules, low) ? r : low,
    null,
  )
  const chosen = mercenary ?? weakest
  return chosen ? { type: 'disbandRegiment', regiment: chosen.id } : null
}

/** What a think may issue, in order: each step names its commands for the state as it stands. */
type Step = (state: GameState, rules: GameRules, country: string) => readonly Command[]

const one =
  (step: (state: GameState, rules: GameRules, country: string) => Command | null): Step =>
  (state, rules, country) => {
    const command = step(state, rules, country)
    return command === null ? [] : [command]
  }

const STEPS: readonly Step[] = [one(crisisCommand), peaceMoves, warMoves, recruitMoves]

/** One think of `country`: the crisis first, then its goals, at most `actionsPerMonth` commands issued. */
export function think(state: GameState, rules: GameRules, country: string): GameState {
  let s = state
  let left = profileOf(rules, country).actionsPerMonth
  for (const step of STEPS) {
    for (const command of step(s, rules, country)) {
      if (left <= 0) return s
      const done = tryCommand(s, rules, country, command)
      s = done.state
      if (done.ok) left--
    }
  }
  return s
}

/** Each of `country`'s armies due today takes its order. */
function moveArmies(state: GameState, rules: GameRules, country: string): GameState {
  let s = state
  for (const id of Object.keys(state.military.armies)) {
    const army = s.military.armies[id]
    if (army?.country !== country || !armyDue(s, rules, army)) continue
    const order = armyOrder(s, rules, army)
    if (order !== null) s = tryCommand(s, rules, country, order).state
  }
  return s
}

/** The AI's day: nothing while it is off; each country whose day it is thinks, then its due armies move. */
export function aiDay(state: GameState, rules: GameRules): GameState {
  if (!state.ai) return state
  let s = state
  for (const country of aiCountries(state, rules)) {
    if (thinksToday(s, rules, country)) s = think(s, rules, country)
    s = moveArmies(s, rules, country)
  }
  return s
}
