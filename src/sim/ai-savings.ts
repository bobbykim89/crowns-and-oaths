import { incomeOf, otherBills, peaceThreat } from './ai-armies'
import { AREAS, profileOf, type Area, type ByArea } from './ai-rules'
import { strengthOf } from './ai-strength'
import type { CountryState, Ledger, Savings } from './economy-state'
import { mul, mulWide, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { TradeGood } from './trade-rules'
import { inAnyWar } from './war'

// An AI country's money, split between four areas with savings of their own: its army, its navy, its buildings and
// its trade. Each month an area saves its share of the free income and pays for its own spending, so none can spend
// what another has saved. The shares are its stage's priorities, shifted by its situation.

const each = (amount: (area: Area) => Fixed): ByArea => ({
  army: amount('army'),
  navy: amount('navy'),
  building: amount('building'),
  trade: amount('trade'),
})

const total = (amounts: ByArea): Fixed => AREAS.reduce((sum, a) => sum + amounts[a], 0)

/** What each area paid in `month`: its gold lines, and for trade what its routes bought. */
function spending({ gold, imports }: Ledger): ByArea {
  return {
    army: -(gold.armies + gold.commanders + gold.recruiting + gold.mercenaries),
    navy: -(gold.navy + gold.admirals + gold.shipbuilding + gold.repairs),
    building: -gold.construction,
    trade: imports - gold.routes,
  }
}

/** Whether trade's savings pay for `good` from abroad; food and equipment are bought in a crisis, from any savings. */
export const isImport = (good: TradeGood): boolean => good !== 'food' && good !== 'equipment'

/** What `country`'s own routes paid last month for minerals, goods, coal and luxuries (≥ 0). */
export const importsLast = (state: GameState, country: string): Fixed =>
  state.countries[country]?.lastMonth?.imports ?? 0

/**
 * The gold a month `country` shares out: last month's income with what it paid for imports added back, less the
 * bills of no area (buildings, advisors, cargo ships, reparations paid). Never below 0, and 0 before a month closes.
 */
export function freeIncome(state: GameState, country: string): Fixed {
  const gold = state.countries[country]?.lastMonth?.gold
  if (!gold) return 0
  const bills = otherBills(state, country) - gold.navy - gold.admirals
  return Math.max(0, incomeOf(state, country) + importsLast(state, country) + bills)
}

/**
 * `country`'s shares as things stand: its stage's priorities, with part of them moved by the first of these that
 * holds: a war (to the army), a rival far stronger than it (to the army), its people short of luxuries (to trade).
 */
export function sharesNow(state: GameState, rules: GameRules, country: string): ByArea {
  const { priorities } = profileOf(state, rules, country)
  const { war, threat, threatRatio, luxuriesBelow, unhappy } = rules.ai.savings
  const { army, building, trade } = priorities
  if (inAnyWar(state, country)) {
    const fromBuilding = mul(building, war)
    const fromTrade = mul(trade, war)
    return {
      ...priorities,
      army: army + fromBuilding + fromTrade,
      building: building - fromBuilding,
      trade: trade - fromTrade,
    }
  }
  const rival = mulWide(peaceThreat(state, rules, country), threatRatio)
  if (strengthOf(state, rules, [country]) < rival) {
    const moved = mul(building, threat)
    return { ...priorities, army: army + moved, building: building - moved }
  }
  const last = state.countries[country]?.lastMonth
  const got = last ? last.luxuriesMade - last.luxuriesSold + last.luxuriesWorth : 0
  if (last && got < mulWide(last.luxuriesWanted, luxuriesBelow)) {
    const moved = mul(building, unhappy)
    return { ...priorities, building: building - moved, trade: trade + moved }
  }
  return priorities
}

/** `country`'s shares this month, set at its think; its profile's own priorities before its first. */
export function sharesOf(state: GameState, rules: GameRules, country: string): ByArea {
  return state.countries[country]?.savings?.shares ?? profileOf(state, rules, country).priorities
}

/** What each area has left of its `savings`, `month` being the month so far: what it saved less what it has paid since. */
const left = (savings: Savings, month: Ledger): ByArea => {
  const paid = spending(month)
  return each((a) => Math.max(0, savings.saved[a] - (paid[a] - savings.counted[a])))
}

/**
 * What each area of `here` may spend of its savings now: what it has left, less its part of what the treasury is short
 * of them all, by what each had saved. So one that spends its part takes no more of the others'.
 */
function parts(here: CountryState, savings: Savings): ByArea {
  const gold = Math.max(0, here.stock.gold)
  let rest = left(savings, here.month)
  // A pass either covers the shortfall or leaves an area with nothing, so four are enough.
  for (let pass = 0; pass < AREAS.length; pass++) {
    const short = total(rest) - gold
    if (short <= 0) break
    const held = rest
    const weights = each((a) => (held[a] > 0 ? Math.max(savings.saved[a], held[a]) : 0))
    const all = total(weights)
    rest = each((a) => Math.max(0, held[a] - Math.ceil((weights[a] / all) * short)))
  }
  return rest
}

/** `savings` as `closed`, the month so far, ends: what each area paid in it since the think is still to come off. */
export function savingsAfter(savings: Savings, closed: Ledger): Savings {
  const paid = spending(closed)
  return { ...savings, counted: each((a) => savings.counted[a] - paid[a]) }
}

/**
 * `state` with `country`'s savings as its think starts: each area's share of its free income added and what it has
 * paid since the last think taken off, then held to the area's limit and, all together, to the treasury. The first
 * time, its treasury split by its shares.
 */
export function withSavings(state: GameState, rules: GameRules, country: string): GameState {
  const here = state.countries[country]
  if (!here) return state
  const { limits } = rules.ai.savings
  const gold = Math.max(0, here.stock.gold)
  const shares = sharesNow(state, rules, country)
  const counted = spending(here.month)
  const { savings: old, lastMonth } = here
  let saved: ByArea
  if (old === null || lastMonth === null) {
    saved = each((a) => mulWide(gold, shares[a]))
  } else {
    const free = freeIncome(state, country)
    saved = each((a) =>
      Math.max(0, old.saved[a] + mul(free, shares[a]) - (counted[a] - old.counted[a])),
    )
  }
  saved = each((a) => Math.min(saved[a], limits[a]))
  const sum = total(saved)
  if (sum > gold) {
    const held = saved
    saved = each((a) => Math.floor((held[a] / sum) * gold))
  }
  const savings: Savings = { shares, saved, counted }
  return { ...state, countries: { ...state.countries, [country]: { ...here, savings } } }
}

/**
 * What `areas` of `country` may spend together at its think: what they have left of their savings and the gold no area
 * saved; or, when its treasury holds less than all four have left, their part of it. Its whole treasury before its
 * first think.
 */
export function available(state: GameState, country: string, ...areas: readonly Area[]): Fixed {
  const here = state.countries[country]
  return here ? availableIn(here, ...areas) : 0
}

/** `available` for the country as `here` has it. */
export function availableIn(here: CountryState, ...areas: readonly Area[]): Fixed {
  const gold = Math.max(0, here.stock.gold)
  if (here.savings === null) return gold
  const unsaved = Math.max(0, gold - total(left(here.savings, here.month)))
  const own = parts(here, here.savings)
  return areas.reduce((sum, a) => sum + own[a], unsaved)
}

/**
 * The gold `country` may pay this month, in all, for minerals, goods, coal and luxuries from abroad: trade's share of
 * its free income, or what it has paid and what trade has left of its savings, whichever is more. Its treasury before
 * its first think.
 */
export function importRoom(state: GameState, rules: GameRules, country: string): Fixed {
  const here = state.countries[country]
  if (!here) return 0
  const { savings, month } = here
  if (savings === null) return Math.max(0, here.stock.gold)
  const share = mul(freeIncome(state, country), sharesOf(state, rules, country).trade)
  return Math.max(share, month.imports + parts(here, savings).trade)
}

/**
 * `state` with `fee`, which `country` has just paid to open a route that earns, charged to trade as far as what it might
 * spend went and the rest to building: such a route is an investment, as a building is.
 */
export function investFee(state: GameState, country: string, fee: Fixed): GameState {
  const here = state.countries[country]
  if (!here?.savings || fee <= 0) return state
  const { stock, month, savings } = here
  const unpaid: CountryState = {
    ...here,
    stock: { ...stock, gold: stock.gold + fee },
    month: { ...month, gold: { ...month.gold, routes: month.gold.routes + fee } },
  }
  const rest = Math.max(0, fee - parts(unpaid, savings).trade)
  if (rest === 0) return state
  const { counted } = savings
  const charged: ByArea = {
    ...counted,
    building: counted.building - Math.min(rest, left(savings, month).building),
    trade: counted.trade + rest,
  }
  const paid: CountryState = { ...here, savings: { ...savings, counted: charged } }
  return { ...state, countries: { ...state.countries, [country]: paid } }
}
