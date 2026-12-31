import { lowestMeterValue } from './meters'
import { isFriend, profileOf, rivalOf } from './ai-rules'
import type { Command } from './commands'
import { hasTreaty, improveBlockedUntil, insultAgainOn, relationOf, wholePoints } from './diplomacy'
import { diplomacyRefusal } from './diplomacy-commands'
import { fixed, mulWide } from './fixed'
import type { GameRules, GameState } from './game'
import { armyUpkeep } from './military'
import { ownedBy, provinceWeight } from './ownership'
import { leaderOf, otherSideOf, pointsFor, takeable, type PeaceOffer } from './peace'
import { atWar, hasClaim, sideIn, warsOf, type PeaceTermId, type War } from './war'
import { treatyWants } from './ai-diplomacy'
import { landNeighbours, requiredRatio, sideStrengths, warTarget } from './ai-targets'
import { acceptance, breakTreaty } from './treaties'
import { warCommandRefusal } from './war-commands'

export { landNeighbours, warTarget } from './ai-targets'

// The AI's road to war at its think: it sours its relationship with the country it means to take land from,
// improves it with its friends, justifies a claim, and declares when its side is strong enough.

/** The relationship a friend is improved up to. */
const FRIENDLY = 70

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
  const meter = profileOf(state, rules, country).meter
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
  // The player, asked rather than placed, counts where the joining rule says it would go.
  const { ours, theirs } = sideStrengths(state, rules, country, target)
  return ours > 0 && ours >= mulWide(requiredRatio(state, rules, country, target), theirs)
}

/**
 * The relationship below which both a claim and a declaration are open: the lower of their two limits, in
 * whole points.
 */
const souredBelow = (rules: GameRules) =>
  Math.min(rules.military.war.claims.below, rules.military.war.declare.below)

/**
 * Whether `country` should hold its damage on `target` to save for an insult: the target is improving toward
 * it (so damage only cancels that improve), and only power keeps the insult back (its wait since the last
 * insult has passed).
 */
function savingForInsult(
  state: GameState,
  rules: GameRules,
  country: string,
  target: string,
): boolean {
  if (insultAgainOn(state, rules, country, target) !== null) return false
  if (state.countries[country]!.diplomaticPower >= rules.diplomacy.insult.cost) return false
  return state.diplomacy.actions.some(
    (a) => a.from === target && a.to === country && a.kind === 'improve',
  )
}

/**
 * `country`'s moves toward war this think, in order. Power refills for one running action at a time, so: a
 * damage action on anyone but the target stops; the target is insulted (when it may be) and damaged while
 * the relationship is too high for a claim (an improve running beside it stops), the damage held while it
 * saves for an insult the target's improve makes worth more (see `savingForInsult`), else a claim is justified
 * (none held, none being justified; skipped by a profile that declares without one), else war is declared
 * when ready. With no damage running, the lowest friend below 70 is improved (never one whose insult blocks
 * it), and an improve that reached 70 stops.
 */
export function warMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const profile = profileOf(state, rules, country)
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
    const insult: Command = { type: 'insult', target: target! }
    if (diplomacyRefusal(state, rules, country, insult) === null) moves.push(insult)
    else if (savingForInsult(state, rules, country, target!)) {
      // The target's improve cancels any damage: the power goes to the insult instead.
      if (kept.some((a) => a.kind === 'damage')) stop(target!)
      return moves
    }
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

/**
 * `country`'s treaty wants whose acceptance falls short of 0, the relationship below 100 and the partner's insult
 * not blocking an improve, closest to 0 first.
 */
function shortWants(
  state: GameState,
  rules: GameRules,
  country: string,
  target: () => string | null,
) {
  return treatyWants(state, rules, country, target)
    .filter((w) => wholePoints(relationOf(state, country, w.partner)) < 100)
    .filter((w) => improveBlockedUntil(state, rules, country, w.partner) === null)
    .map((w) => ({ ...w, total: acceptance(state, rules, country, w.partner, w.treaty).total }))
    .filter((w) => w.total < 0)
    .sort((a, b) => b.total - a.total)
}

/**
 * Whom `country` improves its relationship with: the partner of the treaty it wants that falls shortest of
 * acceptance, closest to 0 (ties to the first wanted); else the friend it stands lowest with, below 70, neither
 * at war with it, its rival, nor blocking it with an insult (ties to the first listed).
 */
function improveTarget(
  state: GameState,
  rules: GameRules,
  country: string,
  short: ReturnType<typeof shortWants>,
): string | null {
  if (short.length > 0) return short[0]!.partner
  const profile = profileOf(state, rules, country)
  let best: { c: string; points: number } | null = null
  for (const c of rules.countries) {
    if (c === country || state.countries[c] === undefined || !isFriend(rules, profile, c)) continue
    if (atWar(state, country, c) || rivalOf(state, rules, country, c)) continue
    if (improveBlockedUntil(state, rules, country, c) !== null) continue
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
    profileOf(state, rules, country).prefers === 'trade'
      ? [...terms, ...lands]
      : [...lands, ...terms]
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
