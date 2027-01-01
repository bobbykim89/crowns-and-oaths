import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { largeFriendsOf, priceOf } from './market'
import { rareShare } from './rare'
import type { TradeGood } from './trade-rules'

// What one country pays another for a good: the partner's price, changed by who deals with whom.

/** A good a middleman route would carry from `seller` to `buyer`, both foreign to its owner. */
export interface MiddlemanOffer {
  seller: string
  buyer: string
  good: TradeGood
}

export { luxuryWorth, rareKinds, rareShare } from './rare'

/** Which side of a deal is a large country trading with one it isn't friendly with (`TradeRules.large`). */
export function largeTerms(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
): { seller: boolean; buyer: boolean } {
  const worse = (country: string, other: string) => {
    const friends = largeFriendsOf(state, rules, country)
    return friends !== null && !friends.includes(other)
  }
  return { seller: worse(seller, buyer), buyer: worse(buyer, seller) }
}

/**
 * The gold a unit of `good` costs when `seller` sells it to `buyer`: `at`'s price this month (the route's partner),
 * dearer for the share of luxuries that is rare to the buyer, dearer again to a large buyer and cheaper from a large
 * seller (`largeTerms`). Through a middleman, luxuries are made by `from` and rare to `to`. Never 0: a price divides
 * what a buyer can pay.
 */
export function dealPrice(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
  good: TradeGood,
  at: string,
  from = seller,
  to = buyer,
): Fixed {
  const { luxuries } = rules.trade
  let price = priceOf(state, rules, at, good)
  if (good === 'luxuries')
    price = mul(price, ONE + mul(luxuries.rarePrice, rareShare(state, rules, from, to)))
  return onTerms(state, rules, seller, buyer, price)
}

/** `dealPrice` before rarity, which changes both prices of a middleman route alike. */
export const plainPrice = (
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
  good: TradeGood,
  at: string,
): Fixed => onTerms(state, rules, seller, buyer, priceOf(state, rules, at, good))

/** `price` when `seller` sells to `buyer`, by their `largeTerms`. */
function onTerms(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
  price: Fixed,
): Fixed {
  const { large } = rules.trade
  const terms = largeTerms(state, rules, seller, buyer)
  const dearer = terms.buyer ? mul(price, ONE + large.change) : price
  return Math.max(1, terms.seller ? mul(dearer, ONE - large.change) : dearer)
}

/** What `owner` pays `offer`'s seller for a unit this month, and what its buyer pays `owner` for it. */
export function middlemanPrices(
  state: GameState,
  rules: GameRules,
  owner: string,
  { seller, buyer, good }: MiddlemanOffer,
): { buys: Fixed; sells: Fixed } {
  return {
    buys: dealPrice(state, rules, seller, owner, good, seller, seller, buyer),
    sells: dealPrice(state, rules, owner, buyer, good, buyer, seller, buyer),
  }
}
