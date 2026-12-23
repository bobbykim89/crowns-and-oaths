import { advisorEffects } from './advisors'
import { pairKey, type PairKey, type TreatyKind } from './diplomacy-rules'
import { rulerEffects } from './dynasty'
import { mul, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'

// Where countries stand with each other: every pair's relationship, the treaties, the improve and damage
// actions running, and each country's diplomatic power refill. All plain data.

export interface Treaty {
  kind: TreatyKind | 'embargo'
  /** The proposer; for an embassy or embargo, its owner. */
  from: string
  to: string
  since: number
  /** The day it ends by itself; null for never. */
  until: number | null
  /** A royal marriage's two rulers' person IDs, [from's, to's]; null otherwise. */
  rulers: readonly [string, string] | null
}

export interface RelationAction {
  from: string
  to: string
  kind: 'improve' | 'damage'
}

/** `from` insulted `to` on `day`: the block and the wait are worked out from it. */
export interface Insult {
  from: string
  to: string
  day: number
}

export interface DiplomacyState {
  relations: Readonly<Record<PairKey, Fixed>>
  treaties: readonly Treaty[]
  actions: readonly RelationAction[]
  /** The federation's members, in their starting order; a member that leaves is gone for good. */
  federation: readonly string[]
  /** The day each country last proposed each treaty to the player: `${from}:${treaty}` → day. */
  proposedToPlayer: Readonly<Record<string, number>>
  /** Each pair's latest insult, kept until the insulter's wait to insult again has passed. */
  insults: readonly Insult[]
}

const HUNDRED = 100_000_000

/** Every pair at its starting value, and embassies both ways between every two Federation members. */
export function startingDiplomacy(rules: GameRules, day: number): DiplomacyState {
  const members = rules.start.relations.federation
  const treaties: Treaty[] = members.flatMap((from) =>
    members
      .filter((to) => to !== from)
      .map((to): Treaty => ({ kind: 'embassy', from, to, since: day, until: null, rulers: null })),
  )
  return {
    relations: { ...rules.start.relations.value },
    treaties,
    actions: [],
    federation: [...members],
    proposedToPlayer: {},
    insults: [],
  }
}

/** `from`'s latest standing insult of `to`, if any. */
function insultOf(state: GameState, from: string, to: string): Insult | undefined {
  return state.diplomacy.insults.find((i) => i.from === from && i.to === to)
}

/** The day `country` may improve with `other` again, while `other`'s insult blocks it; else null. */
export function improveBlockedUntil(
  state: GameState,
  rules: GameRules,
  country: string,
  other: string,
): number | null {
  const insult = insultOf(state, other, country)
  if (!insult) return null
  const until = insult.day + monthsToDays(rules, rules.diplomacy.insult.blockMonths)
  return state.day < until ? until : null
}

/** The day `country` may insult `target` again, within the wait since its last insult; else null. */
export function insultAgainOn(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): number | null {
  const insult = insultOf(state, country, target)
  if (!insult) return null
  const again = insult.day + monthsToDays(rules, rules.diplomacy.insult.againMonths)
  return state.day < again ? again : null
}

export function relationOf(state: GameState, a: string, b: string): Fixed {
  return state.diplomacy.relations[pairKey(a, b)] ?? 0
}

/** A relationship as the player reads it and acceptance counts it: whole points, rounded down. */
export function wholePoints(value: Fixed): number {
  return Math.floor(value / 1_000_000)
}

/** The starting value, plus the royal marriage bonus while one stands between them. */
export function baselineOf(state: GameState, rules: GameRules, a: string, b: string): Fixed {
  const start = rules.start.relations.value[pairKey(a, b)] ?? 0
  const married = hasTreaty(state, rules, 'royalMarriage', a, b)
  return Math.min(HUNDRED, start + (married ? rules.diplomacy.royalMarriageBaseline : 0))
}

/** The federation's members today. */
export function federationMembers(state: GameState): readonly string[] {
  return state.diplomacy.federation
}

/** Whether a and b are two members of the federation today. */
export function isFederation(state: GameState, a: string, b: string): boolean {
  const members = state.diplomacy.federation
  return a !== b && members.includes(a) && members.includes(b)
}

/**
 * Two-sided treaties either way; an embassy or embargo only from `a` to `b`; Federation members always
 * have a defensive pact and customs union.
 */
export function hasTreaty(
  state: GameState,
  rules: GameRules,
  kind: Treaty['kind'],
  a: string,
  b: string,
): boolean {
  if ((kind === 'defensivePact' || kind === 'customsUnion') && isFederation(state, a, b)) {
    return true
  }
  const oneWay = kind === 'embassy' || kind === 'embargo'
  return state.diplomacy.treaties.some(
    (t) =>
      t.kind === kind && ((t.from === a && t.to === b) || (!oneWay && t.from === b && t.to === a)),
  )
}

/** The day's refill and its causes, each a Fixed of power a day. */
export function powerGain(
  state: GameState,
  rules: GameRules,
  country: string,
): { base: Fixed; ruler: Fixed; advisor: Fixed; embassies: Fixed; total: Fixed } {
  const { perDay, perEmbassy } = rules.diplomacy.power
  const here = state.countries[country]
  const ruler = here ? mul(perDay, rulerEffects(state, rules, country).diplomacy) : 0
  const advisor = here ? mul(perDay, advisorEffects(rules, here).power) : 0
  const open = state.diplomacy.treaties.filter(
    (t) => t.kind === 'embassy' && t.from === country,
  ).length
  const embassies = mul(perDay, perEmbassy * open)
  return {
    base: perDay,
    ruler,
    advisor,
    embassies,
    total: perDay + ruler + advisor + embassies,
  }
}

/** `relations` with a's pair to b moved by `change`, clamped to 0..100. */
export function withRelationChange(
  state: GameState,
  a: string,
  b: string,
  change: Fixed,
): GameState {
  const key = pairKey(a, b)
  const now = state.diplomacy.relations[key] ?? 0
  const next = Math.min(HUNDRED, Math.max(0, now + change))
  return {
    ...state,
    diplomacy: { ...state.diplomacy, relations: { ...state.diplomacy.relations, [key]: next } },
  }
}
