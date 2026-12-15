import { hasTreaty, isFederation, relationOf, wholePoints, withRelationChange } from './diplomacy'
import { pairKey } from './diplomacy-rules'
import { metersOf, type MeterTrigger } from './faction-rules'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { moveMeter } from './meters'
import { addModifier } from './modifiers'
import { notify } from './succession'
import { withoutTreaty } from './treaties'
import { withLog, withNews } from './world-log'
import {
  askPlayer,
  atWar,
  hasClaim,
  onSameSide,
  withoutTrucesAcross,
  withWar,
  type War,
  type WarSide,
} from './war'

// Declaring war: who joins each side, in the plan's order (neutrals, the defenders' core, the player's
// allies, the target's allies), and what war does to everything between the two sides.

export interface WarSides {
  attackers: readonly string[]
  defenders: readonly string[]
  /** Allies who refused their caller: their alliances break. */
  refused: readonly { country: string; caller: string }[]
  /** Tied to both leaders, or bound elsewhere against a side: they stay out. */
  neutral: readonly string[]
  /** The player, called by an ally that isn't the player: asked, and out until it answers. */
  asked: readonly { country: string; caller: string }[]
}

/** The no-claim penalty lasts until the peace removes it. */
const UNTIL_PEACE = Number.MAX_SAFE_INTEGER

/** Allied or pacted (a defensive pact, Federation included). */
const tied = (state: GameState, rules: GameRules, a: string, b: string) =>
  hasTreaty(state, rules, 'alliance', a, b) || hasTreaty(state, rules, 'defensivePact', a, b)

/**
 * The player's rule for its federation's members called to war, with the meter that carries it and its value
 * now; null for any other country, or one that holds no such meter.
 */
function memberRefusal(
  state: GameState,
  rules: GameRules,
  caller: string,
): { meter: string; value: Fixed; rule: Extract<MeterTrigger, { kind: 'membersRefuse' }> } | null {
  if (state.player !== caller) return null
  for (const m of metersOf(rules, caller)) {
    const rule = m.triggers.find((t) => t.kind === 'membersRefuse')
    const value = state.factions[caller]?.meters[m.id]?.value
    if (rule?.kind === 'membersRefuse' && value !== undefined) return { meter: m.id, value, rule }
  }
  return null
}

/** Whether `member`, an ally of `caller` in its federation, refuses its call by the caller's meter. */
function memberRefuses(state: GameState, rules: GameRules, caller: string, member: string) {
  const refusal = memberRefusal(state, rules, caller)
  if (refusal === null || !isFederation(state, caller, member)) return false
  return (
    relationOf(state, member, caller) < refusal.rule.belowRelation ||
    refusal.value < refusal.rule.below
  )
}

/** Whether the caller's pledge holds for its war on `enemy`: its members then join whatever they'd answer. */
function pledged(state: GameState, rules: GameRules, caller: string, enemy: string): boolean {
  const pledge = memberRefusal(state, rules, caller)?.rule.pledge
  return (
    pledge !== undefined &&
    pledge.against === enemy &&
    (state.countries[caller]?.flags.includes(pledge.flag) ?? false)
  )
}

/**
 * Whether `c` joining `side` against `otherSide` would put it beside a country it fights elsewhere, against
 * one it fights beside elsewhere, or into a second war with a country it already fights: it stays out.
 */
const conflicted = (
  state: GameState,
  c: string,
  side: readonly string[],
  otherSide: readonly string[],
) =>
  side.some((m) => atWar(state, c, m)) ||
  otherSide.some((o) => atWar(state, c, o) || onSameSide(state, c, o))

/** The treaties that stand between two countries and a war. */
export const BLOCKING_TREATIES = ['nonAggression', 'defensivePact', 'alliance'] as const

/**
 * Whether ally `c` answers `caller`'s call against `otherSide` by joining: its relationship with the caller −
 * 50, +20 for a defensive pact with the caller, −50 if it is tied to anyone on the other side, at 0 or more.
 * The AI answers by it; for the player it is the prediction the AI weighs.
 */
export function wouldJoin(
  state: GameState,
  rules: GameRules,
  c: string,
  caller: string,
  otherSide: readonly string[],
): boolean {
  const { joining } = rules.military.war
  const total =
    wholePoints(relationOf(state, c, caller)) +
    joining.relationshipOffset +
    (hasTreaty(state, rules, 'defensivePact', c, caller) ? joining.defensivePact : 0) +
    (otherSide.some((o) => tied(state, rules, c, o)) ? joining.otherSide : 0)
  return total >= 0
}

/** Who would fight if `attacker` declared war on `target` now, in the decided order (see the plan's decisions). */
export function warSides(
  state: GameState,
  rules: GameRules,
  attacker: string,
  target: string,
): WarSides {
  const others = rules.countries.filter(
    (c) => c !== attacker && c !== target && state.countries[c] !== undefined,
  )
  const placed = new Set<string>()
  const neutral = others.filter(
    (c) => tied(state, rules, c, attacker) && tied(state, rules, c, target),
  )
  for (const c of neutral) placed.add(c)
  const defenders = [target]
  const attackers = [attacker]
  const asked: { country: string; caller: string }[] = []
  /** `c` placed out of the war when joining `side` would set it against a friend; true if so. */
  const keptOut = (c: string, side: readonly string[], otherSide: readonly string[]) => {
    if (!conflicted(state, c, side, otherSide)) return false
    neutral.push(c)
    placed.add(c)
    return true
  }
  for (const c of others) {
    if (placed.has(c) || !hasTreaty(state, rules, 'defensivePact', c, target)) continue
    if (keptOut(c, defenders, attackers)) continue
    defenders.push(c)
    placed.add(c)
  }
  const refused: { country: string; caller: string }[] = []
  /**
   * The allies of `caller` not yet placed answer: a member of the caller's federation joins at once under
   * the caller's pledge against `enemy`, or may refuse first by the caller's meter; then those at 0 or more
   * join `side`, the rest refuse.
   */
  const call = (caller: string, enemy: string, side: string[], otherSide: readonly string[]) => {
    const pledge = pledged(state, rules, caller, enemy)
    for (const c of others) {
      if (placed.has(c) || !hasTreaty(state, rules, 'alliance', c, caller)) continue
      if (keptOut(c, side, otherSide)) continue
      if (c === state.player && caller !== state.player) {
        asked.push({ country: c, caller })
        placed.add(c)
        continue
      }
      if (pledge && isFederation(state, caller, c)) {
        side.push(c)
        placed.add(c)
        continue
      }
      if (memberRefuses(state, rules, caller, c)) {
        refused.push({ country: c, caller })
        placed.add(c)
        continue
      }
      if (wouldJoin(state, rules, c, caller, otherSide)) side.push(c)
      else refused.push({ country: c, caller })
      placed.add(c)
    }
  }
  call(attacker, target, attackers, defenders)
  call(target, attacker, defenders, attackers)
  return { attackers, defenders, refused, neutral, asked }
}

/** Every treaty between a and b gone, both ways, but embargoes; no penalty, no notice. */
function withoutTreatiesBetween(state: GameState, a: string, b: string): GameState {
  const treaties = state.diplomacy.treaties.filter(
    (t) => t.kind === 'embargo' || !((t.from === a && t.to === b) || (t.from === b && t.to === a)),
  )
  return { ...state, diplomacy: { ...state.diplomacy, treaties } }
}

/**
 * What war does between each of `a` and each of `b`: relationships to 0, treaties but embargoes gone, routes
 * closed, actions stopped, truces ended.
 */
function withWarStart(state: GameState, a: readonly string[], b: readonly string[]): GameState {
  const across = (x: string, y: string) =>
    (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))
  let s = state
  const relations: Record<string, number> = { ...s.diplomacy.relations }
  for (const x of a) {
    for (const y of b) {
      relations[pairKey(x, y)] = 0
      s = withoutTreatiesBetween(s, x, y)
    }
  }
  s = {
    ...s,
    diplomacy: {
      ...s.diplomacy,
      relations,
      actions: s.diplomacy.actions.filter((x) => !across(x.from, x.to)),
    },
    trade: {
      ...s.trade,
      routes: s.trade.routes.filter((r) => r.kind === 'domestic' || !across(r.owner, r.partner)),
    },
  }
  return withoutTrucesAcross(s, a, b)
}

/**
 * Whether `country` joining `side` of `war` now would set it beside a country it fights elsewhere, against
 * one it fights beside elsewhere, or into a second war with one: it may only stay out.
 */
export function joinConflicted(state: GameState, war: War, country: string, side: WarSide) {
  return conflicted(
    state,
    country,
    war.sides[side],
    war.sides[side === 'attackers' ? 'defenders' : 'attackers'],
  )
}

/** `country` joined to `side` of `war`, and the war's start applied between it and the other side. */
export function joinWar(state: GameState, war: War, country: string, side: WarSide): GameState {
  const other = war.sides[side === 'attackers' ? 'defenders' : 'attackers']
  const joined: War = { ...war, sides: { ...war.sides, [side]: [...war.sides[side], country] } }
  return withWarStart(withWar(state, joined), [country], other)
}

/**
 * The war declared: the sides as `warSides` says, refusals broken (−30 with the caller; a federation member's also costing the player's meter), relationships
 * across the sides to 0, embassies and treaties across them gone, routes across them closed, actions across
 * them stopped, 20 power paid, `warNoClaim` added without a claim, and the `warDeclared` notice.
 */
export function declareWar(
  state: GameState,
  rules: GameRules,
  attacker: string,
  target: string,
): GameState {
  const sides = warSides(state, rules, attacker, target)
  const { declare, joining } = rules.military.war
  let s = state
  // The pledge is spent on the war it was made for.
  const pledge = memberRefusal(s, rules, attacker)?.rule.pledge
  if (pledge !== undefined && pledged(s, rules, attacker, target)) {
    const here = s.countries[attacker]!
    s = {
      ...s,
      countries: {
        ...s.countries,
        [attacker]: { ...here, flags: here.flags.filter((f) => f !== pledge.flag) },
      },
    }
  }
  for (const { country, caller } of sides.refused) {
    // A member refusing the player costs its meter, whichever rule made it refuse.
    const refusal = memberRefusal(s, rules, caller)
    if (refusal !== null && isFederation(s, caller, country)) {
      s = moveMeter(s, rules, caller, refusal.meter, refusal.rule.change, null)
    }
    s = withoutTreaty(s, 'alliance', country, caller)
    s = withRelationChange(s, country, caller, joining.refusedRelationship)
  }
  s = withWarStart(s, sides.attackers, sides.defenders)
  const claimed = hasClaim(s, rules, attacker, target)
  const here = s.countries[attacker]!
  const paid = { ...here, diplomaticPower: here.diplomaticPower - declare.power }
  const updated = claimed
    ? paid
    : addModifier(paid, {
        from: 'military',
        source: 'warNoClaim',
        kind: 'stabilityTarget',
        amount: declare.noClaimStability,
        province: null,
        until: UNTIL_PEACE,
      })
  const current: War = {
    id: `war-${s.war.nextId}`,
    attacker,
    defender: target,
    sides: { attackers: sides.attackers, defenders: sides.defenders },
    since: s.day,
    claimed,
    battles: 0,
    calm: { points: 0, since: s.day },
    captives: [],
    offerAfter: {},
  }
  s = {
    ...s,
    countries: { ...s.countries, [attacker]: updated },
    war: { ...s.war, wars: [...s.war.wars, current], nextId: s.war.nextId + 1 },
  }
  for (const { caller } of sides.asked) {
    s = askPlayer(s, { kind: 'callToArms', war: current.id, caller })
  }
  const entry = {
    kind: 'warDeclared' as const,
    attackers: sides.attackers,
    defenders: sides.defenders,
  }
  const player = s.player
  const ours =
    player === null
      ? null
      : sides.attackers.includes(player)
        ? 'attackers'
        : sides.defenders.includes(player)
          ? 'defenders'
          : null
  // A war the player isn't in: news, unless the player was just asked to join it.
  if (player === null || ours === null) {
    if (sides.asked.length > 0) return withLog(s, rules, entry)
    return withNews(s, rules, entry, [...sides.attackers, ...sides.defenders])
  }
  s = withLog(s, rules, entry)
  const notPlayer = (list: readonly string[]) => list.filter((c) => c !== player)
  return notify(s, {
    notice: 'warDeclared',
    country: player,
    ours,
    attackers: notPlayer(sides.attackers),
    defenders: notPlayer(sides.defenders),
    refused: notPlayer(sides.refused.map((r) => r.country)),
  })
}
