import { hostile } from './battles'
import { conquestShare, enslave } from './slaves'
import { mul, mulWide, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { armySoldiers, REBELS, type Battle, type Commander } from './military'
import { sendHome } from './military-day'
import { addModifier, monthsToDays } from './modifiers'
import type { NavalBattle } from './navy'
import { capitalOf, cedeProvince, ownedBy } from './ownership'
import { notify } from './succession'
import { sideOf, type PeaceTerm, type PeaceTermId } from './war'
import { isStalemate, provinceValue, warPoints } from './war-points'

// Peace: what an offer costs, how the enemy answers it (the factors, capitulation, the stalemate), and the
// peace itself: provinces ceded, terms started, everything the war held ended. Plus the reparations each 1st.

export interface PeaceOffer {
  provinces: readonly string[]
  terms: readonly PeaceTermId[]
}

export type PeaceFactor = 'warPoints' | 'terms' | 'armiesStand' | 'capitalHeld'

export interface PeaceAnswer {
  /** Each in Fixed points; armiesStand and capitalHeld only when they apply. */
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

/** The war points an offer costs: each province's value plus each term's cost (return captives costs 0). */
export function offerCost(state: GameState, rules: GameRules, offer: PeaceOffer): Fixed {
  let cost = 0
  for (const p of offer.provinces) cost += provinceValue(state, rules, p)
  for (const t of offer.terms) cost += termCost(rules, t)
  return cost
}

/** The soldiers in the armies of the countries of `side`. */
function sideSoldiers(state: GameState, side: 'attackers' | 'defenders'): Fixed {
  let total = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== REBELS && sideOf(state, army.country) === side) {
      total += armySoldiers(army)
    }
  }
  return total
}

export function peaceAnswer(state: GameState, rules: GameRules, offer: PeaceOffer): PeaceAnswer {
  const { acceptance, peace } = rules.military.war
  const war = state.war.current
  const points = warPoints(state, rules).total
  const cost = offerCost(state, rules, offer)
  const ours = sideSoldiers(state, 'attackers')
  const theirs = sideSoldiers(state, 'defenders')
  const factors: { factor: PeaceFactor; value: Fixed }[] = [
    { factor: 'warPoints', value: points },
    { factor: 'terms', value: -cost },
  ]
  if (theirs >= mulWide(ours, acceptance.armiesStandShare)) {
    factors.push({ factor: 'armiesStand', value: acceptance.armiesStand })
  }
  const capital = war ? capitalOf(state, war.defender) : null
  const holder = capital === null ? null : state.provinces[capital]?.occupier
  if (holder != null && sideOf(state, holder) === 'attackers') {
    factors.push({ factor: 'capitalHeld', value: acceptance.capitalHeld })
  }
  const total = factors.reduce((sum, f) => sum + f.value, 0)
  const soldiers = { ours, theirs }
  if (total >= 0) return { factors, total, accepts: true, how: 'factors', soldiers }
  if (points >= peace.capitulateAt && cost <= peace.capitulateAt) {
    return { factors, total, accepts: true, how: 'capitulation', soldiers }
  }
  if (cost === 0 && offer.provinces.length === 0 && isStalemate(state, rules)) {
    return { factors, total, accepts: true, how: 'stalemate', soldiers }
  }
  return { factors, total, accepts: false, how: 'factors', soldiers }
}

/** The provinces the attackers may take: occupied by their side, never a country's last province. */
export function takeable(state: GameState, rules: GameRules): readonly string[] {
  return rules.provinces
    .filter((p) => {
      const here = state.provinces[p.key]
      if (!here || here.owner === null || here.occupier === null) return false
      if (sideOf(state, here.owner) !== 'defenders') return false
      if (sideOf(state, here.occupier) !== 'attackers') return false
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

/** The peace signed: provinces ceded to the player, terms started, everything the decisions list ended. */
export function makePeace(state: GameState, rules: GameRules, offer: PeaceOffer): GameState {
  const war = state.war.current
  if (!war) return state
  const player = war.attacker
  const enemies = war.sides.defenders
  let s = state
  // A faction that keeps slaves enslaves its share of each conquered province's free people.
  const enslaved = conquestShare(state, rules, player)
  for (const p of offer.provinces) s = enslave(cedeProvince(s, rules, p, player), p, enslaved)
  // Every other occupation and every siege ends.
  const provinces = { ...s.provinces }
  for (const [key, here] of Object.entries(provinces)) {
    if (here.occupier !== null || here.siege !== null) {
      provinces[key] = { ...here, occupier: null, siege: null }
    }
  }
  s = { ...s, provinces }
  // Battles between the sides end with no result.
  const battles: Record<string, Battle> = {}
  for (const [id, battle] of Object.entries(s.military.battles)) {
    const a = s.military.armies[battle.attacker.armies[0] ?? '']
    const d = s.military.armies[battle.defender.armies[0] ?? '']
    const between =
      a && d && a.country !== REBELS && d.country !== REBELS && hostile(s, a.country, d.country)
    if (!between) battles[id] = battle
  }
  s = { ...s, military: { ...s.military, battles } }
  const navalBattles: Record<string, NavalBattle> = {}
  for (const [id, battle] of Object.entries(s.navy.battles)) {
    // A fleet sunk today stays listed until the next day's join: judge by one still afloat.
    const afloat = (ids: readonly string[]) => ids.map((id) => s.navy.fleets[id]).find(Boolean)
    const a = afloat(battle.attacker.fleets)
    const d = afloat(battle.defender.fleets)
    if (!(a && d && hostile(s, a.country, d.country))) navalBattles[id] = battle
  }
  s = { ...s, navy: { ...s.navy, battles: navalBattles } }
  // Captives come home for their ransom, or are lost.
  const until = s.day + monthsToDays(rules, rules.military.war.peace.termYears * 12)
  const freed = offer.terms.includes('returnCaptives') ? war.captives : []
  const here = s.countries[player]!
  const ransom = ransomOf(rules, freed)
  const modifiers = here.modifiers.filter(
    (m) => !(m.from === 'military' && m.source === 'warNoClaim'),
  )
  s = {
    ...s,
    countries: {
      ...s.countries,
      [player]: {
        ...here,
        modifiers,
        stock: { ...here.stock, gold: here.stock.gold - ransom },
        month: {
          ...here.month,
          gold: { ...here.month.gold, ransom: here.month.gold.ransom - ransom },
        },
      },
    },
    military: {
      ...s.military,
      commanders: {
        ...s.military.commanders,
        [player]: [...(s.military.commanders[player] ?? []), ...freed.filter((c) => !c.admiral)],
      },
    },
    navy: {
      ...s.navy,
      admirals: {
        ...s.navy.admirals,
        [player]: [
          ...(s.navy.admirals[player] ?? []),
          ...freed
            .filter((c) => c.admiral)
            .map((c): Commander => ({
              id: c.id,
              given: c.given,
              family: c.family,
              offense: c.offense,
              defense: c.defense,
              born: c.born,
            })),
        ],
      },
    },
  }
  // The terms that run on, and humiliation.
  // A term already running between the same two countries is renewed, never doubled.
  const renewed = (['reparations', 'guaranteedTrade'] as const).filter((k) =>
    offer.terms.includes(k),
  )
  const terms: PeaceTerm[] = [
    ...s.war.terms.filter(
      (t) => !(renewed.includes(t.kind) && t.from === war.defender && t.to === player),
    ),
    ...renewed.map((kind) => ({ kind, from: war.defender, to: player, until })),
  ]
  if (offer.terms.includes('humiliation')) {
    s = {
      ...s,
      countries: {
        ...s.countries,
        [war.defender]: addModifier(s.countries[war.defender]!, {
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
  const claims = s.war.claims.filter((c) => !enemies.includes(c.on))
  s = { ...s, war: { ...s.war, current: null, claims, terms } }
  // The player's armies on land they may no longer enter go home.
  s = sendHome(s, rules)
  return notify(s, {
    notice: 'peace',
    country: player,
    with: war.defender,
    provinces: [...offer.provinces],
    terms: [...offer.terms],
  })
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
      month: {
        ...payer.month,
        gold: { ...payer.month.gold, reparations: payer.month.gold.reparations - amount },
      },
    }
    const after = countries[term.to]!
    countries[term.to] = {
      ...after,
      stock: { ...after.stock, gold: after.stock.gold + amount },
      month: {
        ...after.month,
        gold: { ...after.month.gold, reparations: after.month.gold.reparations + amount },
      },
    }
  }
  return { ...state, countries, war: { ...state.war, terms } }
}
