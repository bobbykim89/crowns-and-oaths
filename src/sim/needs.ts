import { CLASS_IDS } from './economy-rules'
import { foodUnmetShare, outsideEconomy, type Ledger, type ProvinceState } from './economy-state'
import { classesOf, classTax, luxuryClassTax, provinceEffectTotal } from './classes'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'

// Needs: each class wants goods and luxuries a day besides food. Goods come from the national stock after the
// day's production; luxuries are the day's flow. A market's province takes the first claim on both.

/** A day's wants in `here`: each class's people × its need ÷ `perPopulation`, summed and rounded once. */
export function classNeeds(
  rules: GameRules,
  here: ProvinceState,
): { goods: Fixed; luxuries: Fixed } {
  const { needs, perPopulation } = rules.economy.classes
  const c = classesOf(rules, here)
  let goods = 0
  let luxuries = 0
  for (const id of CLASS_IDS) {
    goods += c[id] * needs.goods[id]
    luxuries += c[id] * needs.luxuries[id]
  }
  return { goods: roundDiv(goods, perPopulation), luxuries: roundDiv(luxuries, perPopulation) }
}

/** The buildings with a market's first claim, in their base effects or a terrain's: no others can have one. */
const MARKETS = new WeakMap<GameRules['buildings'], ReadonlySet<string>>()
function marketBuildings(rules: GameRules): ReadonlySet<string> {
  let ids = MARKETS.get(rules.buildings)
  if (!ids) {
    ids = new Set(
      rules.buildings
        .filter(
          (b) =>
            b.effects.marketShare !== 0 ||
            Object.values(b.inTerrain).some((e) => (e?.marketShare ?? 0) !== 0),
        )
        .map((b) => b.id),
    )
    MARKETS.set(rules.buildings, ids)
  }
  return ids
}

/** The share of `key`'s needs its working markets claim first: their staffed share, at most ONE. */
export function marketShare(state: GameState, rules: GameRules, key: string): Fixed {
  // Read for every province every day: a province with no market building skips its buildings' effects.
  const markets = marketBuildings(rules)
  if (!state.provinces[key]?.buildings.some((id) => markets.has(id))) return 0
  return Math.min(
    ONE,
    provinceEffectTotal(state, rules, key, (e) => e.marketShare),
  )
}

/** What `available` (never below 0) serves: the first claims, then the rest from what is left. */
export function serveNeeds(
  available: Fixed,
  first: Fixed,
  rest: Fixed,
): { first: Fixed; rest: Fixed } {
  const left = Math.max(0, available)
  const firstMet = Math.min(first, left)
  return { first: firstMet, rest: Math.min(rest, left - firstMet) }
}

/** The share met of `wanted`, 0..ONE; a demand of 0 counts as `none`. */
const shareOf = (met: Fixed, wanted: Fixed, none: Fixed = ONE): Fixed =>
  wanted <= 0 ? none : Math.min(ONE, ratio(Math.max(0, met), wanted))

/**
 * A month's needs met, from its ledger: goods and luxuries, each for the markets' first claims and for the
 * rest. Luxuries met are made − sold + `foreignWeight` × bought, the first claims served first. Goods nobody
 * wanted count as met; luxuries nobody wanted as none, like no ledger at all (no month closed yet, or a
 * projection from a month with no day run): only people who want luxuries can be happy.
 */
export function needsMet(ledger: Ledger | null, foreignWeight: Fixed): NeedsMet {
  if (!ledger) return NO_RECORD
  // Read for every province every day from a record that changes once a month: worked out once per record.
  const known = MET.get(ledger)
  if (known?.weight === foreignWeight) return known.met
  const met = needsMetOf(ledger, foreignWeight)
  MET.set(ledger, { weight: foreignWeight, met })
  return met
}

interface NeedsMet {
  goodsFirst: Fixed
  goodsRest: Fixed
  luxuriesFirst: Fixed
  luxuriesRest: Fixed
  /** The luxuries the first claims consumed. */
  luxuriesFirstMet: Fixed
}

const NO_RECORD: NeedsMet = {
  goodsFirst: ONE,
  goodsRest: ONE,
  luxuriesFirst: 0,
  luxuriesRest: 0,
  luxuriesFirstMet: 0,
}

const MET = new WeakMap<Ledger, { weight: Fixed; met: NeedsMet }>()

function needsMetOf(ledger: Ledger, foreignWeight: Fixed): NeedsMet {
  const { needs } = ledger
  const luxuries =
    ledger.luxuriesMade - ledger.luxuriesSold + mul(ledger.luxuriesBought, foreignWeight)
  const restWanted = ledger.luxuriesWanted - needs.luxuriesFirstWanted
  const served = serveNeeds(luxuries, needs.luxuriesFirstWanted, restWanted)
  // A first claim nobody made (no market had staff last month) reads the share the whole country had, so a
  // market's first month neither empties its province's luxuries nor fills its goods.
  const goodsAll = shareOf(needs.goodsMet, needs.goodsWanted)
  const luxuriesAll = shareOf(served.first + served.rest, ledger.luxuriesWanted, 0)
  return {
    goodsFirst: shareOf(needs.goodsFirstMet, needs.goodsFirstWanted, goodsAll),
    goodsRest: shareOf(
      needs.goodsMet - needs.goodsFirstMet,
      needs.goodsWanted - needs.goodsFirstWanted,
    ),
    luxuriesFirst: shareOf(served.first, needs.luxuriesFirstWanted, luxuriesAll),
    luxuriesRest: shareOf(served.rest, restWanted, 0),
    luxuriesFirstMet: served.first,
  }
}

/**
 * How a province's people fare, as shares 0..ONE: food met (its country's), goods and luxuries met (its
 * markets' first claim, then the rest), its classes' unhappy share, and the happy share of those that want
 * luxuries.
 */
export interface Mood {
  food: Fixed
  goods: Fixed
  luxuries: Fixed
  happy: Fixed
  unhappy: Fixed
}

const UNOWNED: Mood = { food: ONE, goods: ONE, luxuries: 0, happy: 0, unhappy: 0 }

/**
 * `key`'s mood from `ledger` (by default its owner's last month): unhappy is 1 − min(food, goods), happy
 * min(food, goods, luxuries). With no month closed, food and goods count as met and luxuries as none.
 */
export function provinceMood(
  state: GameState,
  rules: GameRules,
  key: string,
  ledger?: Ledger | null,
): Mood {
  const owner = state.provinces[key]?.owner
  if (!owner) return UNOWNED
  const month = ledger === undefined ? state.countries[owner]!.lastMonth : ledger
  const met = needsMet(month, rules.trade.luxuries.foreignWeight)
  const food = month ? ONE - foodUnmetShare(month) : ONE
  const market = marketShare(state, rules, key)
  const mix = (first: Fixed, rest: Fixed) => mul(market, first) + mul(ONE - market, rest)
  const goods = mix(met.goodsFirst, met.goodsRest)
  const luxuries = mix(met.luxuriesFirst, met.luxuriesRest)
  const fed = Math.min(food, goods)
  return { food, goods, luxuries, happy: Math.min(fed, luxuries), unhappy: ONE - fed }
}

/**
 * `key`'s contentment in stability points: the happy share × `happy` (where any of its people want
 * luxuries), and the unhappy share × `unhappy`.
 */
export function contentmentPoints(
  rules: GameRules,
  state: GameState,
  key: string,
  mood: Mood,
): Fixed {
  const { happy, unhappy } = rules.government.contentment
  const here = state.provinces[key]!
  const canBeHappy = luxuryClassTax(rules, here) > 0
  return (canBeHappy ? mul(happy, mood.happy) : 0) + mul(unhappy, mood.unhappy)
}

/** Σ weight × share ÷ Σ weight, exactly (in BigInt), 0 with no weight. */
function weightedShare(parts: readonly (readonly [Fixed, Fixed])[]): Fixed {
  let sum = 0n
  let weights = 0n
  for (const [weight, share] of parts) {
    sum += BigInt(weight) * BigInt(share)
    weights += BigInt(weight)
  }
  return weights === 0n ? 0 : Number((sum * 2n + weights) / (2n * weights))
}

/**
 * The country's happy and unhappy shares from `ledger`, over its provinces in its economy: the happy share
 * weighted by the tax of the classes that want luxuries, the unhappy share by every class's tax.
 */
export function countryContentment(
  state: GameState,
  rules: GameRules,
  country: string,
  ledger: Ledger | null,
): { happy: Fixed; unhappy: Fixed } {
  const happy: [Fixed, Fixed][] = []
  const unhappy: [Fixed, Fixed][] = []
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (!here || here.owner !== country || outsideEconomy(here)) continue
    const mood = provinceMood(state, rules, p.key, ledger)
    happy.push([luxuryClassTax(rules, here), mood.happy])
    unhappy.push([classTax(rules, here), mood.unhappy])
  }
  return { happy: weightedShare(happy), unhappy: weightedShare(unhappy) }
}

/** The country's contentment as stability points: happy × `happy` + unhappy × `unhappy`. */
export function countryContentmentPoints(
  state: GameState,
  rules: GameRules,
  country: string,
  ledger: Ledger | null,
): Fixed {
  const c = countryContentment(state, rules, country, ledger)
  const { contentment } = rules.government
  return mul(contentment.happy, c.happy) + mul(contentment.unhappy, c.unhappy)
}

/** `key`'s tax bonus from its happy classes: `happyTax` × their happy share × their share of its class tax. */
export function happyTaxBonus(
  state: GameState,
  rules: GameRules,
  key: string,
  total: Fixed = classTax(rules, state.provinces[key]!),
): Fixed {
  const here = state.provinces[key]!
  if (!here.owner) return 0
  // Nobody happy (no luxuries last month, or a first month): no tax to weigh.
  const met = needsMet(state.countries[here.owner]!.lastMonth, rules.trade.luxuries.foreignWeight)
  if (met.luxuriesFirst === 0 && met.luxuriesRest === 0) return 0
  const share = provinceMood(state, rules, key).happy
  if (share === 0) return 0
  if (total <= 0) return 0
  const happy = mul(luxuryClassTax(rules, here), share)
  return mul(rules.government.contentment.happyTax, ratio(happy, total))
}
