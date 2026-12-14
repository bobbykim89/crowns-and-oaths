import type { CountryState } from './economy-state'
import { outsideEconomy } from './economy-state'
import { fixed, mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { coveringMeter, isColony } from './faction-rules'
import { factionBonus } from './meters'
import { isCore, ownedBy } from './ownership'
import { freePeople } from './slaves'

// Manpower: the people a country could draft, a share of the free population in its provinces not in
// revolt, set by national stability: the pool's maximum. Recruiting and refilling regiments spend the pool;
// each 1st it refills a share of the maximum.

/** A hundredth of a percent, as a ratio: the share's step, so it shows exactly as "5.64%". */
const SHARE_STEP = 100

/**
 * base + (stability − stability's base) x perPoint, kept within min..max, as a ratio rounded to a
 * hundredth of a percent.
 */
export function draftableShare(rules: GameRules, stability: Fixed): Fixed {
  const { manpower, stability: rule } = rules.government
  const share = manpower.base + mul(stability - rule.base, manpower.perPoint)
  const stepped = roundDiv(share, SHARE_STEP) * SHARE_STEP
  return Math.min(manpower.max, Math.max(manpower.min, stepped))
}

/**
 * Whole people: the draftable share of the people in `country`'s provinces not in revolt, rounded down.
 * A non-core province's people count less (cores.manpower), rounded down.
 */
export function manpowerOf(state: GameState, rules: GameRules, country: string): number {
  const people = draftablePeople(state, rules, country)
  const share = draftableShare(rules, state.countries[country]!.stability)
  const base = Math.floor((people * share) / ONE)
  // The faction's bonus on the whole people, kept small enough to stay exact.
  const bonus = factionBonus(state, rules, country, 'manpower')
  return bonus === 0 ? base : Math.floor((base * (ONE + bonus)) / ONE)
}

/**
 * Every country's manpower, from today's stability and provinces, with its pool cut to it (line
 * `manpower.cut`). With `refill`
 * (each 1st), the pool first gains 1/refillMonths of the maximum, never passing it, on the line
 * `manpower.refill`.
 */
export function withManpower(
  state: GameState,
  rules: GameRules,
  options: { refill?: boolean } = {},
): GameState {
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    const here = countries[id]!
    const manpower = manpowerOf(state, rules, id)
    const max = fixed(manpower)
    const gain = options.refill
      ? roundDiv(manpower * ONE, rules.government.manpower.refillMonths)
      : 0
    const refilled = Math.min(gain, Math.max(0, max - here.manpowerPool))
    const cut = Math.min(0, max - here.manpowerPool)
    const pool = here.manpowerPool + refilled + cut
    const lines = here.month.manpower
    countries[id] = {
      ...here,
      manpower,
      manpowerPool: pool,
      month:
        refilled === 0 && cut === 0
          ? here.month
          : {
              ...here.month,
              manpower: { ...lines, refill: lines.refill + refilled, cut: lines.cut + cut },
            },
    }
  }
  return { ...state, countries }
}

/**
 * The share of its manpower a colony of the player's gives: its covering meter's value ÷ max, when that meter
 * scales manpower (Leon's bond). Null for anyone else, and for a country with no such meter.
 */
export function colonyManpowerShare(
  state: GameState,
  rules: GameRules,
  country: string,
): Fixed | null {
  if (country !== state.player) return null
  const m = coveringMeter(rules, country)
  const value = m ? state.factions[country]?.meters[m.id]?.value : undefined
  if (!m?.covers?.manpower || value === undefined || m.max <= 0) return null
  return ratio(value, m.max)
}

/**
 * The people `country`'s manpower is drawn from: its provinces' people, leaving out those in revolt or
 * occupied, a colony's scaled by the bond (rounded down), a non-core province's cut by cores.manpower
 * (rounded down).
 */
export function draftablePeople(state: GameState, rules: GameRules, country: string): number {
  const nonCore = ONE + rules.military.war.cores.manpower
  const colonies = colonyManpowerShare(state, rules, country)
  let people = 0
  for (const p of ownedBy(state, rules, country)) {
    const here = state.provinces[p.key]!
    if (outsideEconomy(here)) continue
    let free = freePeople(here)
    if (colonies !== null && isColony(state, rules, p.key))
      free = Math.floor((free * colonies) / ONE)
    people += isCore(state, p.key) ? free : Math.floor((free * nonCore) / ONE)
  }
  return people
}
