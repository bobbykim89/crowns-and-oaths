import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { largeFriendsOf, priceOf } from './market'
import { rareShare } from './rare'
import type { TradeGood } from './trade-rules'

// What one country pays another for a good: the partner's price, changed by who deals with whom.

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
 * seller (`largeTerms`). Never 0: a price divides what a buyer can pay.
 */
export function dealPrice(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
  good: TradeGood,
  at: string,
): Fixed {
  const { luxuries, large } = rules.trade
  let price = priceOf(state, rules, at, good)
  if (good === 'luxuries')
    price = mul(price, ONE + mul(luxuries.rarePrice, rareShare(state, rules, seller, buyer)))
  const terms = largeTerms(state, rules, seller, buyer)
  if (terms.buyer) price = mul(price, ONE + large.change)
  if (terms.seller) price = mul(price, ONE - large.change)
  return Math.max(1, price)
}
