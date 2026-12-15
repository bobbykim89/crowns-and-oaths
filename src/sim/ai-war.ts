import { isFriend, isRival, profileOf } from './ai-rules'
import { strengthOf } from './ai-strength'
import type { Command } from './commands'
import { hasTreaty, isFederation, relationOf, wholePoints } from './diplomacy'
import { nextFloat } from './dice'
import { mulWide } from './fixed'
import type { GameRules, GameState } from './game'
import { armyUpkeep } from './military'
import { mayEnter } from './army-paths'
import { ownedBy, provinceWeight } from './ownership'
import { pointsFor } from './peace'
import { atWar, hasClaim, onSameSide, sideIn, truceBetween, warsOf } from './war'
import { BLOCKING_TREATIES, warSides } from './war-sides'

// The AI's road to war at its think: it sours its relationship with the country it means to take land from,
// improves it with its friends, justifies a claim, and declares when its side is strong enough.

/** The relationship a friend is improved up to. */
const FRIENDLY = 70

/** The countries holding a province on `country`'s land border. */
function landNeighbours(state: GameState, rules: GameRules, country: string): Set<string> {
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
  const neighbours = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
  const open = (key: string) =>
    state.provinces[key]?.owner === target || mayEnter(state, rules, country, key)
  const queue = ownedBy(state, rules, country).map((p) => p.key)
  const seen = new Set(queue)
  while (queue.length > 0) {
    const at = queue.shift()!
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
 * The country `country` means to take land from, or null: among its rivals (and, for `rivalsAndNeighbours`,
 * its land neighbours) holding land, not under truce, at war or fighting beside it, not a treaty partner or
 * federation fellow, and reachable by land; the most border weight wins, a rival's counted twice. Ties go to
 * the dice, read without rolling them (a think is a pure choice; the next roll is the same).
 */
export function warTarget(state: GameState, rules: GameRules, country: string): string | null {
  const profile = profileOf(rules, country)
  if (profile.attacks === 'never') return null
  const neighbours =
    profile.attacks === 'rivalsAndNeighbours' ? landNeighbours(state, rules, country) : new Set()
  const scored: { target: string; score: number }[] = []
  for (const c of rules.countries) {
    if (c === country || state.countries[c] === undefined) continue
    const rival = isRival(rules, profile, c)
    if (!rival && !neighbours.has(c)) continue
    if (ownedBy(state, rules, c).length === 0) continue
    if (truceBetween(state, country, c) !== null || atWar(state, country, c)) continue
    if (onSameSide(state, country, c) || isFederation(state, country, c)) continue
    if (BLOCKING_TREATIES.some((t) => hasTreaty(state, rules, t, country, c))) continue
    if (!landPath(state, rules, country, c)) continue
    const score = borderWeight(state, rules, country, c) * (rival ? 2 : 1)
    scored.push({ target: c, score })
  }
  if (scored.length === 0) return null
  const best = Math.max(...scored.map((s) => s.score))
  const tied = scored.filter((s) => s.score === best)
  const [roll] = nextFloat(state.dice)
  return tied[Math.floor(roll * tied.length)]!.target
}

/**
 * Whether `country` is ready to declare on `target`: its side (by the joining rules) has armies and at least
 * its profile's ratio of the target side's strength, it is losing no war, its gold covers `reserveMonths` of
 * its armies' upkeep, and its stability is at least `minStability`.
 */
export function readyForWar(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): boolean {
  const here = state.countries[country]
  if (!here) return false
  const { reserveMonths, minStability } = rules.ai
  if (here.stability < minStability) return false
  const upkeep = Object.values(state.military.armies)
    .filter((a) => a.country === country)
    .reduce((sum, a) => sum + armyUpkeep(rules, a), 0)
  if (here.stock.gold < reserveMonths * upkeep) return false
  for (const war of warsOf(state, country)) {
    if (pointsFor(state, rules, war, sideIn(war, country)!) < 0) return false
  }
  const sides = warSides(state, rules, country, target)
  const ours = strengthOf(state, rules, sides.attackers)
  const theirs = strengthOf(state, rules, sides.defenders)
  return ours > 0 && ours >= mulWide(profileOf(rules, country).ratio, theirs)
}

/**
 * The relationship below which both a claim and a declaration are open: the lower of their two limits, in
 * whole points.
 */
const souredBelow = (rules: GameRules) =>
  Math.min(rules.military.war.claims.below, rules.military.war.declare.below)

/**
 * `country`'s moves toward war this think, in order. Power refills for one running action at a time, so: a
 * damage action on anyone but the target stops; the target is damaged while the relationship is too high
 * for a claim (an improve running beside it stops), else a claim is justified (none held, none being
 * justified; skipped by a profile that declares without one), else war is declared when ready. With no
 * damage running, the lowest friend below 70 is improved, and an improve that reached 70 stops.
 */
export function warMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const profile = profileOf(rules, country)
  const target = warTarget(state, rules, country)
  const running = state.diplomacy.actions.filter((a) => a.from === country)
  const moves: Command[] = []
  const stop = (to: string) => moves.push({ type: 'relationAction', target: to, action: 'stop' })
  const souring =
    target !== null && wholePoints(relationOf(state, country, target)) >= souredBelow(rules)
  for (const a of running) {
    const stale =
      a.kind === 'damage'
        ? a.to !== target
        : souring || wholePoints(relationOf(state, country, a.to)) >= FRIENDLY
    if (stale) stop(a.to)
  }
  const kept = running.filter((a) => !moves.some((m) => 'target' in m && m.target === a.to))
  if (souring) {
    if (!kept.some((a) => a.kind === 'damage')) {
      moves.push({ type: 'relationAction', target: target!, action: 'damage' })
    }
  } else if (kept.length === 0) {
    const friend = lowestFriend(state, rules, country)
    if (friend !== null) moves.push({ type: 'relationAction', target: friend, action: 'improve' })
  }
  if (target === null || souring) return moves
  const claimed = hasClaim(state, rules, country, target)
  const justifying = state.war.justifying.some((j) => j.country === country)
  if (!claimed && !profile.withoutClaim) {
    if (!justifying) moves.push({ type: 'justifyClaim', target })
    return moves
  }
  if (readyForWar(state, rules, country, target)) moves.push({ type: 'declareWar', target })
  return moves
}

/** The friend `country` stands lowest with, below 70 and not at war with it; ties to the first listed. */
function lowestFriend(state: GameState, rules: GameRules, country: string): string | null {
  const profile = profileOf(rules, country)
  let best: { c: string; points: number } | null = null
  for (const c of rules.countries) {
    if (c === country || state.countries[c] === undefined || !isFriend(rules, profile, c)) continue
    if (atWar(state, country, c)) continue
    const points = wholePoints(relationOf(state, country, c))
    if (points >= FRIENDLY) continue
    if (best === null || points < best.points) best = { c, points }
  }
  return best?.c ?? null
}
