import type { Refusal } from './commands'
import { hasTreaty, isFederation, relationOf, wholePoints, withRelationChange } from './diplomacy'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { headline } from './succession'
import { ownedBy } from './ownership'
import {
  isWhitePeace,
  leaderOf,
  makePeace,
  offerCost,
  otherSideOf,
  peaceAnswer,
  peacePoints,
  ransomOf,
  separatePeace,
  takeable,
  type PeaceOffer,
} from './peace'
import { isStalemate } from './war-points'
import { BLOCKING_TREATIES, declareWar, joinConflicted, joinWar } from './war-sides'
import { signingProblem, signTreaty, targetProblem, withoutTreaty } from './treaties'
import { monthsToDays } from './modifiers'
import {
  askPlayer,
  atWar,
  claimCost,
  hasClaim,
  onSameSide,
  sideIn,
  truceBetween,
  warBetween,
  warById,
  withWar,
  type PeaceTermId,
  type War,
} from './war'

// The player's war actions as commands: checked, then applied at once, even while paused.

export type WarCommand =
  | { type: 'justifyClaim'; target: string }
  | { type: 'declareWar'; target: string }
  | {
      type: 'offerPeace'
      war: string
      provinces: readonly string[]
      terms: readonly PeaceTermId[]
    }
  | { type: 'separatePeace'; war: string }
  /** The player's answer to a question another country put to it. */
  | { type: 'answerAsk'; instance: string; accept: boolean }

export const WAR_COMMANDS: readonly WarCommand['type'][] = [
  'justifyClaim',
  'declareWar',
  'offerPeace',
  'separatePeace',
  'answerAsk',
]

export function isWarCommand(command: { type: string }): command is WarCommand {
  return (WAR_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Why `country` can't give a war command now, or null when it can. */
export function warCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: WarCommand,
): Refusal | null {
  if (!state.countries[country]) return refuse('ui.build.notYours')
  if (command.type === 'declareWar') return declareProblem(state, rules, country, command.target)
  if (command.type === 'offerPeace') return peaceProblem(state, rules, country, command)
  if (command.type === 'separatePeace') return leaveProblem(state, rules, country, command.war)
  if (command.type === 'answerAsk') return askProblem(state, rules, country, command)
  const target = targetProblem(state, rules, country, command.target)
  if (target !== null) return target
  if (atWar(state, country, command.target)) return refuse('ui.war.refusal.atWarWith')
  const truce = truceProblem(state, country, command.target)
  if (truce !== null) return truce
  if (hasClaim(state, rules, country, command.target)) return refuse('ui.war.refusal.claimed')
  if (state.war.justifying.some((j) => j.country === country)) {
    return refuse('ui.war.refusal.justifying')
  }
  const { below } = rules.military.war.claims
  if (wholePoints(relationOf(state, country, command.target)) >= below) {
    return refuse('ui.war.refusal.relationship', { below: String(below) })
  }
  const { gold } = claimCost(state, rules, country, command.target)
  if (state.countries[country]!.stock.gold < gold) return refuse('ui.war.refusal.gold')
  return null
}

/** The truce refusal, with the day it lapses, while `country` and `target` are under one. */
function truceProblem(state: GameState, country: string, target: string): Refusal | null {
  const truce = truceBetween(state, country, target)
  return truce === null ? null : refuse('ui.war.refusal.truce', { date: String(truce.until) })
}

/** Why `country` can't declare war on `target` now, or null when it can. */
function declareProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): Refusal | null {
  const problem = targetProblem(state, rules, country, target)
  if (problem !== null) return problem
  if (warBetween(state, country, target) !== null) return refuse('ui.war.refusal.atWarWith')
  if (onSameSide(state, country, target)) return refuse('ui.war.refusal.otherWar')
  const truce = truceProblem(state, country, target)
  if (truce !== null) return truce
  if (ownedBy(state, rules, target).length === 0) return refuse('ui.war.refusal.noLand')
  if (isFederation(state, country, target)) return refuse('ui.war.refusal.federation')
  for (const treaty of BLOCKING_TREATIES) {
    if (hasTreaty(state, rules, treaty, country, target)) {
      return refuse('ui.war.refusal.treaty', { treaty })
    }
  }
  const { below, power } = rules.military.war.declare
  if (wholePoints(relationOf(state, country, target)) >= below) {
    return refuse('ui.war.refusal.relationship', { below: String(below) })
  }
  if (state.countries[country]!.diplomaticPower < power) return refuse('ui.war.refusal.power')
  return null
}

/** Whole points with a sign, as the acceptance tooltip shows them: "+9", "-5". */
const signed = (value: Fixed) => {
  const n = wholePoints(value)
  return n > 0 ? `+${n}` : `${n}`
}

/**
 * Whether `country`'s word in `war` goes to the player as a question: the other side's leader is the player
 * and `country` isn't.
 */
function toPlayer(state: GameState, war: War, country: string): boolean {
  const side = sideIn(war, country)
  return (
    side !== null &&
    state.player !== null &&
    country !== state.player &&
    leaderOf(war, otherSideOf(side)) === state.player
  )
}

/** Refused while the player weighs `country`'s last word in `war`, or for 6 months after saying no. */
function waitProblem(state: GameState, war: War, country: string): Refusal | null {
  const after = war.offerAfter[country]
  if (after !== undefined && after > state.day) {
    return refuse('ui.war.refusal.wait', { date: String(after) })
  }
  const waiting = state.countries[state.player ?? '']?.pending.some(
    (p) =>
      p.kind === 'ask' &&
      (p.ask.kind === 'peace' || p.ask.kind === 'separatePeace') &&
      p.ask.war === war.id &&
      p.ask.from === country,
  )
  return waiting ? refuse('ui.war.refusal.wait', { date: String(state.day + 1) }) : null
}

/**
 * Why `country` can't offer this peace now, or null when the enemy would sign it. An offer to the player
 * isn't weighed by the factors: the player decides.
 */
function peaceProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: PeaceOffer,
): Refusal | null {
  const problem = offerProblem(state, rules, country, offer)
  if (problem !== null) return problem
  const war = warById(state, offer.war)!
  if (toPlayer(state, war, country)) return waitProblem(state, war, country)
  const answer = peaceAnswer(state, rules, country, offer)
  if (!answer.accepts) return refuse('ui.war.refusal.wontAccept', { total: signed(answer.total) })
  return null
}

/** Why `country` can't make this offer at all now, whatever the other side would answer. */
function offerProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  offer: PeaceOffer,
): Refusal | null {
  const war = warById(state, offer.war)
  const side = war ? sideIn(war, country) : null
  if (!war || side === null) return refuse('ui.war.refusal.noWar')
  if (country !== war.attacker && country !== war.defender) {
    return refuse('ui.war.refusal.notLeader')
  }
  const { peace } = rules.military.war
  const points = peacePoints(state, rules, war, side)
  const { termsAt } = rules.military.war.support
  const theirs = state.countries[leaderOf(war, otherSideOf(side))]?.support.value ?? 0
  if (
    !isWhitePeace(offer) &&
    points < peace.opensAt &&
    !isStalemate(state, rules, war) &&
    theirs > termsAt
  ) {
    return refuse('ui.war.refusal.notOpen', {
      points: String(wholePoints(peace.opensAt)),
      support: String(wholePoints(termsAt)),
    })
  }
  const open = takeable(state, rules, war, side)
  const left = new Map<string, number>()
  for (const province of offer.provinces) {
    const owner = state.provinces[province]?.owner ?? null
    if (
      !open.includes(province) ||
      owner === null ||
      offer.provinces.indexOf(province) !== offer.provinces.lastIndexOf(province)
    ) {
      return refuse('ui.war.refusal.notTakeable', { province })
    }
    // Never a country's last province, however many the offer takes at once.
    const remaining = (left.get(owner) ?? ownedBy(state, rules, owner).length) - 1
    if (remaining < 1) return refuse('ui.war.refusal.lastProvince', { province })
    left.set(owner, remaining)
  }
  if (offerCost(state, rules, offer) > Math.max(0, points)) return refuse('ui.war.refusal.tooDear')
  if (offer.terms.includes('returnCaptives')) {
    const ours = war.captives.filter((c) => sideIn(war, c.country) === side)
    if (state.countries[country]!.stock.gold < ransomOf(rules, ours)) {
      return refuse('ui.war.refusal.gold')
    }
  }
  return null
}

/** Why `country` can't leave war `id` by a separate peace now, or null when it can (or may ask the player). */
function leaveProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  id: string,
): Refusal | null {
  const problem = leaveRefusal(state, rules, country, id)
  if (problem !== null) return problem
  const war = warById(state, id)!
  return toPlayer(state, war, country) ? waitProblem(state, war, country) : null
}

/** Why `country` can't leave war `id` at all now. */
function leaveRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  id: string,
): Refusal | null {
  const war = warById(state, id)
  const side = war ? sideIn(war, country) : null
  if (!war || side === null) return refuse('ui.war.refusal.noWar')
  if (country === war.attacker || country === war.defender) return refuse('ui.war.refusal.leader')
  const enemies = war.sides[otherSideOf(side)]
  const held = ownedBy(state, rules, country).some((p) => {
    const occupier = state.provinces[p.key]?.occupier
    return occupier != null && enemies.includes(occupier)
  })
  return held ? refuse('ui.war.refusal.holdsOut') : null
}

/** The ask `instance` waiting for `country`, or null. */
function askOf(state: GameState, country: string, instance: string) {
  const waiting = state.countries[country]?.pending.find((p) => p.instance === instance)
  return waiting?.kind === 'ask' ? waiting : null
}

/** Why `country` can't answer the ask so: gone, or joining a war that would set it against a friend. */
function askProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Extract<WarCommand, { type: 'answerAsk' }>,
): Refusal | null {
  const waiting = askOf(state, country, command.instance)
  if (waiting === null) return refuse('ui.event.gone')
  const { ask } = waiting
  if (!command.accept) return null
  if (ask.kind === 'treaty') return signingProblem(state, rules, ask.from, country, ask.treaty)
  if (ask.kind !== 'callToArms') return null
  const war = warById(state, ask.war)
  const side = war ? sideIn(war, ask.caller) : null
  if (war && side !== null && joinConflicted(state, war, country, side)) {
    return refuse('ui.war.refusal.otherWar')
  }
  return null
}

/** `war` with `country` not to offer again for `askAgainMonths`. */
function heldOff(state: GameState, rules: GameRules, war: War, country: string): GameState {
  const until = state.day + monthsToDays(rules, rules.military.war.peace.askAgainMonths)
  return withWar(state, { ...war, offerAfter: { ...war.offerAfter, [country]: until } })
}

/**
 * The player's answer: the ask cleared, then a call to arms joined or refused (the alliance broken and the
 * relationship cut, unless joining would have set it against a friend), a peace made or held off, a leaver let
 * go or held to the war. An ask whose war has ended, or whose asker has left it, is only cleared.
 */
function answerAsk(
  state: GameState,
  rules: GameRules,
  country: string,
  instance: string,
  accept: boolean,
): GameState {
  const { ask } = askOf(state, country, instance)!
  const here = state.countries[country]!
  const s: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [country]: { ...here, pending: here.pending.filter((p) => p.instance !== instance) },
    },
  }
  if (ask.kind === 'treaty') {
    return accept && signingProblem(s, rules, ask.from, country, ask.treaty) === null
      ? signTreaty(s, rules, ask.from, country, ask.treaty)
      : s
  }
  const war = warById(s, ask.war)
  if (!war) return s
  if (ask.kind === 'callToArms') {
    const side = sideIn(war, ask.caller)
    if (side === null || sideIn(war, country) !== null) return s
    const conflicted = joinConflicted(s, war, country, side)
    if (accept) return conflicted ? s : joinWar(s, war, country, side)
    if (conflicted) return s
    const broken = withoutTreaty(s, 'alliance', country, ask.caller)
    return withRelationChange(
      broken,
      country,
      ask.caller,
      rules.military.war.joining.refusedRelationship,
    )
  }
  if (sideIn(war, ask.from) === null) return s
  if (!accept) return heldOff(s, rules, war, ask.from)
  if (ask.kind === 'peace') {
    const offer = { war: ask.war, provinces: ask.provinces, terms: ask.terms }
    if (offerProblem(s, rules, ask.from, offer) !== null) return s
    return makePeace(s, rules, ask.from, offer)
  }
  if (leaveRefusal(s, rules, ask.from, ask.war) !== null) return s
  return separatePeace(s, rules, ask.from, ask.war)
}

/** `command` applied; `warCommandRefusal` has already passed it. */
export function applyWarCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: WarCommand,
): GameState {
  if (command.type === 'declareWar') return declareWar(state, rules, country, command.target)
  if (command.type === 'answerAsk') {
    return answerAsk(state, rules, country, command.instance, command.accept)
  }
  if (command.type === 'offerPeace') {
    const war = warById(state, command.war)!
    if (!toPlayer(state, war, country)) return makePeace(state, rules, country, command)
    const { provinces, terms } = command
    return askPlayer(state, { kind: 'peace', war: war.id, from: country, provinces, terms })
  }
  if (command.type === 'separatePeace') {
    const war = warById(state, command.war)!
    if (!toPlayer(state, war, country)) return separatePeace(state, rules, country, command.war)
    return askPlayer(state, { kind: 'separatePeace', war: war.id, from: country })
  }
  const cost = claimCost(state, rules, country, command.target)
  const here = state.countries[country]!
  const started: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [country]: {
        ...here,
        stock: { ...here.stock, gold: here.stock.gold - cost.gold },
        month: {
          ...here.month,
          gold: { ...here.month.gold, claims: here.month.gold.claims - cost.gold },
        },
      },
    },
    war: {
      ...state.war,
      justifying: [...state.war.justifying, { country, on: command.target, daysLeft: cost.days }],
    },
  }
  return command.target === state.player
    ? headline(started, { kind: 'justifyingOnUs', country })
    : started
}
