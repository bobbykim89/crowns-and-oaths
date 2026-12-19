import { mul, ratio, fixed, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy, provinceWeight } from './ownership'
import { peaceDemand } from './ai-war'
import {
  leaderOf,
  makePeace,
  otherSideOf,
  pointsFor,
  separatePeace,
  type PeaceOffer,
} from './peace'
import { notify } from './succession'
import { withFatigueModifiers } from './war-fatigue'
import { sideIn, warById, warsOf, withWar, type War } from './war'

// War support: each country's will to fight, one value for all its wars. It wears down on each 1st at war (with
// time, casualties and occupied land, less while winning) and with battles lost. When its last war ends it is
// full again, and what it lost becomes war fatigue (see war-fatigue.ts).

/** One 1st's change to a country's support, by cause (Fixed points; losses negative). */
export interface SupportChange {
  time: Fixed
  casualties: Fixed
  occupation: Fixed
  battles: Fixed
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
  /** War fatigue (Fixed, 0 to 100): what its last wars cost it, fading each 1st. */
  fatigue: Fixed
}

/** A country's support on the first day: full, nothing lost or fought yet. */
export function startingSupport(rules: GameRules): WarSupport {
  return {
    value: rules.military.war.support.start,
    lostMark: 0,
    won: 0,
    lost: 0,
    last: null,
    fatigue: 0,
  }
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
  const none: SupportChange = { time: 0, casualties: 0, occupation: 0, battles: 0 }
  const wars = warsOf(state, country)
  if (wars.length === 0) return none
  const lost = Math.max(0, soldiersLost(state, country) - here.lostMark)
  const manpower = Math.max(1, state.countries[country]!.manpower)
  // At most all of it: a country with no manpower that lost a whole army loses 100%, not 257,001%.
  const casualtyPercent = Math.min(ratio(lost, fixed(manpower)) * 100, fixed(100))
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

/** The war whose enemy capitulated to the player, who must now send terms; null for none. */
export function owedPeace(state: GameState): War | null {
  const player = state.player
  if (player === null) return null
  return (
    state.war.wars.find(
      (w) => w.capitulated !== undefined && leaderOf(w, otherSideOf(w.capitulated)) === player,
    ) ?? null
  )
}

const spent = (state: GameState, country: string) =>
  (state.countries[country]?.support.value ?? 1) <= 0

/**
 * Each war in turn, as its countries' support stands: both leaders spent end it in white peace; one spent
 * capitulates, so the other leader makes peace as if at 100 points (an AI at once with its demand, the player
 * when they send their terms); then each other country spent leaves by separate peace, the player told.
 */
function resolveCapitulations(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const { id } of state.war.wars) {
    let war = warById(s, id)
    if (!war) continue
    const white: PeaceOffer = { war: id, provinces: [], terms: [] }
    const attackerSpent = spent(s, war.attacker)
    const defenderSpent = spent(s, war.defender)
    if (attackerSpent && defenderSpent) {
      s = makePeace(s, rules, war.attacker, white)
      continue
    }
    if ((attackerSpent || defenderSpent) && war.capitulated === undefined) {
      const loser = attackerSpent ? 'attackers' : 'defenders'
      const winner = leaderOf(war, otherSideOf(loser))
      // A refused offer's wait no longer holds: the beaten side takes the terms.
      war = { ...war, capitulated: loser, offerAfter: {} }
      s = withWar(s, war)
      if (winner === s.player) continue
      s = makePeace(s, rules, winner, peaceDemand(s, rules, winner, war) ?? white)
      continue
    }
    for (const country of [...war.sides.attackers, ...war.sides.defenders]) {
      const now = warById(s, id)
      if (!now || country === now.attacker || country === now.defender) continue
      if (!spent(s, country) || sideIn(now, country) === null) continue
      const side = sideIn(now, country)!
      s = separatePeace(s, rules, country, id)
      if (country === s.player) {
        s = notify(s, {
          notice: 'peace',
          country,
          with: leaderOf(now, otherSideOf(side)),
          provinces: [],
          terms: [],
          capitulated: 'us',
        })
      }
    }
  }
  return s
}

/**
 * The 1st's support: each country's change worked out from the same state, then applied (0 to `start`), its
 * battle counts cleared, its casualty mark moved to the tally, the change kept as `last`, and its war fatigue
 * faded by `fade` with its modifiers to match. Then each war where a side's support is spent is settled.
 */
export function supportMonth(state: GameState, rules: GameRules): GameState {
  const { start, fatigue } = rules.military.war.support
  const changes = rules.countries.map((c) => [c, supportChangeOf(state, rules, c)] as const)
  let s = state
  for (const [c, change] of changes) {
    const sum = change.time + change.casualties + change.occupation + change.battles
    s = withSupport(s, c, (w) => ({
      value: Math.max(0, Math.min(start, w.value + sum)),
      lostMark: soldiersLost(state, c),
      won: 0,
      lost: 0,
      last: change,
      fatigue: Math.max(0, w.fatigue - fatigue.fade),
    }))
    const here = s.countries[c]
    if (here && (here.support.fatigue > 0 || state.countries[c]!.support.fatigue > 0)) {
      s = {
        ...s,
        countries: { ...s.countries, [c]: withFatigueModifiers(here, rules, s.day) },
      }
    }
  }
  return resolveCapitulations(s, rules)
}
