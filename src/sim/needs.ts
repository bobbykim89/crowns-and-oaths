import { CLASS_IDS } from './economy-rules'
import type { Ledger, ProvinceState } from './economy-state'
import { classesOf, provinceEffectTotal } from './classes'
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

/** The share of `key`'s needs its working markets claim first: their staffed share, at most ONE. */
export function marketShare(state: GameState, rules: GameRules, key: string): Fixed {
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

/** The share met of `wanted`, 0..ONE; a demand of 0 counts as met. */
const shareOf = (met: Fixed, wanted: Fixed): Fixed =>
  wanted <= 0 ? ONE : Math.min(ONE, ratio(Math.max(0, met), wanted))

/**
 * A month's needs met, from its ledger: goods and luxuries, each for the markets' first claims and for the
 * rest. Luxuries met are made − sold + `foreignWeight` × bought, the first claims served first. With no
 * ledger (no month closed yet) goods count as met and luxuries as none.
 */
export function needsMet(
  ledger: Ledger | null,
  foreignWeight: Fixed,
): {
  goodsFirst: Fixed
  goodsRest: Fixed
  luxuriesFirst: Fixed
  luxuriesRest: Fixed
  /** The luxuries the first claims consumed. */
  luxuriesFirstMet: Fixed
} {
  if (!ledger) {
    return {
      goodsFirst: ONE,
      goodsRest: ONE,
      luxuriesFirst: 0,
      luxuriesRest: 0,
      luxuriesFirstMet: 0,
    }
  }
  const { needs } = ledger
  const luxuries =
    ledger.luxuriesMade - ledger.luxuriesSold + mul(ledger.luxuriesBought, foreignWeight)
  const restWanted = ledger.luxuriesWanted - needs.luxuriesFirstWanted
  const served = serveNeeds(luxuries, needs.luxuriesFirstWanted, restWanted)
  return {
    goodsFirst: shareOf(needs.goodsFirstMet, needs.goodsFirstWanted),
    goodsRest: shareOf(
      needs.goodsMet - needs.goodsFirstMet,
      needs.goodsWanted - needs.goodsFirstWanted,
    ),
    luxuriesFirst: shareOf(served.first, needs.luxuriesFirstWanted),
    luxuriesRest: shareOf(served.rest, restWanted),
    luxuriesFirstMet: served.first,
  }
}
