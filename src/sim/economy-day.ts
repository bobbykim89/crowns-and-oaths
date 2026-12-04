import type { StockId } from './economy-rules'
import type { CountryState, Ledger, ProvinceState } from './economy-state'
import { mul, ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { provinceOutput } from './province-output'

// One day of the economy for every country: each owned province's output, recomputed from scratch, then
// workshops, then food. Countries go in rules order; unowned land does nothing.

/** The day's economy for every country, before `advanceDay` moves the date. */
export function runEconomyDay(state: GameState, rules: GameRules): GameState {
  const provinces: Record<string, ProvinceState> = { ...state.provinces }
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    const country = countries[id]!
    const stock: Record<StockId, Fixed> = { ...country.stock }
    const month: Ledger = structuredLedger(country.month)
    let farming = 0
    let demand = 0
    let workshops = 0

    for (const p of rules.provinces) {
      if (p.owner !== id) continue
      const o = provinceOutput(state, rules, p.key)
      stock.gold += o.tax + o.corruption
      stock.minerals += o.minerals
      stock.goods += o.goods
      month.gold.tax += o.tax
      month.gold.corruption += o.corruption
      month.minerals.mined += o.minerals
      month.goods.made += o.goods
      month.luxuriesMade += o.luxuries
      month.luxuriesWanted += o.luxuriesWanted
      farming += o.farming
      demand += o.eaten
      workshops += o.workshops
      const here = provinces[p.key]!
      provinces[p.key] = {
        ...here,
        foodMade: here.foodMade + o.farming,
        foodEaten: here.foodEaten + o.eaten,
      }
    }

    // Workshops share whatever minerals there are.
    const workshop = rules.buildings.find((b) => b.effects.workshop)?.effects.workshop
    let share = ONE
    if (workshop && workshops > 0) {
      const need = workshops * workshop.mineralsPerDay
      // Divide only a stock smaller than the day's need: a large stock times ONE would overflow.
      share = stock.minerals >= need ? ONE : roundDiv(stock.minerals * ONE, need)
      const used = mul(need, share)
      const goods = mul(workshops * workshop.goodsPerDay, share)
      const equipment = mul(workshops * workshop.equipmentPerDay, share)
      stock.minerals -= used
      stock.goods += goods
      stock.equipment += equipment
      month.minerals.workshops -= used
      month.goods.workshops += goods
      month.equipment.workshops += equipment
    }

    // Food: the harvest in, the people's meals out, then the store's cap.
    stock.food += farming - demand
    let unmet = 0
    if (stock.food < 0) {
      unmet = -stock.food
      stock.food = 0
    }
    month.food.farming += farming
    month.food.eaten -= demand - unmet
    month.foodUnmet += unmet
    const cap = demand * rules.economy.food.storeDays
    if (stock.food > cap) {
      month.food.spoiled -= stock.food - cap
      stock.food = cap
    }

    countries[id] = { ...country, stock, month, workshopShare: share }
  }
  return { ...state, provinces, countries }
}

/** A copy of a ledger to add to, leaving the old state alone. */
function structuredLedger(l: Ledger): Ledger {
  return {
    gold: { ...l.gold },
    food: { ...l.food },
    minerals: { ...l.minerals },
    goods: { ...l.goods },
    equipment: { ...l.equipment },
    foodUnmet: l.foodUnmet,
    luxuriesMade: l.luxuriesMade,
    luxuriesWanted: l.luxuriesWanted,
  }
}
