import { stageClaims } from './ai-rules'
import { relationOf, wholePoints } from './diplomacy'
import type { Ask } from './economy-state'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { Commander } from './military'
import { addModifier, monthsToDays } from './modifiers'
import { noteClaim } from './succession'
import { withCalm } from './war-points'

// War: the claims countries hold and justify, the wars running (any number, between any countries, two
// countries enemies in at most one), and the peace terms that run on after them. All plain data in
// `GameState.war`.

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

/** A captured commander or, marked, admiral, with the country it serves. */
export type Captive = Commander & { admiral?: true; country: string }

/** No war between `a` and `b` (either order) until `until`. */
export interface Truce {
  a: string
  b: string
  until: number
}

export interface War {
  /** `war-<n>`, from `WarState.nextId`. */
  id: string
  /** The country that declared it, and the target, who leads the other side. */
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
  /** Commanders captured in this war; `admiral` marks an admiral, freed back to the admirals. */
  captives: readonly Captive[]
  /** The day each country may next offer peace in this war, after the player refused it. */
  offerAfter: Readonly<Record<string, number>>
  /** The side that capitulated, its war support spent: the other side's leader makes peace as if at 100 points. */
  capitulated?: WarSide
}

export interface WarState {
  wars: readonly War[]
  /** The number of the next war's id. */
  nextId: number
  claims: readonly Claim[]
  /** At most one per country. */
  justifying: readonly Justification[]
  terms: readonly PeaceTerm[]
  truces: readonly Truce[]
}

export type WarSide = 'attackers' | 'defenders'

export function emptyWar(): WarState {
  return { wars: [], nextId: 1, claims: [], justifying: [], terms: [], truces: [] }
}

/** The side `country` fights on in `war`, or null. */
export function sideIn(war: War, country: string): WarSide | null {
  if (war.sides.attackers.includes(country)) return 'attackers'
  if (war.sides.defenders.includes(country)) return 'defenders'
  return null
}

/** The war in which `a` and `b` fight on opposite sides, or null. */
export function warBetween(state: GameState, a: string, b: string): War | null {
  for (const war of state.war.wars) {
    const sa = sideIn(war, a)
    const sb = sideIn(war, b)
    if (sa !== null && sb !== null && sa !== sb) return war
  }
  return null
}

/** Each war in which a country of `a` fights a country of `b` on the opposite side, once, in the wars' order. */
export function warsBetween(state: GameState, a: readonly string[], b: readonly string[]): War[] {
  return state.war.wars.filter((war) =>
    a.some((x) => {
      const sx = sideIn(war, x)
      return sx !== null && b.some((y) => sideIn(war, y) !== null && sideIn(war, y) !== sx)
    }),
  )
}

/** Whether `a` and `b` are enemies in any war. */
export function atWar(state: GameState, a: string, b: string): boolean {
  return warBetween(state, a, b) !== null
}

/** The wars `country` fights in, in the order they began. */
export function warsOf(state: GameState, country: string): readonly War[] {
  return state.war.wars.filter((w) => sideIn(w, country) !== null)
}

/** Whether `country` fights in any war. */
export function inAnyWar(state: GameState, country: string): boolean {
  return state.war.wars.some((w) => sideIn(w, country) !== null)
}

/** `a` is `b`, or they fight on one side of some war. */
export function onSameSide(state: GameState, a: string, b: string): boolean {
  if (a === b) return true
  return state.war.wars.some((w) => {
    const sa = sideIn(w, a)
    return sa !== null && sa === sideIn(w, b)
  })
}

export function warById(state: GameState, id: string): War | null {
  return state.war.wars.find((w) => w.id === id) ?? null
}

/** `war` in place of the war with its id. */
export function withWar(state: GameState, war: War): GameState {
  return {
    ...state,
    war: { ...state.war, wars: state.war.wars.map((w) => (w.id === war.id ? war : w)) },
  }
}

/** `ask` put to the player, after anything already waiting; nothing without a player. */
export function askPlayer(state: GameState, ask: Ask): GameState {
  const player = state.player
  const here = player === null ? undefined : state.countries[player]
  if (player === null || !here) return state
  let n = here.pending.length
  while (here.pending.some((p) => p.instance === `ask-${state.day}-${n}`)) n++
  const waiting = { kind: 'ask' as const, instance: `ask-${state.day}-${n}`, day: state.day, ask }
  return {
    ...state,
    countries: { ...state.countries, [player]: { ...here, pending: [...here.pending, waiting] } },
  }
}

/** The truce between `a` and `b` still running, or null. */
export function truceBetween(state: GameState, a: string, b: string): Truce | null {
  return (
    state.war.truces.find(
      (t) => t.until > state.day && ((t.a === a && t.b === b) || (t.a === b && t.b === a)),
    ) ?? null
  )
}

const across = (t: Truce, a: readonly string[], b: readonly string[]) =>
  (a.includes(t.a) && b.includes(t.b)) || (a.includes(t.b) && b.includes(t.a))

/** Every truce between a country of `a` and one of `b` gone. */
export function withoutTrucesAcross(
  state: GameState,
  a: readonly string[],
  b: readonly string[],
): GameState {
  const truces = state.war.truces.filter((t) => !across(t, a, b))
  if (truces.length === state.war.truces.length) return state
  return { ...state, war: { ...state.war, truces } }
}

/** A truce of `truceYears` for each pair across `a` and `b`, replacing any older one. */
export function withTruces(
  state: GameState,
  rules: GameRules,
  a: readonly string[],
  b: readonly string[],
): GameState {
  const until = state.day + monthsToDays(rules, rules.military.war.truceYears * 12)
  const kept = withoutTrucesAcross(state, a, b)
  const added = a.flatMap((x) => b.filter((y) => y !== x).map((y) => ({ a: x, b: y, until })))
  return { ...kept, war: { ...kept.war, truces: [...kept.war.truces, ...added] } }
}

/** The war with `id` gone from the list, and nothing else. */
export function withoutWar(state: GameState, id: string): GameState {
  return { ...state, war: { ...state.war, wars: state.war.wars.filter((w) => w.id !== id) } }
}

/** Whether `owner`'s routes to `partner` run whatever the relationship: a guaranteed trade term. */
export function guaranteedTrade(state: GameState, owner: string, partner: string): boolean {
  return state.war.terms.some(
    (t) =>
      t.kind === 'guaranteedTrade' && t.from === partner && t.to === owner && t.until > state.day,
  )
}

/** A claim justified and standing, or an old one (`oldClaim`). */
export function hasClaim(state: GameState, rules: GameRules, country: string, on: string): boolean {
  if (state.war.claims.some((c) => c.country === country && c.on === on)) return true
  return oldClaim(state, rules, country, on)
}

/**
 * Whether `country` (still in the game) holds an old claim on `on`: `on` holds a province `country` held at
 * the start, or one in a region of `country`'s historical claims (Muberk's Midland) or of its AI stage's claims
 * (Seirone's Aravell while it reclaims it), whoever holds it now.
 * Worked out from the land, so it never lapses and no peace ends it.
 */
export function oldClaim(state: GameState, rules: GameRules, country: string, on: string): boolean {
  if (country === on || state.countries[country] === undefined) return false
  const regions = new Set([
    ...rules.start.claims.filter((c) => c.country === country).map((c) => c.region),
    ...stageClaims(state, rules, country),
  ])
  return rules.provinces.some(
    (p) =>
      state.provinces[p.key]?.owner === on &&
      (rules.start.owners[p.key] === country || regions.has(p.region)),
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
  const truces = state.war.truces.filter((t) => t.until > state.day)
  let countries = state.countries
  const justifying: Justification[] = []
  const justified: Justification[] = []
  for (const j of state.war.justifying) {
    const here = countries[j.country]
    if (!here || here.diplomaticPower < rule.powerPerDay) {
      if (here) justifying.push(j)
      continue
    }
    countries = {
      ...countries,
      [j.country]: { ...here, diplomaticPower: here.diplomaticPower - rule.powerPerDay },
    }
    if (j.daysLeft <= 1) {
      const until = state.day + monthsToDays(rules, rule.years * 12)
      claims = [...claims, { country: j.country, on: j.on, until }]
      justified.push(j)
    } else {
      justifying.push({ ...j, daysLeft: j.daysLeft - 1 })
    }
  }
  const changed =
    claims.length !== state.war.claims.length ||
    truces.length !== state.war.truces.length ||
    countries !== state.countries ||
    justifying.length !== state.war.justifying.length ||
    justifying.some((j, i) => j !== state.war.justifying[i])
  let s = changed
    ? { ...state, countries, war: { ...state.war, claims, justifying, truces } }
    : state
  for (const j of justified) s = noteClaim(s, j.country, j.on, 'justified')
  return withCalm(s, rules)
}

/** A modifier that lasts until removed: the no-claim penalty ends with the wars it counts. */
const UNTIL_PEACE = Number.MAX_SAFE_INTEGER

/**
 * `attacker`'s no-claim penalty set to its wars: the declaration's stability target penalty once for each war it
 * leads as attacker and declared without a claim, one `warNoClaim` modifier holding the sum; none when there are
 * none.
 */
export function withNoClaimPenalty(
  state: GameState,
  rules: GameRules,
  attacker: string,
): GameState {
  const here = state.countries[attacker]
  if (!here) return state
  const count = state.war.wars.filter((w) => w.attacker === attacker && !w.claimed).length
  const others = here.modifiers.filter((m) => !(m.from === 'military' && m.source === 'warNoClaim'))
  const updated =
    count === 0
      ? { ...here, modifiers: others }
      : addModifier(here, {
          from: 'military',
          source: 'warNoClaim',
          kind: 'stabilityTarget',
          amount: count * rules.military.war.declare.noClaimStability,
          province: null,
          until: UNTIL_PEACE,
        })
  if (count === 0 && others.length === here.modifiers.length) return state
  return { ...state, countries: { ...state.countries, [attacker]: updated } }
}
