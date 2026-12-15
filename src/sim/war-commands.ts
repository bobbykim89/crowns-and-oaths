import type { Refusal } from './commands'
import { hasTreaty, isFederation, relationOf, wholePoints } from './diplomacy'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'
import {
  isWhitePeace,
  makePeace,
  offerCost,
  otherSideOf,
  peaceAnswer,
  pointsFor,
  ransomOf,
  separatePeace,
  takeable,
  type PeaceOffer,
} from './peace'
import { isStalemate } from './war-points'
import { BLOCKING_TREATIES, declareWar } from './war-sides'
import { targetProblem } from './treaties'
import {
  atWar,
  claimCost,
  hasClaim,
  onSameSide,
  sideIn,
  truceBetween,
  warBetween,
  warById,
  type PeaceTermId,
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

export const WAR_COMMANDS: readonly WarCommand['type'][] = [
  'justifyClaim',
  'declareWar',
  'offerPeace',
  'separatePeace',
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

/** Why `country` can't offer this peace now, or null when the enemy would sign it. */
function peaceProblem(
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
  const points = pointsFor(state, rules, war, side)
  if (!isWhitePeace(offer) && points < peace.opensAt && !isStalemate(state, rules, war)) {
    return refuse('ui.war.refusal.notOpen', { points: String(wholePoints(peace.opensAt)) })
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
  const answer = peaceAnswer(state, rules, country, offer)
  if (!answer.accepts) return refuse('ui.war.refusal.wontAccept', { total: signed(answer.total) })
  return null
}

/** Why `country` can't leave war `id` by a separate peace now, or null when it can. */
function leaveProblem(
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

/** `command` applied; `warCommandRefusal` has already passed it. */
export function applyWarCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: WarCommand,
): GameState {
  if (command.type === 'declareWar') return declareWar(state, rules, country, command.target)
  if (command.type === 'offerPeace') return makePeace(state, rules, country, command)
  if (command.type === 'separatePeace') return separatePeace(state, rules, country, command.war)
  const cost = claimCost(state, rules, country, command.target)
  const here = state.countries[country]!
  return {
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
}
