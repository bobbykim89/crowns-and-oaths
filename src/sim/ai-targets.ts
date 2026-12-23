import { attacksOf } from './ai-factions'
import { isNamed, neighboursOf, profileOf, rivalOf, stageOf } from './ai-rules'
import { strengthOf } from './ai-strength'
import { hasTreaty, isFederation } from './diplomacy'
import { nextFloat } from './dice'
import { mulWide, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { mayEnter } from './army-paths'
import { ownedBy, provinceWeight } from './ownership'
import { atWar, hasClaim, oldClaim, onSameSide, truceBetween, warsOf } from './war'
import { BLOCKING_TREATIES, warSides, wouldJoin } from './war-sides'

// Whom the AI means to take land from: the targets it may attack, ranked, kept to those within reach.

/** The countries holding a province on `country`'s land border. */
export function landNeighbours(state: GameState, rules: GameRules, country: string): Set<string> {
  const mine = new Set(ownedBy(state, rules, country).map((p) => p.key))
  const found = new Set<string>()
  for (const p of rules.provinces) {
    if (!mine.has(p.key)) continue
    for (const n of p.neighbors) {
      const owner = state.provinces[n]?.owner
      if (owner && owner !== country) found.add(owner)
    }
  }
  return found
}

/**
 * Whether `country`'s armies could march by land from one of its provinces into one of `target`'s, through
 * land they may enter once at war with `target`.
 */
function landPath(state: GameState, rules: GameRules, country: string, target: string): boolean {
  const neighbours = neighboursOf(rules)
  const open = (key: string) =>
    state.provinces[key]?.owner === target || mayEnter(state, rules, country, key)
  const queue = ownedBy(state, rules, country).map((p) => p.key)
  const seen = new Set(queue)
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!
    if (state.provinces[at]?.owner === target) return true
    for (const next of neighbours.get(at) ?? []) {
      if (seen.has(next) || !open(next)) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return false
}

/** Σ war-point weight of `target`'s provinces bordering `country`'s. */
function borderWeight(state: GameState, rules: GameRules, country: string, target: string): number {
  const mine = new Set(ownedBy(state, rules, country).map((p) => p.key))
  return ownedBy(state, rules, target)
    .filter((p) => p.neighbors.some((n) => mine.has(n)))
    .reduce((sum, p) => sum + provinceWeight(state, rules, p.key), 0)
}

/**
 * The strength of the two sides a war of `country` on `target` would have: the sides as `warSides` places them,
 * with each player it would ask counted where the joining rule says it would go.
 */
export function sideStrengths(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): { ours: Fixed; theirs: Fixed } {
  const sides = warSides(state, rules, country, target)
  const asked = (side: readonly string[], other: readonly string[]) =>
    sides.asked
      .filter((a) => side.includes(a.caller) && wouldJoin(state, rules, a.country, a.caller, other))
      .map((a) => a.country)
  const attackers = [...sides.attackers, ...asked(sides.attackers, sides.defenders)]
  const defenders = [...sides.defenders, ...asked(sides.defenders, sides.attackers)]
  return {
    ours: strengthOf(state, rules, attackers),
    theirs: strengthOf(state, rules, defenders),
  }
}

/** Whether `target` is fighting a war (one with someone else, for a caller not at war with it). */
export function busy(state: GameState, target: string): boolean {
  return warsOf(state, target).length > 0
}

/** The lead `country` needs over `target`'s side to declare: its profile's ratio, discounted while `target` is busy. */
export function requiredRatio(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): Fixed {
  const ratio = profileOf(state, rules, country).ratio
  return busy(state, target) ? mulWide(ratio, rules.ai.busyRatio) : ratio
}

/**
 * Whether `country`'s side holds at least `reachShare` of the strength it needs to declare on `target`, or is at
 * least as strong as `target`'s side.
 */
export function withinReach(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): boolean {
  const { ours, theirs } = sideStrengths(state, rules, country, target)
  const needed = mulWide(requiredRatio(state, rules, country, target), theirs)
  // At parity or better it is always within reach, so recruiting can carry it from there to the lead.
  return ours > 0 && (ours >= theirs || ours >= mulWide(rules.ai.reachShare, needed))
}

/** Whether `country` treats `other` as a rival for war: one of its rivals, or the holder of land it holds an old claim on. */
export function rivalForWar(
  state: GameState,
  rules: GameRules,
  country: string,
  other: string,
): boolean {
  return rivalOf(state, rules, country, other) || oldClaim(state, rules, country, other)
}

/**
 * The country `country` means to take land from, or null. Eligible: its rivals, the holders of land it holds an
 * old claim on, and (for `rivalsAndNeighbours`) its land neighbours, holding land, not under truce, at war or
 * fighting beside it, not a treaty partner or federation fellow, and reachable by land. A stage's `only` narrows
 * them to the countries it names and the holders of land in its claimed regions, while a country it names holds land. Each is scored by
 * border weight, a rival's (or old claim's holder's) counted twice, and only those within reach are kept: first
 * those it holds a claim on, is justifying one on or is damaging relations with, else any; the best score wins. Ties go to the dice, read
 * without rolling them (a think is a pure choice; the next roll is the same).
 */
export function warTarget(state: GameState, rules: GameRules, country: string): string | null {
  const attacks = attacksOf(state, rules, country)
  if (attacks === 'never') return null
  const neighbours =
    attacks === 'rivalsAndNeighbours' ? landNeighbours(state, rules, country) : new Set()
  const stage = stageOf(state, rules, country)
  const targets = stage?.targets
  const holdsLand = (c: string) =>
    state.countries[c] !== undefined && ownedBy(state, rules, c).length > 0
  // A stage's `only` also takes whoever holds land in its claimed regions, and lapses once no country it names
  // holds land, so a stage never leaves a country with nothing it may ever attack.
  const only =
    targets?.only &&
    rules.countries.some((c) => c !== country && isNamed(rules, targets.only!, c) && holdsLand(c))
      ? targets.only
      : null
  const claimed = new Set(stage?.claims ?? [])
  const holdsClaimed = (c: string) =>
    claimed.size > 0 && ownedBy(state, rules, c).some((p) => claimed.has(p.region))
  const scored: { target: string; score: number; claimed: boolean }[] = []
  for (const c of rules.countries) {
    if (c === country || state.countries[c] === undefined) continue
    if (only && !isNamed(rules, only, c) && !holdsClaimed(c)) continue
    if (targets?.busyOnly && !busy(state, c)) continue
    const rival = rivalForWar(state, rules, country, c)
    if (!rival && !neighbours.has(c)) continue
    if (ownedBy(state, rules, c).length === 0) continue
    if (truceBetween(state, country, c) !== null || atWar(state, country, c)) continue
    if (onSameSide(state, country, c) || isFederation(state, country, c)) continue
    // A rival's non-aggression pact is broken to declare; any other binding treaty holds.
    const binding = BLOCKING_TREATIES.filter((t) => !(rival && t === 'nonAggression'))
    if (binding.some((t) => hasTreaty(state, rules, t, country, c))) continue
    if (!landPath(state, rules, country, c)) continue
    if (!withinReach(state, rules, country, c)) continue
    const claimed =
      hasClaim(state, rules, country, c) ||
      state.war.justifying.some((j) => j.country === country && j.on === c) ||
      state.diplomacy.actions.some((a) => a.from === country && a.to === c && a.kind === 'damage')
    scored.push({
      target: c,
      score: borderWeight(state, rules, country, c) * (rival ? 2 : 1),
      claimed,
    })
  }
  const claimedFirst = scored.some((s) => s.claimed) ? scored.filter((s) => s.claimed) : scored
  // A stage's `first` win over the best score among those.
  const named = claimedFirst.filter(
    (s) => targets?.first.length && isNamed(rules, targets.first, s.target),
  )
  const preferred = named.length > 0 ? named : claimedFirst
  if (preferred.length === 0) return null
  const best = Math.max(...preferred.map((s) => s.score))
  const tied = preferred.filter((s) => s.score === best)
  const [roll] = nextFloat(state.dice)
  return tied[Math.floor(roll * tied.length)]!.target
}
