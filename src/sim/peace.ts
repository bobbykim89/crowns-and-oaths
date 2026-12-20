import { supportAtPeace } from './war-fatigue'
import { conquestShare, enslave } from './slaves'
import { recordWarEnd } from './records'
import { addGold } from './economy-state'
import { mul, mulWide, ratio, roundDiv, type Fixed } from './fixed'
import { heritageBonus } from './heritage-rules'
import type { GameRules, GameState } from './game'
import { armySoldiers, REBELS, type Battle, type BattleSideId, type Commander } from './military'
import { sendHome } from './military-day'
import { addModifier, monthsToDays } from './modifiers'
import type { NavalBattle } from './navy'
import { capitalOf, cedeProvince, ownedBy } from './ownership'
import { notify } from './succession'
import { withLog, withNews } from './world-log'
import {
  atWar,
  sideIn,
  warById,
  withNoClaimPenalty,
  withoutWar,
  withTruces,
  withWar,
  type Captive,
  type PeaceTerm,
  type PeaceTermId,
  type War,
  type WarSide,
} from './war'
import { isStalemate, provinceValue, warPoints } from './war-points'

// Peace: what an offer costs, how the enemy answers it (the factors, capitulation, the stalemate), and the
// peace itself: provinces ceded, terms started, everything the war held ended. Plus the reparations each 1st.

/** 100 war points. */
const HUNDRED: Fixed = 100_000_000

export interface PeaceOffer {
  /** The war's id. */
  war: string
  provinces: readonly string[]
  terms: readonly PeaceTermId[]
}

export type PeaceFactor = 'warPoints' | 'terms' | 'armiesStand' | 'capitalHeld' | 'lowSupport'

export interface PeaceAnswer {
  /** Each in Fixed points; armiesStand, capitalHeld and lowSupport only when they apply. */
  factors: readonly { factor: PeaceFactor; value: Fixed }[]
  total: Fixed
  accepts: boolean
  /** Accepted by capitulation (war points at 100) or as peace with no terms after a stalemate. */
  how: 'factors' | 'capitulation' | 'stalemate'
  /** The soldiers each side has, for armiesStand's tooltip. */
  soldiers: { ours: Fixed; theirs: Fixed }
}

/** The war points a term costs. */
function termCost(rules: GameRules, term: PeaceTermId): Fixed {
  const { terms } = rules.military.war
  switch (term) {
    case 'reparations':
      return terms.reparations.cost
    case 'guaranteedTrade':
      return terms.guaranteedTrade.cost
    case 'humiliation':
      return terms.humiliation.cost
    case 'returnCaptives':
      return 0
  }
}

/** The war points taking `province` costs in a peace: `provinceCostTimes` × its value. */
export function provinceCost(
  state: GameState,
  rules: GameRules,
  war: War,
  province: string,
): Fixed {
  return provinceValue(state, rules, war, province) * rules.military.war.peace.provinceCostTimes
}

/** The war points an offer costs: each province's cost plus each term's cost (return captives costs 0). */
export function offerCost(state: GameState, rules: GameRules, offer: PeaceOffer): Fixed {
  const war = warById(state, offer.war)
  let cost = 0
  if (war) for (const p of offer.provinces) cost += provinceCost(state, rules, war, p)
  for (const t of offer.terms) cost += termCost(rules, t)
  return cost
}

/** The soldiers in the armies of the countries of `side` in `war`. */
function sideSoldiers(state: GameState, war: War, side: WarSide): Fixed {
  let total = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== REBELS && sideIn(war, army.country) === side) {
      total += armySoldiers(army)
    }
  }
  return total
}

export const otherSideOf = (side: WarSide): WarSide =>
  side === 'attackers' ? 'defenders' : 'attackers'

/** The leader of `side` in `war`. */
export const leaderOf = (war: War, side: WarSide): string =>
  side === 'attackers' ? war.attacker : war.defender

/** `war`'s points as `side` reads them: the attackers' as they are, the defenders' negated. */
export function pointsFor(state: GameState, rules: GameRules, war: War, side: WarSide): Fixed {
  const { total } = warPoints(state, rules, war)
  return side === 'attackers' ? total : -total
}

/** `side`'s points in `war` for a peace: 100 against a side that capitulated, otherwise its war points. */
export function peacePoints(state: GameState, rules: GameRules, war: War, side: WarSide): Fixed {
  return war.capitulated === otherSideOf(side) ? HUNDRED : pointsFor(state, rules, war, side)
}

/** How much the asked side's leader wants peace: (100 − its war support) ÷ 4, so 0 at full support. */
export function lowSupportOf(state: GameState, war: War, asked: WarSide): Fixed {
  const support = state.countries[leaderOf(war, asked)]?.support.value ?? HUNDRED
  return roundDiv(HUNDRED - support, 4)
}

/** An offer of peace with no provinces and no terms: always offerable. */
export const isWhitePeace = (offer: PeaceOffer) =>
  offer.provinces.length === 0 && offer.terms.length === 0

const NO_ANSWER: PeaceAnswer = {
  factors: [],
  total: 0,
  accepts: false,
  how: 'factors',
  soldiers: { ours: 0, theirs: 0 },
}

/** How the other side's leader answers `offerer`'s offer, read from the offerer's side. */
export function peaceAnswer(
  state: GameState,
  rules: GameRules,
  offerer: string,
  offer: PeaceOffer,
): PeaceAnswer {
  const { acceptance, peace } = rules.military.war
  const war = warById(state, offer.war)
  const side = war ? sideIn(war, offerer) : null
  if (!war || side === null) return NO_ANSWER
  const other = otherSideOf(side)
  const points = peacePoints(state, rules, war, side)
  const cost = offerCost(state, rules, offer)
  const ours = sideSoldiers(state, war, side)
  const theirs = sideSoldiers(state, war, other)
  const factors: { factor: PeaceFactor; value: Fixed }[] = [
    { factor: 'warPoints', value: points },
    { factor: 'terms', value: -cost },
  ]
  if (theirs >= mulWide(ours, acceptance.armiesStandShare)) {
    factors.push({ factor: 'armiesStand', value: acceptance.armiesStand })
  }
  const capital = capitalOf(state, leaderOf(war, other))
  const holder = capital === null ? null : state.provinces[capital]?.occupier
  if (holder != null && sideIn(war, holder) === side) {
    factors.push({ factor: 'capitalHeld', value: acceptance.capitalHeld })
  }
  const lowSupport = lowSupportOf(state, war, other)
  if (lowSupport > 0) factors.push({ factor: 'lowSupport', value: lowSupport })
  const total = factors.reduce((sum, f) => sum + f.value, 0)
  const soldiers = { ours, theirs }
  if (total >= 0) return { factors, total, accepts: true, how: 'factors', soldiers }
  if (points >= peace.capitulateAt && cost <= peace.capitulateAt) {
    return { factors, total, accepts: true, how: 'capitulation', soldiers }
  }
  if (cost === 0 && offer.provinces.length === 0 && isStalemate(state, rules, war)) {
    return { factors, total, accepts: true, how: 'stalemate', soldiers }
  }
  return { factors, total, accepts: false, how: 'factors', soldiers }
}

/** The provinces `side` may take in `war`: the other side's, occupied by its own, never a country's last province. */
export function takeable(
  state: GameState,
  rules: GameRules,
  war: War,
  side: WarSide,
): readonly string[] {
  return rules.provinces
    .filter((p) => {
      const here = state.provinces[p.key]
      if (!here || here.owner === null || here.occupier === null) return false
      if (sideIn(war, here.owner) !== otherSideOf(side)) return false
      if (sideIn(war, here.occupier) !== side) return false
      return ownedBy(state, rules, here.owner).length > 1
    })
    .map((p) => p.key)
}

/** What freeing the captives costs: 10 gold × (offense + defense) each. */
export function ransomOf(rules: GameRules, captives: readonly Commander[]): Fixed {
  let points = 0
  for (const c of captives) points += c.offense + c.defense
  return rules.military.war.terms.ransomPerPoint * points
}

/**
 * A battle side's `brought` without each country whose fighting with every one of `enemies` is over: it left
 * the battle, so it shares in none of its kills from here.
 */
function withoutLeavers<T>(
  brought: Readonly<Record<string, T>>,
  enemies: readonly string[],
  over: (a: string | null, b: string | null) => boolean,
): Readonly<Record<string, T>> {
  if (enemies.length === 0) return brought
  return Object.fromEntries(
    Object.entries(brought).filter(([c]) => enemies.some((e) => !over(c, e))),
  )
}

/**
 * A battle's armies or fleets that fight on once `over` names the pairs whose fighting ended: each one whose
 * country still fights a country on the other side, and the joining ones likewise; one already gone (sunk
 * today, say) stays listed. Null when a side has nobody left fighting: the battle ends with no result. A battle
 * with a side of only gone units is left as it is.
 */
function stillFighting(
  sides: Readonly<Record<BattleSideId, readonly string[]>>,
  joining: readonly { id: string; side: BattleSideId }[],
  countryOf: (id: string) => string | null,
  over: (a: string | null, b: string | null) => boolean,
): { attacker: string[]; defender: string[]; joining: string[] } | null {
  const live = (ids: readonly string[]) => ids.map(countryOf).filter((c): c is string => c !== null)
  const attackers = live(sides.attacker)
  const defenders = live(sides.defender)
  if (attackers.length === 0 || defenders.length === 0) {
    return {
      attacker: [...sides.attacker],
      defender: [...sides.defender],
      joining: joining.map((j) => j.id),
    }
  }
  const fights = (id: string, against: readonly string[]) => {
    const country = countryOf(id)
    return country === null || against.some((c) => !over(country, c))
  }
  const attacker = sides.attacker.filter((id) => fights(id, defenders))
  const defender = sides.defender.filter((id) => fights(id, attackers))
  const fighting = (ids: readonly string[]) => ids.some((id) => countryOf(id) !== null)
  if (!fighting(attacker) || !fighting(defender)) return null
  const kept = joining
    .filter((j) => fights(j.id, j.side === 'attacker' ? defenders : attackers))
    .map((j) => j.id)
  return { attacker, defender, joining: kept }
}

/**
 * Between each pair of countries `over` names, occupations and sieges end and battles end with no result;
 * then armies standing where they may no longer enter go home.
 */
function withFightingEnded(
  state: GameState,
  rules: GameRules,
  over: (a: string | null, b: string | null) => boolean,
): GameState {
  let s = state
  const provinces = { ...s.provinces }
  let changed = false
  for (const [key, here] of Object.entries(provinces)) {
    const occupier = over(here.occupier, here.owner) ? null : here.occupier
    const controller = occupier ?? here.owner
    const siege = here.siege !== null && over(here.siege.country, controller) ? null : here.siege
    if (occupier !== here.occupier || siege !== here.siege) {
      provinces[key] = { ...here, occupier, siege }
      changed = true
    }
  }
  if (changed) s = { ...s, provinces }
  const battles: Record<string, Battle> = {}
  for (const [bid, battle] of Object.entries(s.military.battles)) {
    const army = (id: string) => s.military.armies[id]
    const kept = stillFighting(
      { attacker: battle.attacker.armies, defender: battle.defender.armies },
      battle.joining.map((j) => ({ id: j.army, side: j.side })),
      (id) => army(id)?.country ?? null,
      over,
    )
    if (kept === null) continue
    const countries = (side: BattleSideId) =>
      battle[side].armies.flatMap((id) => army(id)?.country ?? [])
    const gone = (side: BattleSideId) =>
      battle[side].armies
        .filter((id) => !kept[side].includes(id))
        .reduce((sum, id) => sum + (army(id) ? armySoldiers(army(id)!) : 0), 0)
    battles[bid] = {
      ...battle,
      attacker: {
        ...battle.attacker,
        armies: kept.attacker,
        start: Math.max(0, battle.attacker.start - gone('attacker')),
        brought: withoutLeavers(battle.attacker.brought, countries('defender'), over),
      },
      defender: {
        ...battle.defender,
        armies: kept.defender,
        start: Math.max(0, battle.defender.start - gone('defender')),
        brought: withoutLeavers(battle.defender.brought, countries('attacker'), over),
      },
      joining: battle.joining.filter((j) => kept.joining.includes(j.army)),
    }
  }
  s = { ...s, military: { ...s.military, battles } }
  const navalBattles: Record<string, NavalBattle> = {}
  for (const [bid, battle] of Object.entries(s.navy.battles)) {
    const fleet = (id: string) => s.navy.fleets[id]
    const kept = stillFighting(
      { attacker: battle.attacker.fleets, defender: battle.defender.fleets },
      battle.joining.map((j) => ({ id: j.fleet, side: j.side })),
      (id) => fleet(id)?.country ?? null,
      over,
    )
    if (kept === null) continue
    const countries = (side: BattleSideId) =>
      battle[side].fleets.flatMap((id) => fleet(id)?.country ?? [])
    const gone = (side: BattleSideId) =>
      battle[side].fleets
        .filter((id) => !kept[side].includes(id))
        .reduce((sum, id) => sum + (fleet(id)?.ships ?? []).reduce((h, x) => h + x.hull, 0), 0)
    navalBattles[bid] = {
      ...battle,
      attacker: {
        ...battle.attacker,
        fleets: kept.attacker,
        startHull: Math.max(0, battle.attacker.startHull - gone('attacker')),
        brought: withoutLeavers(battle.attacker.brought, countries('defender'), over),
      },
      defender: {
        ...battle.defender,
        fleets: kept.defender,
        startHull: Math.max(0, battle.defender.startHull - gone('defender')),
        brought: withoutLeavers(battle.defender.brought, countries('attacker'), over),
      },
      joining: battle.joining.filter((j) => kept.joining.includes(j.fleet)),
    }
  }
  s = { ...s, navy: { ...s.navy, battles: navalBattles } }
  return sendHome(s, rules)
}

/**
 * The war with `id` gone, and with it what held only because of it: between countries it set on opposite
 * sides and no longer at war in another, occupations and sieges end and battles end with no result; then
 * armies standing where they may no longer enter go home.
 */
export function endWar(state: GameState, rules: GameRules, id: string): GameState {
  const war = warById(state, id)
  if (!war) return state
  const s = withoutWar(state, id)
  const ended = withFightingEnded(s, rules, (a, b) => {
    if (a === null || b === null) return false
    const sa = sideIn(war, a)
    const sb = sideIn(war, b)
    return sa !== null && sb !== null && sa !== sb && !atWar(s, a, b)
  })
  // Those with no war left are back at full support, what they lost now war fatigue.
  return supportAtPeace(ended, rules, [...war.sides.attackers, ...war.sides.defenders])
}

/** Claims between a country of `a` and one of `b`, either way, gone. */
function withoutClaimsAcross(
  state: GameState,
  a: readonly string[],
  b: readonly string[],
): GameState {
  const claims = state.war.claims.filter(
    (c) =>
      !((a.includes(c.country) && b.includes(c.on)) || (b.includes(c.country) && a.includes(c.on))),
  )
  return { ...state, war: { ...state.war, claims } }
}

/**
 * `leaver`, not a leader, out of war `id`: its occupations of the other side's land and theirs of its own end,
 * its armies go home where they may no longer stand, claims across end and a truce with the other side starts.
 */
export function separatePeace(
  state: GameState,
  rules: GameRules,
  leaver: string,
  id: string,
): GameState {
  const war = warById(state, id)
  const side = war ? sideIn(war, leaver) : null
  if (!war || side === null) return state
  const enemies = war.sides[otherSideOf(side)]
  const sides = { ...war.sides, [side]: war.sides[side].filter((c) => c !== leaver) }
  const left = recordWarEnd(withWar(state, { ...war, sides }), [leaver], 'lost')
  let s = withFightingEnded(left, rules, (a, b) => {
    if (a === null || b === null) return false
    const pair = (a === leaver && enemies.includes(b)) || (b === leaver && enemies.includes(a))
    return pair && !atWar(left, a, b)
  })
  s = withoutClaimsAcross(s, [leaver], enemies)
  s = withTruces(s, rules, [leaver], enemies)
  s = supportAtPeace(s, rules, [leaver])
  const entry = { kind: 'separatePeace' as const, leaver, with: leaderOf(war, otherSideOf(side)) }
  // The player hears of it unless they left, or let the leaver go themselves.
  if (s.player === leaver || s.player === entry.with) return withLog(s, rules, entry)
  return withNews(s, rules, entry, [...war.sides.attackers, ...war.sides.defenders])
}

/** Each war whose leader holds no land left, ended in white peace by the other leader (each 1st). */
export function endWarsWithoutLand(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const war of state.war.wars) {
    const landless = [war.attacker, war.defender].find((c) => ownedBy(s, rules, c).length === 0)
    if (landless === undefined) continue
    const other = landless === war.attacker ? war.defender : war.attacker
    s = makePeace(s, rules, other, { war: war.id, provinces: [], terms: [] })
  }
  return s
}

/** The peace `offerer` (a leader) signed: provinces ceded to it, terms started, the war ended. */
export function makePeace(
  state: GameState,
  rules: GameRules,
  offerer: string,
  offer: PeaceOffer,
): GameState {
  const war = warById(state, offer.war)
  const side = war ? sideIn(war, offerer) : null
  if (!war || side === null) return state
  const player = leaderOf(war, side)
  const loser = leaderOf(war, otherSideOf(side))
  const sideCountries = war.sides[side]
  const enemies = war.sides[otherSideOf(side)]
  let s = state
  // The offerer's side receives the terms: it won, unless the peace is white.
  if (isWhitePeace(offer)) s = recordWarEnd(s, [...sideCountries, ...enemies], 'drawn')
  else s = recordWarEnd(recordWarEnd(s, sideCountries, 'won'), enemies, 'lost')
  // A faction that keeps slaves enslaves its share of each conquered province's free people.
  const enslaved = conquestShare(state, rules, player)
  let taken = 0
  for (const p of offer.provinces) {
    s = cedeProvince(s, rules, p, player)
    const before = s.provinces[p]?.slaves ?? 0
    s = enslave(s, rules, p, enslaved)
    taken += (s.provinces[p]?.slaves ?? 0) - before
  }
  // A heritage may pay for the new slaves, at once.
  s = paidForSlaves(s, rules, player, taken)
  // The offering side's captives come home for the offerer's ransom, or are lost.
  const until = s.day + monthsToDays(rules, rules.military.war.peace.termYears * 12)
  const freed: readonly Captive[] = offer.terms.includes('returnCaptives')
    ? war.captives.filter((c) => sideCountries.includes(c.country))
    : []
  const here = s.countries[player]!
  const ransom = ransomOf(rules, freed)
  s = {
    ...s,
    countries: {
      ...s.countries,
      [player]: {
        ...here,
        stock: { ...here.stock, gold: here.stock.gold - ransom },
        month: {
          ...here.month,
          gold: { ...here.month.gold, ransom: here.month.gold.ransom - ransom },
        },
      },
    },
  }
  for (const c of freed) s = withFreedCaptive(s, c)
  // The terms that run on, and humiliation.
  // A term already running between the same two countries is renewed, never doubled.
  const renewed = (['reparations', 'guaranteedTrade'] as const).filter((k) =>
    offer.terms.includes(k),
  )
  const terms: PeaceTerm[] = [
    ...s.war.terms.filter(
      (t) => !(renewed.includes(t.kind) && t.from === loser && t.to === player),
    ),
    ...renewed.map((kind) => ({ kind, from: loser, to: player, until })),
  ]
  if (offer.terms.includes('humiliation')) {
    s = {
      ...s,
      countries: {
        ...s.countries,
        [loser]: addModifier(s.countries[loser]!, {
          from: 'military',
          source: 'humiliated',
          kind: 'stabilityTarget',
          amount: rules.military.war.terms.humiliation.stability,
          province: null,
          until,
        }),
      },
    }
  }
  // Claims across the sides end with the war.
  s = withoutClaimsAcross({ ...s, war: { ...s.war, terms } }, sideCountries, enemies)
  s = endWar(s, rules, war.id)
  s = withTruces(s, rules, war.sides.attackers, war.sides.defenders)
  s = withNoClaimPenalty(s, rules, war.attacker)
  const entry = {
    kind: 'peace' as const,
    war: { attacker: war.attacker, defender: war.defender },
    sides: { attackers: [...war.sides.attackers], defenders: [...war.sides.defenders] },
    winner: isWhitePeace(offer) ? null : player,
    provinces: [...offer.provinces],
  }
  const me = s.player
  const mine = me === null ? null : sideIn(war, me)
  if (me === null || mine === null) {
    return withNews(s, rules, entry, [...entry.sides.attackers, ...entry.sides.defenders])
  }
  s = withLog(s, rules, entry)
  return notify(s, {
    notice: 'peace',
    country: me,
    with: leaderOf(war, otherSideOf(mine)),
    provinces: [...offer.provinces],
    terms: [...offer.terms],
    ...(mine !== side && !isWhitePeace(offer) ? { lost: true as const } : {}),
    ...(war.capitulated !== undefined
      ? { capitulated: war.capitulated === mine ? ('us' as const) : ('them' as const) }
      : {}),
  })
}

/** A freed captive back with its own country: a commander to its commanders, an admiral to its admirals. */
function withFreedCaptive(state: GameState, c: Captive): GameState {
  const commander: Commander = {
    id: c.id,
    given: c.given,
    family: c.family,
    offense: c.offense,
    defense: c.defense,
    born: c.born,
  }
  if (c.admiral) {
    return {
      ...state,
      navy: {
        ...state.navy,
        admirals: {
          ...state.navy.admirals,
          [c.country]: [...(state.navy.admirals[c.country] ?? []), commander],
        },
      },
    }
  }
  return {
    ...state,
    military: {
      ...state.military,
      commanders: {
        ...state.military.commanders,
        [c.country]: [...(state.military.commanders[c.country] ?? []), commander],
      },
    },
  }
}

/**
 * On a 1st, before the month closes: each reparations term pays 10% of the month's tax from its payer to the
 * player, on both ledgers of that month; ended terms go.
 */
export function payReparations(state: GameState, rules: GameRules): GameState {
  if (state.war.terms.length === 0) return state
  const terms = state.war.terms.filter((t) => t.until > state.day)
  const countries = { ...state.countries }
  for (const term of terms) {
    if (term.kind !== 'reparations') continue
    const payer = countries[term.from]
    const payee = countries[term.to]
    if (!payer || !payee) continue
    const amount = mul(payer.month.gold.tax, rules.military.war.terms.reparations.tax)
    if (amount <= 0) continue
    countries[term.from] = {
      ...payer,
      stock: { ...payer.stock, gold: payer.stock.gold - amount },
      month: addGold(payer.month, 'reparations', -amount),
    }
    const after = countries[term.to]!
    countries[term.to] = {
      ...after,
      stock: { ...after.stock, gold: after.stock.gold + amount },
      month: addGold(after.month, 'reparations', amount),
    }
  }
  return { ...state, countries, war: { ...state.war, terms } }
}

/** `country` paid its heritage's gold for each 1,000 of `slaves` newly enslaved, on its New slaves line. */
function paidForSlaves(
  state: GameState,
  rules: GameRules,
  country: string,
  slaves: number,
): GameState {
  const gold = mul(heritageBonus(rules, country, 'slaves.conquestGold'), ratio(slaves, 1000))
  const here = state.countries[country]
  if (!here || gold <= 0) return state
  return {
    ...state,
    countries: {
      ...state.countries,
      [country]: {
        ...here,
        stock: { ...here.stock, gold: here.stock.gold + gold },
        month: addGold(here.month, 'newSlaves', gold),
      },
    },
  }
}
