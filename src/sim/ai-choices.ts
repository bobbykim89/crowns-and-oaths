import { attacksOf, meterTargetOf } from './ai-factions'
import { isFriend, isRival, profileOf, rivalOf } from './ai-rules'
import { landNeighbours, readyForWar } from './ai-war'
import { isFederation, relationOf } from './diplomacy'
import type { EventTargets } from './economy-state'
import {
  effectFood,
  effectGold,
  estrangementCast,
  estrangementChance,
  monthOfTax,
  raiderChance,
  raiderPlunder,
  raiderShores,
} from './event-effects'
import type { Effect, EventOption, GameEvent, PlainEffect } from './event-rules'
import { factionOf, metersOf } from './faction-rules'
import { mul, toNumber, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { meterValue } from './meters'
import { eventOptionProblem } from './plots'
import { warsOf, sideIn } from './war'
import { warPoints } from './war-points'

// How the AI answers an event: each option it may take scored by its goal profile, the sum of its effects'
// values; the best wins, a tie going to the default. It reads an option's stated chances, never the dice.

/** Scores this close count as a tie. */
const TIE = 1e-9

/**
 * The option `country` takes in `event`: the allowed one with the highest score, the default on a tie; the
 * default when it may take none.
 */
export function aiChoice(
  state: GameState,
  rules: GameRules,
  country: string,
  event: GameEvent,
  targets: EventTargets,
): EventOption {
  const fallback = event.options.find((o) => o.id === event.defaultOption)!
  const allowed = event.options.filter(
    (o) => eventOptionProblem(state, rules, country, targets, o) === null,
  )
  if (allowed.length === 0) return fallback
  const score = (o: EventOption) => effectsScore(state, rules, country, o.effects, targets)
  let best = allowed.includes(fallback) ? fallback : allowed[0]!
  let bestScore = score(best)
  for (const option of allowed) {
    const value = score(option)
    if (value > bestScore + TIE) {
      best = option
      bestScore = value
    }
  }
  return best
}

/** What `effects` are worth to `country` by its profile: the sum of each one's value. */
export function effectsScore(
  state: GameState,
  rules: GameRules,
  country: string,
  effects: readonly Effect[],
  targets: EventTargets,
): number {
  return effects.reduce((sum, e) => sum + effectScore(state, rules, country, e, targets), 0)
}

function effectScore(
  state: GameState,
  rules: GameRules,
  country: string,
  effect: Effect,
  targets: EventTargets,
): number {
  const { weights } = profileOf(state, rules, country)
  const { choices } = rules.ai
  const n = toNumber
  const plain = (effects: readonly PlainEffect[]) =>
    effectsScore(state, rules, country, effects, targets)
  switch (effect.kind) {
    case 'gold':
      return goldScore(state, rules, country, effectGold(state, rules, country, targets, effect))
    case 'food': {
      const food = effectFood(state, rules, country, targets, effect)
      return goldScore(state, rules, country, mul(food, rules.trade.values.food))
    }
    case 'goods':
      return goldScore(state, rules, country, mul(effect.amount, rules.trade.values.goods))
    case 'equipment':
      return goldScore(state, rules, country, mul(effect.amount, rules.trade.values.equipment))
    case 'loseBuilding': {
      // What it would cost to build again: its gold, and its goods at their trade value.
      const building = rules.buildings.find((b) => b.id === targets.building)
      if (!building) return 0
      const price = building.cost.gold + mul(building.cost.goods, rules.trade.values.goods)
      return goldScore(state, rules, country, -price)
    }
    case 'stability':
      return n(effect.points) * n(weights.stability)
    case 'modifier': {
      const years = effect.months / 12
      if (effect.modifier === 'stabilityTarget') {
        return n(effect.amount) * years * n(weights.stability)
      }
      if (effect.modifier === 'localStability') {
        return n(effect.amount) * years * n(weights.stability) * n(choices.localStabilityShare)
      }
      // A tax ratio for its months: a share of a month's income for each.
      if (effect.modifier === 'tax') return n(effect.amount) * effect.months * n(weights.gold)
      return 0
    }
    case 'meter':
      return meterScore(state, rules, country, effect, targets)
    case 'relation':
      if ('among' in effect) {
        return state.diplomacy.federation.includes(country)
          ? n(effect.amount) * n(weights.relations)
          : 0
      }
      return n(effect.amount) * n(weights.relations) * standing(state, rules, country, effect.with)
    case 'claim':
      return claimScore(state, rules, country, effect.on)
    case 'declareWar':
      // A war it isn't ready for risks what a war against it does, and the land it would lose.
      return readyForWar(state, rules, country, effect.on)
        ? n(weights.land)
        : -(n(weights.safety) + n(weights.land))
    case 'forcedPeace':
      return losing(state, rules, country) ? n(weights.safety) : -n(weights.land)
    case 'embargo': {
      const rival = standing(state, rules, country, effect.on) < 0
      return n(choices.treatyAsRelation) * n(weights.relations) * (rival ? 1 : -1)
    }
    case 'treaty':
      return state.diplomacy.federation.includes(country)
        ? n(choices.treatyAsRelation) * n(weights.relations)
        : 0
    case 'bonus':
      return n(effect.amount) * 100 * n(choices.bonusPerPercent)
    case 'coalition':
    case 'leaveFederation':
      return -n(weights.safety)
    case 'task': {
      const task = rules.events.tasks.find((t) => t.id === effect.task)
      if (!task) return 0
      const chance = task.condition.kind === 'wait' ? 1 : n(choices.taskChance)
      return (
        chance * effectsScore(state, rules, country, task.success, targets) +
        (1 - chance) * effectsScore(state, rules, country, task.failure, targets)
      )
    }
    case 'gamble':
      return effect.outcomes.reduce((sum, o) => sum + n(o.chance) * plain(o.effects), 0)
    case 'raiders': {
      // Each shore equally likely, at its own chance: success brings its plunder, failure costs relations
      // with its owner and perhaps a claim on us.
      const shores = raiderShores(state, rules, country, effect.targets)
      if (shores.length === 0) return 0
      const each = shores.map((shore) => {
        const chance = n(raiderChance(state, rules, effect, shore))
        const plunder = goldScore(state, rules, country, raiderPlunder(state, rules, effect, shore))
        const owner = state.provinces[shore]!.owner!
        const caught = exposedScore(
          state,
          rules,
          country,
          owner,
          effect.relation,
          effect.claimBelow,
        )
        return (
          chance * (plunder + plain(effect.success.effects)) +
          (1 - chance) * (caught + plain(effect.failure.effects))
        )
      })
      return each.reduce((sum, v) => sum + v, 0) / shores.length
    }
    case 'estrangement': {
      // Each victim equally likely, then each disguise: failure costs relations with both and perhaps claims.
      const { among, victims } = estrangementCast(state, rules, country, effect.targets)
      if (victims.length === 0 || among.length < 2) return 0
      const each = victims.map((victim) => {
        const chance = n(estrangementChance(state, rules, effect, victim))
        const disguises = among.filter((c) => c !== victim)
        const caught = disguises.map(
          (disguise) =>
            exposedScore(state, rules, country, victim, effect.exposed, effect.claimBelow) +
            exposedScore(state, rules, country, disguise, effect.exposed, effect.claimBelow),
        )
        const meanCaught = caught.reduce((sum, v) => sum + v, 0) / disguises.length
        return (
          chance * plain(effect.success.effects) +
          (1 - chance) * (meanCaught + plain(effect.failure.effects))
        )
      })
      return each.reduce((sum, v) => sum + v, 0) / victims.length
    }
    default:
      return 0
  }
}

/**
 * What being caught costs `country` with `other`: `relation` (negative) by its standing with them, and minus
 * `safety` when that leaves the relation below `claimBelow`, where they gain a claim on it.
 */
function exposedScore(
  state: GameState,
  rules: GameRules,
  country: string,
  other: string,
  relation: Fixed,
  claimBelow: Fixed,
): number {
  const { weights } = profileOf(state, rules, country)
  const claim = relationOf(state, country, other) + relation < claimBelow
  return (
    toNumber(relation) * toNumber(weights.relations) * standing(state, rules, country, other) -
    (claim ? toNumber(weights.safety) : 0)
  )
}

/**
 * Gold as months of `country`'s tax (at least 1 gold), the unit events and decisions price in, times its gold
 * weight. (Its net income would weigh an importer's gold many times over: Seirone's trade bill takes most of
 * its tax.)
 */
function goldScore(state: GameState, rules: GameRules, country: string, gold: Fixed): number {
  const month = Math.max(1, toNumber(monthOfTax(state, rules, country)))
  return (toNumber(gold) / month) * toNumber(profileOf(state, rules, country).weights.gold)
}

/**
 * The points a meter effect moves `country`'s meter toward its target band (minus away from it), a lean
 * adding its months, times its meter weight; 0 for a meter it doesn't steer. A regional meter moves in the
 * effect's region, or else the event's province's.
 */
function meterScore(
  state: GameState,
  rules: GameRules,
  country: string,
  effect: Extract<PlainEffect, { kind: 'meter' }>,
  targets: EventTargets,
): number {
  const profile = profileOf(state, rules, country)
  const target = profile.meter
  const m = metersOf(rules, country).find((x) => x.id === effect.meter)
  if (!target || target.id !== effect.meter || !m) return 0
  const region =
    effect.region ??
    (targets.province === null
      ? null
      : (rules.provinces.find((p) => p.key === targets.province)?.region ?? null))
  if (m.regional && region === null) return 0
  const now = meterValue(state, rules, country, effect.meter, m.regional ? region : null)
  if (now === null) return 0
  const lean = effect.lean ? effect.lean.perMonth * effect.lean.months : 0
  const after = Math.max(m.min, Math.min(m.max, now + effect.amount + lean))
  const { min, max } = meterTargetOf(state, country, target)
  const off = (v: Fixed) => (v < min ? min - v : v > max ? v - max : 0)
  return toNumber(off(now) - off(after)) * toNumber(profile.weights.meter)
}

/** +1 for a friend or federation fellow, −1 for a rival, 0 otherwise: by country, or by faction. */
function standing(state: GameState, rules: GameRules, country: string, other: string): number {
  const profile = profileOf(state, rules, country)
  if (rules.countries.includes(other)) {
    if (rivalOf(state, rules, country, other)) return -1
    if (isFriend(rules, profile, other) || isFederation(state, country, other)) return 1
    return 0
  }
  if (isRival(rules, profile, other)) return -1
  return isFriend(rules, profile, other) ? 1 : 0
}

/**
 * A claim's worth: its land weight once when it is on a country (or a faction with a country) `country` would
 * attack by its attacks rule; minus its safety weight when the claim is on itself.
 */
function claimScore(state: GameState, rules: GameRules, country: string, on: string): number {
  const { weights } = profileOf(state, rules, country)
  if (on === country) return -toNumber(weights.safety)
  const attacks = attacksOf(state, rules, country)
  if (attacks === 'never') return 0
  const targets = rules.countries.includes(on)
    ? [on]
    : rules.countries.filter((c) => c !== country && factionOf(rules, c) === on)
  const neighbours =
    attacks === 'rivalsAndNeighbours' ? landNeighbours(state, rules, country) : null
  const attacked = targets.some(
    (c) => rivalOf(state, rules, country, c) || (neighbours !== null && neighbours.has(c)),
  )
  return attacked ? toNumber(weights.land) : 0
}

/** Whether `country`'s side has fewer than 0 war points in a war it fights. */
function losing(state: GameState, rules: GameRules, country: string): boolean {
  return warsOf(state, country).some((war) => {
    const total = warPoints(state, rules, war).total
    return (sideIn(war, country) === 'attackers' ? total : -total) < 0
  })
}
