import { effectsScore } from './ai-choices'
import { expensesOf } from './economy-state'
import { profileOf, stageOf, type AiProfile, type MeterTarget, type Temperament } from './ai-rules'
import { strengthOf } from './ai-strength'
import type { Command } from './commands'
import { decisionProblems, NO_TARGETS } from './decisions'
import { nextFloat, seedDice } from './dice'
import { effectGold } from './event-effects'
import type { Decision } from './event-rules'
import { factionOf, whoMatches } from './faction-rules'
import { mulWide, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { meterRegions, meterValue } from './meters'
import { ownedBy } from './ownership'
import { inAnyWar } from './war'

// The AI's faction character: the temperament each country is given at the start, the band it steers its
// faction meter to, and the decisions it takes.

/** Mixed into the game's seed for the temperaments' own dice, so rolling them moves none of the game's. */
const TEMPERAMENT_DICE = 0x5eed7e3a

/**
 * `state` with a temperament for every country but the player whose profile has them, in country order, each
 * picked by its chances from dice of their own seeded from `seed`. With the AI off, `state` as it was.
 */
export function rollTemperaments(state: GameState, rules: GameRules, seed: number): GameState {
  if (!state.ai) return state
  let dice = seedDice(seed ^ TEMPERAMENT_DICE)
  const factions = { ...state.factions }
  for (const country of rules.countries) {
    if (country === state.player || factions[country] === undefined) continue
    const kinds = profileOf(state, rules, country).habits.temperament?.kinds
    if (!kinds || kinds.length === 0) continue
    const [roll, next] = nextFloat(dice)
    dice = next
    let running = 0
    let chosen = kinds[kinds.length - 1]!
    for (const kind of kinds) {
      running += kind.chance
      if (roll * ONE < running) {
        chosen = kind
        break
      }
    }
    factions[country] = { ...factions[country], temperament: chosen.id }
  }
  return { ...state, factions }
}

/** `country`'s temperament, or null: the player's, or one whose profile has none. */
export function temperamentOf(
  state: GameState,
  rules: GameRules,
  country: string,
): Temperament | null {
  const id = state.factions[country]?.temperament
  if (id === undefined) return null
  return profileOf(state, rules, country).habits.temperament?.kinds.find((k) => k.id === id) ?? null
}

/** Whom `country` declares war on: its stage's rule, else its temperament's, else its profile's. */
export function attacksOf(
  state: GameState,
  rules: GameRules,
  country: string,
): AiProfile['attacks'] {
  return (
    stageOf(state, rules, country)?.attacks ??
    temperamentOf(state, rules, country)?.attacks ??
    profileOf(state, rules, country).attacks
  )
}

/** The band `country` steers `target`'s meter to now: its war band while it fights a war, if it has one. */
export function meterTargetOf(
  state: GameState,
  country: string,
  target: MeterTarget,
): { min: Fixed; max: Fixed } {
  if (target.war && inAnyWar(state, country)) return { min: target.war.min, max: target.war.max }
  return { min: target.min, max: target.max }
}

/** Scores this close count as a tie. */
const TIE = 1e-9

const take = (decision: string): Command => ({ type: 'takeDecision', decision })

/**
 * `country`'s decision at its think, or null: the first its temperament names that it may take (and, with a
 * strength ratio, is strong enough for), else the one its profile scores highest above 0, either leaving its
 * gold at or above `reserveMonths` of last month's expenses. None while its meter is in danger: the crisis
 * takes the decision step then.
 */
export function decisionMove(state: GameState, rules: GameRules, country: string): Command | null {
  if (inMeterDanger(state, rules, country)) return null
  const floor = rules.ai.reserveMonths * expensesOf(state, country)
  for (const named of temperamentOf(state, rules, country)?.decisions ?? []) {
    const decision = rules.decisions.find((d) => d.id === named.id)
    if (!decision || !canTake(state, rules, country, decision, floor)) continue
    if (
      named.strengthRatio !== undefined &&
      !strongEnough(state, rules, country, named.strengthRatio)
    )
      continue
    return take(decision.id)
  }
  return bestDecision(state, rules, country, floor, (score) => score > 0)
}

/**
 * With `country`'s meter below its target band or in its danger band, the decision that moves the meter toward
 * its target and scores highest, though it spend below the reserve (never below 0); otherwise null.
 */
export function meterCrisisMove(
  state: GameState,
  rules: GameRules,
  country: string,
): Command | null {
  if (!belowMeterTarget(state, rules, country) && !inMeterDanger(state, rules, country)) return null
  const meter = profileOf(state, rules, country).meter!.id
  const moves = (decision: Decision) =>
    effectsScore(
      state,
      rules,
      country,
      decision.effects.filter((e) => e.kind === 'meter' && e.meter === meter),
      NO_TARGETS,
    ) > 0
  return bestDecision(state, rules, country, 0, () => true, moves)
}

/**
 * The decision `country` may take leaving at least `floor` gold that its profile scores highest of those
 * `fits` (and `wanted` admits by score), or null. A decision any of its profile's temperaments names is left to
 * that temperament.
 */
function bestDecision(
  state: GameState,
  rules: GameRules,
  country: string,
  floor: Fixed,
  wanted: (score: number) => boolean,
  fits: (decision: Decision) => boolean = () => true,
): Command | null {
  const named = new Set(
    (profileOf(state, rules, country).habits.temperament?.kinds ?? []).flatMap((k) =>
      k.decisions.map((d) => d.id),
    ),
  )
  let best: Decision | null = null
  let bestScore = 0
  for (const decision of rules.decisions) {
    if (named.has(decision.id) || !whoMatches(rules, decision.who, country)) continue
    if (!canTake(state, rules, country, decision, floor) || !fits(decision)) continue
    const score = effectsScore(state, rules, country, decision.effects, NO_TARGETS)
    if (!wanted(score)) continue
    if (best === null || score > bestScore + TIE) {
      best = decision
      bestScore = score
    }
  }
  return best === null ? null : take(best.id)
}

/** Whether `country` may take `decision` now and keep at least `floor` gold after paying for it. */
function canTake(
  state: GameState,
  rules: GameRules,
  country: string,
  decision: Decision,
  floor: Fixed,
): boolean {
  if (decisionProblems(state, rules, country, decision).length > 0) return false
  const gold = decision.effects.reduce(
    (sum, e) => (e.kind === 'gold' ? sum + effectGold(state, rules, country, NO_TARGETS, e) : sum),
    0,
  )
  return state.countries[country]!.stock.gold + gold >= floor
}

/** Whether `country`'s strength is at least `ratio` times the strongest other of its faction with land. */
function strongEnough(state: GameState, rules: GameRules, country: string, ratio: Fixed): boolean {
  const faction = factionOf(rules, country)
  let strongest = 0
  for (const other of rules.countries) {
    if (other === country || faction === null || factionOf(rules, other) !== faction) continue
    if (ownedBy(state, rules, other).length === 0) continue
    strongest = Math.max(strongest, strengthOf(state, rules, [other]))
  }
  return strengthOf(state, rules, [country]) >= mulWide(ratio, strongest)
}

/**
 * Whether `country`'s steered meter is in its danger band: below `danger.below` or above `danger.above`, in
 * any region for a regional meter.
 */
export function inMeterDanger(state: GameState, rules: GameRules, country: string): boolean {
  const danger = profileOf(state, rules, country).meter?.danger
  if (!danger) return false
  return steeredValues(state, rules, country).some(
    (v) =>
      (danger.below !== undefined && v < danger.below) ||
      (danger.above !== undefined && v > danger.above),
  )
}

/**
 * Whether `country`'s steered meter is below its target band (its war band while at war), in any region for a
 * regional meter.
 */
export function belowMeterTarget(state: GameState, rules: GameRules, country: string): boolean {
  const target = profileOf(state, rules, country).meter
  if (!target) return false
  const { min } = meterTargetOf(state, country, target)
  return steeredValues(state, rules, country).some((v) => v < min)
}

/** The values of `country`'s steered meter: one for a country meter, one per region for a regional one. */
function steeredValues(state: GameState, rules: GameRules, country: string): Fixed[] {
  const target = profileOf(state, rules, country).meter
  if (!target) return []
  const regions = meterRegions(state, rules, country, target.id)
  return (regions.length > 0 ? regions : [null])
    .map((r) => meterValue(state, rules, country, target.id, r))
    .filter((v): v is Fixed => v !== null)
}
