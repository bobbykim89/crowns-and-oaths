import { addGold, type CountryState, type Ledger } from './economy-state'
import { mul, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { needsMet } from './needs'

// Markets: a market's province takes the first claim on the national goods and luxuries, and the market
// earns a share of the value of what that claim consumed. A day's luxuries aren't settled until trade runs,
// so the month's markets are paid on the 1st, from its record, before it closes.

/** A month's market gold: `goldShare` × the value of the goods and luxuries its markets' claims consumed. */
export function marketGold(rules: GameRules, ledger: Ledger): Fixed {
  const { goldShare, goodsValue, luxuriesValue } = rules.economy.market
  const luxuries = needsMet(ledger, rules.trade.luxuries.foreignWeight).luxuriesFirstMet
  return mul(goldShare, mul(ledger.needs.goodsFirstMet, goodsValue) + mul(luxuries, luxuriesValue))
}

/** The 1st, before the month closes: each country's markets paid into its gold, on the Markets line. */
export function payMarkets(state: GameState, rules: GameRules): GameState {
  let countries: Record<string, CountryState> | null = null
  for (const id of rules.countries) {
    const country = state.countries[id]!
    const gold = marketGold(rules, country.month)
    if (gold === 0) continue
    countries ??= { ...state.countries }
    countries[id] = {
      ...country,
      stock: { ...country.stock, gold: country.stock.gold + gold },
      month: addGold(country.month, 'markets', gold),
    }
  }
  return countries === null ? state : { ...state, countries }
}
