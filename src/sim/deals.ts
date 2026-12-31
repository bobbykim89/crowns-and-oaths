import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { priceOf } from './market'
import { rareShare } from './rare'
import type { TradeGood } from './trade-rules'

// What one country pays another for a good: the partner's price, changed by who deals with whom.

export { luxuryWorth, rareKinds, rareShare } from './rare'

/**
 * The gold a unit of `good` costs when `seller` sells it to `buyer`: `at`'s price this month (the route's partner),
 * dearer for the share of luxuries that is rare to the buyer. Never 0: a price divides what a buyer can pay.
 */
export function dealPrice(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
  good: TradeGood,
  at: string,
): Fixed {
  const price = priceOf(state, rules, at, good)
  if (good !== 'luxuries') return price
  const rare = mul(rules.trade.luxuries.rarePrice, rareShare(state, rules, seller, buyer))
  return Math.max(1, mul(price, ONE + rare))
}
