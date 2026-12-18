import { attacksOf } from './ai-factions'
import { lowestMeterValue } from './meters'
import { isFriend, profileOf, rivalOf } from './ai-rules'
import { neighboursOf } from './ai-armies'
import { strengthOf } from './ai-strength'
import type { Command } from './commands'
import { hasTreaty, isFederation, relationOf, wholePoints } from './diplomacy'
import { nextFloat } from './dice'
import { fixed, mulWide } from './fixed'
import type { GameRules, GameState } from './game'
import { armyUpkeep } from './military'
import { mayEnter } from './army-paths'
import { ownedBy, provinceWeight } from './ownership'
import { leaderOf, otherSideOf, pointsFor, takeable, type PeaceOffer } from './peace'
import {
  atWar,
  hasClaim,
  onSameSide,
  sideIn,
  truceBetween,
  warsOf,
  type PeaceTermId,
  type War,
} from './war'
import { treatyWants } from './ai-diplomacy'
import { acceptance, breakTreaty } from './treaties'
import { warCommandRefusal } from './war-commands'
import { BLOCKING_TREATIES, warSides, wouldJoin } from './war-sides'

// The AI's road to war at its think: it sours its relationship with the country it means to take land from,
// improves it with its friends, justifies a claim, and declares when its side is strong enough.

/** The relationship a friend is improved up to. */
const FRIENDLY = 70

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
 * The country `country` means to take land from, or null: among its rivals (and, for `rivalsAndNeighbours`,
 * its land neighbours) holding land, not under truce, at war or fighting beside it, not a treaty partner or
 * federation fellow, and reachable by land; the most border weight wins, a rival's counted twice. Ties go to
 * the dice, read without rolling them (a think is a pure choice; the next roll is the same).
 */
export function warTarget(state: GameState, rules: GameRules, country: string): string | null {
  const attacks = attacksOf(state, rules, country)
  if (attacks === 'never') return null
  const neighbours =
    attacks === 'rivalsAndNeighbours' ? landNeighbours(state, rules, country) : new Set()
  const scored: { target: string; score: number }[] = []
  for (const c of rules.countries) {
    if (c === country || state.countries[c] === undefined) continue
    const rival = rivalOf(state, rules, country, c)
    if (!rival && !neighbours.has(c)) continue
    if (ownedBy(state, rules, c).length === 0) continue
    if (truceBetween(state, country, c) !== null || atWar(state, country, c)) continue
    if (onSameSide(state, country, c) || isFederation(state, country, c)) continue
    // A rival's non-aggression pact is broken to declare; any other binding treaty holds.
    const binding = BLOCKING_TREATIES.filter((t) => !(rival && t === 'nonAggression'))
    if (binding.some((t) => hasTreaty(state, rules, t, country, c))) continue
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
 * Whether `country` is ready to declare on `target`: its steered meter at or above its `warFrom` (its lowest
 * region's, for a regional one), its side (by the joining rules) has armies and at least
 * its profile's ratio of the target side's strength, it is losing no war, its gold covers `reserveMonths` of
 * its armies' upkeep, its stability is at least `minStability`, and its manpower pool holds at least
 * `warManpower` of its maximum.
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
  // A profile that holds its meter first declares nothing while it is below `warFrom` (anywhere).
  const meter = profileOf(rules, country).meter
  if (meter?.warFrom !== undefined) {
    const lowest = lowestMeterValue(state, rules, country, meter.id)
    if (lowest !== null && lowest < meter.warFrom) return false
  }
  if (here.manpowerPool < mulWide(fixed(here.manpower), rules.ai.warManpower)) return false
  const upkeep = Object.values(state.military.armies)
    .filter((a) => a.country === country)
    .reduce((sum, a) => sum + armyUpkeep(rules, a), 0)
  if (here.stock.gold < reserveMonths * upkeep) return false
  for (const war of warsOf(state, country)) {
    if (pointsFor(state, rules, war, sideIn(war, country)!) < 0) return false
  }
  const sides = warSides(state, rules, country, target)
  // The player, asked rather than placed, counts where the joining rule says it would go.
  const asked = (side: readonly string[], other: readonly string[]) =>
    sides.asked
      .filter((a) => side.includes(a.caller) && wouldJoin(state, rules, a.country, a.caller, other))
      .map((a) => a.country)
  const attackers = [...sides.attackers, ...asked(sides.attackers, sides.defenders)]
  const defenders = [...sides.defenders, ...asked(sides.defenders, sides.attackers)]
  const ours = strengthOf(state, rules, attackers)
  const theirs = strengthOf(state, rules, defenders)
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
  // The wants falling short of acceptance, worked out once and only when needed.
  let shortList: ReturnType<typeof shortWants> | undefined
  const short = () => (shortList ??= shortWants(state, rules, country, () => target))
  for (const a of running) {
    const points = wholePoints(relationOf(state, country, a.to))
    const stale =
      a.kind === 'damage'
        ? a.to !== target
        : souring ||
          points >= 100 ||
          (points >= FRIENDLY && !short().some((w) => w.partner === a.to))
    if (stale) stop(a.to)
  }
  const kept = running.filter((a) => !moves.some((m) => 'target' in m && m.target === a.to))
  if (souring) {
    if (!kept.some((a) => a.kind === 'damage')) {
      moves.push({ type: 'relationAction', target: target!, action: 'damage' })
    }
  } else if (kept.length === 0) {
    const friend = improveTarget(state, rules, country, short())
    if (friend !== null) moves.push({ type: 'relationAction', target: friend, action: 'improve' })
  }
  if (target === null || souring) return moves
  const claimed = hasClaim(state, rules, country, target)
  const justifying = state.war.justifying.some((j) => j.country === country)
  if (!claimed && !profile.withoutClaim) {
    if (!justifying) moves.push({ type: 'justifyClaim', target })
    return moves
  }
  if (readyForWar(state, rules, country, target)) {
    if (hasTreaty(state, rules, 'nonAggression', country, target)) {
      // The pact is broken only for a war it can declare at once (the power, the relationship and the rest)
      // and is still ready for once the break has cost it standing with its allies.
      const broken = breakTreaty(state, rules, country, target, 'nonAggression')
      const declare: Command = { type: 'declareWar', target }
      if (warCommandRefusal(broken, rules, country, declare) !== null) return moves
      if (!readyForWar(broken, rules, country, target)) return moves
      moves.push({ type: 'breakTreaty', target, treaty: 'nonAggression' })
    }
    moves.push({ type: 'declareWar', target })
  }
  return moves
}

/** `country`'s treaty wants whose acceptance falls short of 0, the relationship below 100, closest to 0 first. */
function shortWants(
  state: GameState,
  rules: GameRules,
  country: string,
  target: () => string | null,
) {
  return treatyWants(state, rules, country, target)
    .filter((w) => wholePoints(relationOf(state, country, w.partner)) < 100)
    .map((w) => ({ ...w, total: acceptance(state, rules, country, w.partner, w.treaty).total }))
    .filter((w) => w.total < 0)
    .sort((a, b) => b.total - a.total)
}

/**
 * Whom `country` improves its relationship with: the partner of the treaty it wants that falls shortest of
 * acceptance, closest to 0 (ties to the first wanted); else the friend it stands lowest with, below 70, neither
 * at war with it nor its rival (ties to the first listed).
 */
function improveTarget(
  state: GameState,
  rules: GameRules,
  country: string,
  short: ReturnType<typeof shortWants>,
): string | null {
  if (short.length > 0) return short[0]!.partner
  const profile = profileOf(rules, country)
  let best: { c: string; points: number } | null = null
  for (const c of rules.countries) {
    if (c === country || state.countries[c] === undefined || !isFriend(rules, profile, c)) continue
    if (atWar(state, country, c) || rivalOf(state, rules, country, c)) continue
    const points = wholePoints(relationOf(state, country, c))
    if (points >= FRIENDLY) continue
    if (best === null || points < best.points) best = { c, points }
  }
  return best?.c ?? null
}

/** The terms a demand may hold, in a trader's order. */
const TRADE_TERMS: readonly PeaceTermId[] = ['reparations', 'guaranteedTrade']

/**
 * What `country`, leading its side at `demandAt` points or more, demands: its items in its profile's order
 * (provinces it may take by weight, highest first, then reparations and guaranteed trade; a trader the terms
 * first), each added while the offer stays one it may make (to an AI: one the enemy signs; to the player: one
 * its points pay for). Null when nothing could be added.
 */
export function peaceDemand(
  state: GameState,
  rules: GameRules,
  country: string,
  war: War,
): PeaceOffer | null {
  const side = sideIn(war, country)!
  const order = new Map(rules.provinces.map((p, i) => [p.key, i]))
  const provinces = [...takeable(state, rules, war, side)].sort(
    (a, b) =>
      provinceWeight(state, rules, b) - provinceWeight(state, rules, a) ||
      order.get(a)! - order.get(b)!,
  )
  type Item = { province: string } | { term: PeaceTermId }
  const lands: Item[] = provinces.map((province) => ({ province }))
  const terms: Item[] = TRADE_TERMS.map((term) => ({ term }))
  const items =
    profileOf(rules, country).prefers === 'trade' ? [...terms, ...lands] : [...lands, ...terms]
  let offer: PeaceOffer = { war: war.id, provinces: [], terms: [] }
  for (const item of items) {
    const next: PeaceOffer =
      'province' in item
        ? { ...offer, provinces: [...offer.provinces, item.province] }
        : { ...offer, terms: [...offer.terms, item.term] }
    if (warCommandRefusal(state, rules, country, { type: 'offerPeace', ...next }) === null)
      offer = next
  }
  return offer.provinces.length + offer.terms.length > 0 ? offer : null
}

/** Whether `country` would end `war` with nothing: beaten to `whiteAt`, or unsteady. */
function wantsWhitePeace(state: GameState, rules: GameRules, country: string, war: War): boolean {
  const { whiteAt, whiteStability } = rules.ai.peace
  return (
    pointsFor(state, rules, war, sideIn(war, country)!) <= whiteAt ||
    state.countries[country]!.stability < whiteStability
  )
}

/**
 * Whether `country`, fighting in `war` under another's lead, would leave it: its side is losing, none of its
 * own land is held by the enemy (the enemy leader would hold out for the main peace), and it doesn't border
 * the enemy leader.
 */
function wantsToLeave(state: GameState, rules: GameRules, country: string, war: War): boolean {
  const side = sideIn(war, country)!
  if (pointsFor(state, rules, war, side) >= 0) return false
  const enemies = war.sides[otherSideOf(side)]
  const own = ownedBy(state, rules, country)
  const held = own.some((p) => {
    const occupier = state.provinces[p.key]?.occupier
    return occupier != null && enemies.includes(occupier)
  })
  return !held && !landNeighbours(state, rules, country).has(leaderOf(war, otherSideOf(side)))
}

/**
 * `country`'s peace moves for each of its wars: a leader at `demandAt` or more demands what it may take, else
 * one that wants it offers white peace; a follower that wants to leave asks for a separate peace. An offer to
 * an AI that won't sign is refused and costs nothing; the player is asked at most each `askAgainMonths`.
 */
export function peaceMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const moves: Command[] = []
  for (const war of warsOf(state, country)) {
    // A capitulated war waits only for the winner's terms (the player's: an AI winner made peace at once).
    if (war.capitulated !== undefined) continue
    const leads = country === war.attacker || country === war.defender
    if (!leads) {
      if (wantsToLeave(state, rules, country, war))
        moves.push({ type: 'separatePeace', war: war.id })
      continue
    }
    const side = sideIn(war, country)!
    const points = pointsFor(state, rules, war, side)
    // The enemy leader's support at the line where terms open, when points alone don't.
    const tired =
      state.countries[leaderOf(war, otherSideOf(side))]!.support.value <=
      rules.military.war.support.termsAt
    const demand =
      points >= rules.ai.peace.demandAt || tired ? peaceDemand(state, rules, country, war) : null
    if (demand !== null) moves.push({ type: 'offerPeace', ...demand })
    else if (wantsWhitePeace(state, rules, country, war)) {
      moves.push({ type: 'offerPeace', war: war.id, provinces: [], terms: [] })
    }
  }
  return moves
}
