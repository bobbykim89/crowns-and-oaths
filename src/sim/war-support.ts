import { mul, ratio, fixed, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy, provinceWeight } from './ownership'
import { pointsFor } from './peace'
import { sideIn, warsOf } from './war'

// War support: each country's will to fight, one value for all its wars. It wears down on each 1st at war (with
// time, casualties and occupied land, less while winning) and with battles lost, and recovers at peace.

/** One 1st's change to a country's support, by cause (Fixed points; losses negative). */
export interface SupportChange {
  time: Fixed
  casualties: Fixed
  occupation: Fixed
  battles: Fixed
  peace: Fixed
}

export interface WarSupport {
  value: Fixed
  /** The campaign tally's soldiers lost (in battle and outside it) on the last 1st. */
  lostMark: Fixed
  /** War battles won and lost since the last 1st. */
  won: number
  lost: number
  /** The last 1st's change by cause; null before the first 1st. */
  last: SupportChange | null
}

/** A country's support on the first day: full, nothing lost or fought yet. */
export function startingSupport(rules: GameRules): WarSupport {
  return { value: rules.military.war.support.start, lostMark: 0, won: 0, lost: 0, last: null }
}

/** Soldiers `country` has lost by the campaign tally, in battle and outside it; 0 without a record. */
function soldiersLost(state: GameState, country: string): Fixed {
  const record = state.records[country]
  return record ? record.soldiers.lostInBattle + record.soldiers.lostOutside : 0
}

/** `country`'s support edited; unchanged for an unknown country. */
function withSupport(
  state: GameState,
  country: string,
  edit: (support: WarSupport) => WarSupport,
): GameState {
  const here = state.countries[country]
  if (!here) return state
  return {
    ...state,
    countries: { ...state.countries, [country]: { ...here, support: edit(here.support) } },
  }
}

/** A war battle over: each of `winners` won it and each of `losers` lost it, once each however often named. */
export function recordWarBattle(
  state: GameState,
  winners: readonly string[],
  losers: readonly string[],
): GameState {
  let s = state
  for (const c of new Set(winners)) s = withSupport(s, c, (w) => ({ ...w, won: w.won + 1 }))
  for (const c of new Set(losers)) s = withSupport(s, c, (w) => ({ ...w, lost: w.lost + 1 }))
  return s
}

/** The share of `country`'s own war weight its enemies in any war hold, in Fixed percent (0..100). */
function occupiedPercent(state: GameState, rules: GameRules, country: string): Fixed {
  const wars = warsOf(state, country)
  let total = 0
  let held = 0
  for (const p of ownedBy(state, rules, country)) {
    const weight = provinceWeight(state, rules, p.key)
    total += weight
    const occupier = state.provinces[p.key]?.occupier
    if (occupier == null) continue
    const enemy = wars.some((w) => {
      const theirs = sideIn(w, occupier)
      return theirs !== null && theirs !== sideIn(w, country)
    })
    if (enemy) held += weight
  }
  return total === 0 ? 0 : ratio(held, total) * 100
}

/** What the next 1st does to `country`'s support, by cause, before clamping. */
export function supportChangeOf(
  state: GameState,
  rules: GameRules,
  country: string,
): SupportChange {
  const rule = rules.military.war.support
  const here = state.countries[country]!.support
  const none: SupportChange = { time: 0, casualties: 0, occupation: 0, battles: 0, peace: 0 }
  const wars = warsOf(state, country)
  if (wars.length === 0) {
    return { ...none, peace: Math.max(0, Math.min(rule.peaceRecovery, rule.start - here.value)) }
  }
  const lost = Math.max(0, soldiersLost(state, country) - here.lostMark)
  const manpower = Math.max(1, state.countries[country]!.manpower)
  const casualtyPercent = ratio(lost, fixed(manpower)) * 100
  const casualties = mul(casualtyPercent, rule.casualtyLossPerPercent)
  const share = occupiedPercent(state, rules, country)
  const below = Math.min(share, rule.occupationDoubleAbove)
  const above = Math.max(0, share - rule.occupationDoubleAbove)
  const occupation =
    mul(below, rule.occupationLossPerPercent) + 2 * mul(above, rule.occupationLossPerPercent)
  const winning = wars.every(
    (w) => pointsFor(state, rules, w, sideIn(w, country)!) >= rule.winningAt,
  )
  const kept = (loss: Fixed) => (winning ? mul(loss, rule.winningLoss) : loss)
  return {
    ...none,
    // 0 − x, so a loss of nothing is 0, never −0.
    time: 0 - kept(rule.timeLoss),
    casualties: 0 - kept(casualties),
    occupation: 0 - kept(occupation),
    battles: rule.battle * (here.won - here.lost),
  }
}

/**
 * The 1st's support: each country's change worked out from the same state, then applied (0 to `start`), its
 * battle counts cleared, its casualty mark moved to the tally, and the change kept as `last`.
 */
export function supportMonth(state: GameState, rules: GameRules): GameState {
  const { start } = rules.military.war.support
  const changes = rules.countries.map((c) => [c, supportChangeOf(state, rules, c)] as const)
  let s = state
  for (const [c, change] of changes) {
    const sum = change.time + change.casualties + change.occupation + change.battles + change.peace
    s = withSupport(s, c, (w) => ({
      value: Math.max(0, Math.min(start, w.value + sum)),
      lostMark: soldiersLost(state, c),
      won: 0,
      lost: 0,
      last: change,
    }))
  }
  return s
}
