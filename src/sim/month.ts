import { savingsAfter } from './ai-savings'
import { nextFloat } from './dice'
import { isDormant } from './faction-rules'
import { emptyLedger, foodUnmetShare, outsideEconomy } from './economy-state'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { recordMonth } from './records'
import { heritageBonus } from './heritage-rules'
import { withPopulation } from './slaves'
import { provinceEffectTotal } from './classes'

// What happens when the calendar turns: the month's close on every 1st, the harvest roll each 1 January.

/** Rolls every country's harvest for the year, in country order, with the game's dice; a dormant one rolls none. */
export function rollHarvests(state: GameState, rules: GameRules): GameState {
  let dice = state.dice
  const countries = { ...state.countries }
  for (const id of rules.countries) {
    // A sleeping country has no fields to harvest.
    if (isDormant(state, rules, id)) continue
    const [roll, next] = nextFloat(dice)
    dice = next
    const target = roll * 100
    let running = 0
    const harvests = rules.economy.harvests
    let chosen = harvests[harvests.length - 1]!
    for (const h of harvests) {
      running += h.chance
      if (target < running) {
        chosen = h
        break
      }
    }
    countries[id] = { ...countries[id]!, harvest: chosen.id }
  }
  return { ...state, dice, countries }
}

/**
 * Splits `total` whole people between `weights` in proportion, so the shares add up to exactly `total`:
 * each gets the whole part of its share, then the leftover goes one at a time to the largest remainders
 * (ties: earlier first).
 */
export function shareOut(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (total === 0 || sum <= 0) return weights.map(() => 0)
  const shares = weights.map((w) => Math.floor((total * w) / sum))
  const remainders = weights.map((w) => (total * w) % sum)
  let left = total - shares.reduce((a, b) => a + b, 0)
  const order = weights.map((_, i) => i).sort((a, b) => remainders[b]! - remainders[a]! || a - b)
  for (const i of order) {
    if (left === 0) break
    shares[i]!++
    left--
  }
  return shares
}

/**
 * The 1st of a month: each country's month becomes last month, and every owned province's population
 * grows, moves away or dies by last month's food (spec, "Population change"). Unowned land never changes;
 * a province in revolt keeps its people and its last shortfall, records no change, and nobody moves in. The
 * month's gold income goes into each country's record.
 */
export function closeMonth(state: GameState, rules: GameRules): GameState {
  const { population: rates } = rules.economy
  const provinces = { ...state.provinces }
  const countries = { ...state.countries }
  const regionOf = new Map(rules.provinces.map((p) => [p.key, p.region ?? undefined]))
  for (const id of rules.countries) {
    const country = countries[id]!
    const last = country.month
    const savings = country.savings && savingsAfter(country.savings, last)
    countries[id] = { ...country, lastMonth: last, month: emptyLedger(), savings }

    const shortage = last.foodUnmet > 0
    const unmetShare = foodUnmetShare(last)

    const mine = rules.provinces
      .filter((p) => state.provinces[p.key]!.owner === id)
      .map((p) => p.key)
    const owned = mine.filter((key) => !outsideEconomy(provinces[key]!))
    for (const key of mine) {
      // Food it recorded before rising that month is dropped with the rest of its economy, and its people
      // didn't change: its record says so rather than repeating the month before.
      if (outsideEconomy(provinces[key]!)) {
        provinces[key] = {
          ...provinces[key]!,
          foodMade: 0,
          foodEaten: 0,
          lastChange: { grew: 0, movedAway: 0, movedIn: 0, died: 0 },
        }
      }
    }
    const changes = owned.map((key) => {
      const p = provinces[key]!
      const own = p.foodMade - p.foodEaten
      // Its own food's surplus or shortfall as a share of what it ate.
      const ofEaten = (amount: Fixed) => (p.foodEaten === 0 ? ONE : ratio(amount, p.foodEaten))
      const bonus = Math.min(rates.surplusBonus, mul(rates.surplusBonus, ofEaten(Math.max(0, own))))
      // The owner's heritage may raise the rate in the province's region.
      const region = regionOf.get(key)
      // An infirmary adds its growth after the heritage's.
      const rate =
        mul(rates.growth + bonus, ONE + heritageBonus(rules, id, 'population.growth', region)) +
        provinceEffectTotal(state, rules, key, (e) => e.growth)
      const grew = !shortage && own >= 0 ? roundDiv(p.population * rate, ONE * 12) : 0
      const movedAway =
        own < 0
          ? roundDiv(p.population * mul(rates.moveAway, Math.min(ONE, ofEaten(-own))), ONE * 12)
          : 0
      const died = shortage ? roundDiv(p.population * mul(rates.deaths, unmetShare), ONE * 12) : 0
      return { key, own, grew, movedAway, died }
    })

    const leaving = changes.reduce((sum, c) => sum + c.movedAway, 0)
    const surplus = changes.map((c) => Math.max(0, c.own))
    const anywhere = surplus.some((s) => s > 0)
    const arriving = anywhere ? shareOut(leaving, surplus) : changes.map(() => 0)

    changes.forEach((c, i) => {
      const p = provinces[c.key]!
      const movedAway = anywhere ? c.movedAway : 0
      const movedIn = arriving[i]!
      provinces[c.key] = {
        // Slaves and the free change together, each by its share.
        ...withPopulation(
          rules,
          p,
          Math.max(1, p.population + c.grew - movedAway + movedIn - c.died),
        ),
        foodMade: 0,
        foodEaten: 0,
        // Its own farming's shortfall as a share of what it ate: a local cause of stability.
        shortfall: p.foodEaten === 0 ? 0 : ratio(Math.max(0, -c.own), p.foodEaten),
        lastChange: { grew: c.grew, movedAway, movedIn, died: c.died },
      }
    })
  }
  // Each country's closed month goes into its record: the gold it earned.
  let closed: GameState = { ...state, provinces, countries }
  for (const id of rules.countries) closed = recordMonth(closed, id, state.countries[id]!.month)
  return closed
}
