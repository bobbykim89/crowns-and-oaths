import { daysInYear } from './calendar'
import type { Refusal } from './commands'
import { hasTreaty, isFederation, relationOf, wholePoints, withRelationChange } from './diplomacy'
import { pairKey, type FreeTreaty, type TreatyKind } from './diplomacy-rules'
import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { atWar } from './war'
import { withLog, withNews, type NewLogEntry } from './world-log'

// The treaties one country proposes to another, the visible acceptance rule that answers them, and what
// breaking one costs. Plain functions of the state; no dice.

export type ProposedTreaty = TreatyKind

export type AcceptanceFactor =
  | 'relationship'
  | 'attitude'
  | 'proposerEmbassy'
  | 'targetEmbassy'
  | 'federation'
  | 'empireAlliance'
  | 'alliances'
  | 'embargoed'

export interface Acceptance {
  /** Non-zero factors in the order above, whole points; `relationship` always listed. */
  factors: readonly { factor: AcceptanceFactor; value: number }[]
  total: number
  accepts: boolean
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `country` can't act toward `target`: an unknown country, or itself. */
export function targetProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): Refusal | null {
  if (!rules.countries.includes(target) || !state.countries[target]) {
    return refuse('ui.diplomacy.unknownCountry')
  }
  if (target === country) return refuse('ui.diplomacy.self')
  return null
}

const isEmpire = (rules: GameRules, country: string) =>
  rules.dynasty.realms[country]?.government === 'empire'

/** How `to` weighs `treaty` proposed by `from`: the factors, their total, and whether it signs. */
export function acceptance(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
): Acceptance {
  const weights = rules.diplomacy.acceptance
  const attitude = rules.start.relations.attitude[pairKey(from, to)] ?? 'neutral'
  const alliances = state.diplomacy.treaties.filter(
    (t) => t.kind === 'alliance' && (t.from === to || t.to === to),
  ).length
  const alliance = treaty === 'alliance'
  const all: { factor: AcceptanceFactor; value: number }[] = [
    {
      factor: 'relationship',
      value: wholePoints(relationOf(state, from, to)) - rules.diplomacy.treaties[treaty].threshold,
    },
    { factor: 'attitude', value: weights.attitude[attitude] },
    {
      factor: 'proposerEmbassy',
      value: hasTreaty(state, rules, 'embassy', from, to) ? weights.proposerEmbassy : 0,
    },
    {
      factor: 'targetEmbassy',
      value: hasTreaty(state, rules, 'embassy', to, from) ? weights.targetEmbassy : 0,
    },
    { factor: 'federation', value: isFederation(state, from, to) ? weights.federation : 0 },
    {
      factor: 'empireAlliance',
      value:
        alliance && (isEmpire(rules, from) || isEmpire(rules, to)) ? weights.empireAlliance : 0,
    },
    { factor: 'alliances', value: alliance ? weights.perAlliance * alliances : 0 },
    {
      factor: 'embargoed',
      value: hasTreaty(state, rules, 'embargo', from, to) ? weights.embargoed : 0,
    },
  ]
  const factors = all.filter((f) => f.factor === 'relationship' || f.value !== 0)
  const total = factors.reduce((sum, f) => sum + f.value, 0)
  return { factors, total, accepts: total >= 0 }
}

/** The power `from` pays for a one-time action with `to`: 25% off with an embassy there. */
export function oneTimeCost(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  base: Fixed,
): Fixed {
  if (!hasTreaty(state, rules, 'embassy', from, to)) return base
  return mul(base, ONE - rules.diplomacy.embassyDiscount)
}

/** A whole number with its sign: "+5", "0", "-25". */
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

/** Defensive pacts and customs unions inside the Federation come with membership. */
const federationTreaty = (state: GameState, a: string, b: string, treaty: ProposedTreaty) =>
  (treaty === 'defensivePact' || treaty === 'customsUnion') && isFederation(state, a, b)

/** Why `from` can't propose `treaty` to `to`, payment included; null when they'd sign. */
export function proposalProblem(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
): Refusal | null {
  return treatyProblem(state, rules, from, to, treaty, true)
}

/** Why `from` can't sign `treaty` with `to` now, `to` having agreed: `proposalProblem` without the acceptance. */
export function signingProblem(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
): Refusal | null {
  return treatyProblem(state, rules, from, to, treaty, false)
}

function treatyProblem(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
  asking: boolean,
): Refusal | null {
  const target = targetProblem(state, rules, from, to)
  if (target !== null) return target
  if (atWar(state, from, to)) return refuse('ui.diplomacy.atWar')
  if (federationTreaty(state, from, to, treaty)) return refuse('ui.diplomacy.federation')
  if (hasTreaty(state, rules, treaty, from, to)) return refuse('ui.diplomacy.already')
  const terms = rules.diplomacy.treaties[treaty]
  if (terms.needsEmbassy && !hasTreaty(state, rules, 'embassy', from, to)) {
    return refuse('ui.diplomacy.noEmbassy')
  }
  // A union below the line it breaks at would be paid for and gone by the next 1st.
  const floor = rules.diplomacy.customsUnionBreaksBelow
  if (treaty === 'customsUnion' && wholePoints(relationOf(state, from, to)) < floor) {
    return refuse('ui.diplomacy.unionNeedsHigh', { value: `${floor}` })
  }
  if (treaty === 'royalMarriage' && !(reigns(state, rules, from) && reigns(state, rules, to))) {
    return refuse('ui.diplomacy.noDynasty')
  }
  if (asking) {
    const answer = acceptance(state, rules, from, to, treaty)
    if (!answer.accepts) return refuse('ui.diplomacy.wontAccept', { total: signed(answer.total) })
  }
  const cost = oneTimeCost(state, rules, from, to, terms.cost)
  if (state.countries[from]!.diplomaticPower < cost) return refuse('ui.diplomacy.notEnoughPower')
  return null
}

/** A ruler who can marry: a dynasty, and not an order's Grand Master. */
function reigns(state: GameState, rules: GameRules, country: string): boolean {
  return (
    state.countries[country]?.dynasty != null &&
    rules.dynasty.realms[country]?.government !== 'order'
  )
}

/** `from`'s power less `cost`. */
function pay(state: GameState, from: string, cost: Fixed): GameState {
  const here = state.countries[from]!
  return {
    ...state,
    countries: {
      ...state.countries,
      [from]: { ...here, diplomaticPower: here.diplomaticPower - cost },
    },
  }
}

/** `treaty` signed between `from` and `to` and paid for; `proposalProblem` has already passed it. */
export function signTreaty(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
): GameState {
  const terms = rules.diplomacy.treaties[treaty]
  const paid = pay(state, from, oneTimeCost(state, rules, from, to, terms.cost))
  const years = terms.years
  const rulers =
    treaty === 'royalMarriage'
      ? ([
          state.countries[from]!.dynasty!.ruler.id,
          state.countries[to]!.dynasty!.ruler.id,
        ] as const)
      : null
  const signed = {
    kind: treaty,
    from,
    to,
    since: state.day,
    until: years === null ? null : state.day + years * daysInYear(rules.calendar),
    rulers,
  }
  const s = {
    ...paid,
    diplomacy: { ...paid.diplomacy, treaties: [...paid.diplomacy.treaties, signed] },
  }
  if (treaty === 'embassy') return s
  return withTreatyNews(s, rules, { kind: 'treatySigned', treaty, a: from, b: to }, from, to)
}

/**
 * `kind` signed between a and b at no cost and with no acceptance, lasting its usual years; nothing when a
 * signed one already stands between them (one the federation only implies doesn't count).
 */
export function withTreaty(
  state: GameState,
  rules: GameRules,
  kind: FreeTreaty,
  a: string,
  b: string,
): GameState {
  const held = state.diplomacy.treaties.some(
    (t) => t.kind === kind && ((t.from === a && t.to === b) || (t.from === b && t.to === a)),
  )
  if (held || a === b) return state
  const years = rules.diplomacy.treaties[kind].years
  const signed = {
    kind,
    from: a,
    to: b,
    since: state.day,
    until: years === null ? null : state.day + years * daysInYear(rules.calendar),
    rulers: null,
  }
  return {
    ...state,
    diplomacy: { ...state.diplomacy, treaties: [...state.diplomacy.treaties, signed] },
  }
}

/** Why `from` can't break `treaty` with `to`; null when it can. */
export function breakProblem(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
): Refusal | null {
  const target = targetProblem(state, rules, from, to)
  if (target !== null) return target
  if (federationTreaty(state, from, to, treaty)) return refuse('ui.diplomacy.federation')
  if (!hasTreaty(state, rules, treaty, from, to)) return refuse('ui.diplomacy.noTreaty')
  return null
}

/**
 * `treaty` between `from` and `to` gone. Closing one's embassy is free; breaking anything else costs the
 * breaker its partner's regard (its own price when it has one, as Mercia does) and everyone else's.
 */
export function breakTreaty(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  treaty: ProposedTreaty,
): GameState {
  let s = withoutTreaty(state, treaty, from, to)
  if (treaty === 'embassy') return s
  const { others, byCountry } = rules.diplomacy.breaking
  const partner = byCountry[from]?.partner ?? rules.diplomacy.breaking.partner
  for (const other of rules.countries) {
    if (other === from || !s.countries[other]) continue
    s = withRelationChange(s, from, other, other === to ? partner : others)
  }
  const entry = { kind: 'treatyBroken', treaty, breaker: from, partner: to } as const
  return withTreatyNews(s, rules, entry, from, to)
}

/** A treaty's entry in the world log: the player's own without a notice, others' as news. */
function withTreatyNews(
  state: GameState,
  rules: GameRules,
  entry: NewLogEntry,
  a: string,
  b: string,
): GameState {
  if (state.player === a || state.player === b) return withLog(state, rules, entry)
  return withNews(state, rules, entry, [a, b])
}

/** The treaties without `kind` between a and b: one-way kinds only from a to b. */
export function withoutTreaty(
  state: GameState,
  kind: ProposedTreaty | 'embargo',
  a: string,
  b: string,
): GameState {
  const oneWay = kind === 'embassy' || kind === 'embargo'
  const treaties = state.diplomacy.treaties.filter(
    (t) =>
      !(
        t.kind === kind &&
        ((t.from === a && t.to === b) || (!oneWay && t.from === b && t.to === a))
      ),
  )
  return { ...state, diplomacy: { ...state.diplomacy, treaties } }
}

/** Why `from` can't start (`on`) or lift an embargo on `to`; null when it can. */
export function embargoProblem(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  on: boolean,
): Refusal | null {
  const target = targetProblem(state, rules, from, to)
  if (target !== null) return target
  const standing = hasTreaty(state, rules, 'embargo', from, to)
  if (!on) return standing ? null : refuse('ui.diplomacy.noTreaty')
  if (standing) return refuse('ui.diplomacy.already')
  const { below, cost } = rules.diplomacy.embargo
  if (wholePoints(relationOf(state, from, to)) >= below) {
    return refuse('ui.diplomacy.embargoNeedsLow', { below: `${below}` })
  }
  if (state.countries[from]!.diplomaticPower < oneTimeCost(state, rules, from, to, cost)) {
    return refuse('ui.diplomacy.notEnoughPower')
  }
  return null
}

/** The embargo started and paid for, or lifted for free; `embargoProblem` has already passed it. */
export function setEmbargo(
  state: GameState,
  rules: GameRules,
  from: string,
  to: string,
  on: boolean,
): GameState {
  if (!on) return withoutTreaty(state, 'embargo', from, to)
  const paid = pay(state, from, oneTimeCost(state, rules, from, to, rules.diplomacy.embargo.cost))
  const embargo = {
    kind: 'embargo' as const,
    from,
    to,
    since: state.day,
    until: null,
    rulers: null,
  }
  return {
    ...paid,
    diplomacy: { ...paid.diplomacy, treaties: [...paid.diplomacy.treaties, embargo] },
  }
}
