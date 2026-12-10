import { relationOf, wholePoints } from './diplomacy'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { Commander } from './military'
import { monthsToDays } from './modifiers'
import { withCalm } from './war-points'

// War: the claims countries hold and justify, the one war at a time, and the peace terms that run on after
// it. All plain data in `GameState.war`.

export interface Claim {
  country: string
  on: string
  /** The day it lapses. */
  until: number
}

export interface Justification {
  country: string
  on: string
  daysLeft: number
}

export type PeaceTermId = 'reparations' | 'guaranteedTrade' | 'humiliation' | 'returnCaptives'

/** A term that runs on after the peace: `from` (the beaten leader) toward `to` (the player). */
export interface PeaceTerm {
  kind: 'reparations' | 'guaranteedTrade'
  from: string
  to: string
  until: number
}

/** A captured commander or, marked, admiral. */
export type Captive = Commander & { admiral?: true }

export interface War {
  /** The player, who declared it, and the target, who leads the other side. */
  attacker: string
  defender: string
  sides: { attackers: readonly string[]; defenders: readonly string[] }
  since: number
  /** Declared with a claim on the defender: no stability penalty. */
  claimed: boolean
  /** War points from battles, for the attackers (Fixed points). */
  battles: Fixed
  /** The stalemate clock: the war points it counts from, and since when. */
  calm: { points: Fixed; since: number }
  /** The attackers' commanders the defenders hold; `admiral` marks an admiral, freed back to the admirals. */
  captives: readonly Captive[]
}

export interface WarState {
  current: War | null
  claims: readonly Claim[]
  justifying: Justification | null
  terms: readonly PeaceTerm[]
}

export function emptyWar(): WarState {
  return { current: null, claims: [], justifying: null, terms: [] }
}

/** Whether `a` and `b` are on opposite sides of the war. */
export function atWar(state: GameState, a: string, b: string): boolean {
  const war = state.war.current
  if (!war) return false
  const { attackers, defenders } = war.sides
  return (
    (attackers.includes(a) && defenders.includes(b)) ||
    (attackers.includes(b) && defenders.includes(a))
  )
}

/** Which side `country` fights on, or null. */
export function sideOf(state: GameState, country: string): 'attackers' | 'defenders' | null {
  const war = state.war.current
  if (!war) return null
  if (war.sides.attackers.includes(country)) return 'attackers'
  if (war.sides.defenders.includes(country)) return 'defenders'
  return null
}

/** Whether `owner`'s routes to `partner` run whatever the relationship: a guaranteed trade term. */
export function guaranteedTrade(state: GameState, owner: string, partner: string): boolean {
  return state.war.terms.some(
    (t) =>
      t.kind === 'guaranteedTrade' && t.from === partner && t.to === owner && t.until > state.day,
  )
}

/** A standing claim, or a historical one (Muberk on Aidmir while Aidmir owns a Midland province). */
export function hasClaim(state: GameState, rules: GameRules, country: string, on: string): boolean {
  if (state.war.claims.some((c) => c.country === country && c.on === on)) return true
  return rules.start.claims.some(
    (c) =>
      c.country === country &&
      c.on === on &&
      rules.provinces.some((p) => p.region === c.region && state.provinces[p.key]?.owner === on),
  )
}

/** What justifying a claim on `on` costs now: 20 gold + 2 per whole relationship point, and its days (3 months + 1 per 5 points). */
export function claimCost(
  state: GameState,
  rules: GameRules,
  country: string,
  on: string,
): { gold: Fixed; days: number } {
  const { claims } = rules.military.war
  const points = Math.max(0, wholePoints(relationOf(state, country, on)))
  const months = claims.months + Math.floor(points / claims.pointsPerMonth)
  return {
    gold: claims.gold + claims.goldPerPoint * points,
    days: monthsToDays(rules, months),
  }
}

/**
 * The day's claims: the justification pays its power and counts down a day (pausing, unpaid, when the power
 * is short), and on its last day becomes a claim for 5 years; lapsed claims go. Then the war's stalemate
 * clock resets if its points have moved out of the band.
 */
export function warDay(state: GameState, rules: GameRules): GameState {
  const { claims: rule } = rules.military.war
  let claims = state.war.claims.filter((c) => c.until > state.day)
  let justifying = state.war.justifying
  let countries = state.countries
  const here = justifying ? state.countries[justifying.country] : undefined
  if (justifying && here && here.diplomaticPower >= rule.powerPerDay) {
    countries = {
      ...countries,
      [justifying.country]: { ...here, diplomaticPower: here.diplomaticPower - rule.powerPerDay },
    }
    if (justifying.daysLeft <= 1) {
      const until = state.day + monthsToDays(rules, rule.years * 12)
      claims = [...claims, { country: justifying.country, on: justifying.on, until }]
      justifying = null
    } else {
      justifying = { ...justifying, daysLeft: justifying.daysLeft - 1 }
    }
  }
  const changed =
    claims.length !== state.war.claims.length ||
    justifying !== state.war.justifying ||
    countries !== state.countries
  const s = changed ? { ...state, countries, war: { ...state.war, claims, justifying } } : state
  return withCalm(s, rules)
}
