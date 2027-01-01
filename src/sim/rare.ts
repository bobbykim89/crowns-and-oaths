import { withLuxuries } from './first-day'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'

// Which of a seller's luxuries are rare to a buyer: those of a kind it doesn't make at home. Plain ones never are.

/** The kinds `seller` makes today and `buyer` doesn't. */
export function rareKinds(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
): readonly string[] {
  const sold = withLuxuries(state, rules, seller).luxuriesToday.kinds
  const home = withLuxuries(state, rules, buyer).luxuriesToday.kinds
  return Object.keys(sold).filter((kind) => sold[kind]! > 0 && (home[kind] ?? 0) <= 0)
}

/** Those kinds' share of all the luxuries `seller` makes today (0..ONE), and so of each of its shipments. */
export function rareShare(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
): Fixed {
  const { made, kinds } = withLuxuries(state, rules, seller).luxuriesToday
  if (made <= 0) return 0
  const rare = rareKinds(state, rules, seller, buyer).reduce((sum, kind) => sum + kinds[kind]!, 0)
  return Math.min(ONE, ratio(rare, made))
}

/** What a unit of `seller`'s luxuries counts toward `buyer`'s want: a rare one `rareWeight`, any other ONE. */
export function luxuryWorth(
  state: GameState,
  rules: GameRules,
  seller: string,
  buyer: string,
): Fixed {
  const { rareWeight } = rules.trade.luxuries
  return ONE + mul(rareWeight - ONE, rareShare(state, rules, seller, buyer))
}
