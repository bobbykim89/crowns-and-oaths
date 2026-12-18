import { ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { provinceWeight } from './ownership'
import { sideIn, withWar, type War, type WarSide } from './war'

// War points, for the attackers: what they occupy of the enemy's land (less what the enemy occupies of
// theirs) plus what their battles won, within −100..100. And the stalemate: no move of more than the band
// for some years.

type Side = WarSide

const HUNDRED: Fixed = 100_000_000

/** `part` of `whole` as war points: 100 × part ÷ whole, through `ratio` so a populous capital stays exact. */
const share = (part: Fixed, whole: Fixed): Fixed => ratio(part, whole) * 100

/** The side `country` fights on in `war`; null for none or no country. */
function sideOfIn(war: War, country: string | null): Side | null {
  return country === null ? null : sideIn(war, country)
}

/** The total weight of the provinces the countries of `side` own (Fixed). */
function sideWeight(state: GameState, rules: GameRules, war: War, side: Side): Fixed {
  let total = 0
  for (const p of rules.provinces) {
    if (sideOfIn(war, state.provinces[p.key]?.owner ?? null) === side) {
      total += provinceWeight(state, rules, p.key)
    }
  }
  return total
}

/** 100 × the province's weight ÷ the total weight of its owner's side's provinces in `war` (Fixed points); 0 for a province of neither side. */
export function provinceValue(
  state: GameState,
  rules: GameRules,
  war: War,
  province: string,
): Fixed {
  const side = sideOfIn(war, state.provinces[province]?.owner ?? null)
  if (side === null) return 0
  const total = sideWeight(state, rules, war, side)
  return total === 0 ? 0 : share(provinceWeight(state, rules, province), total)
}

/** The attackers' war points in `war`: occupied provinces (theirs held by the enemy count against), battles, and the total within −100..100. */
export function warPoints(
  state: GameState,
  rules: GameRules,
  war: War,
): { occupied: Fixed; battles: Fixed; total: Fixed } {
  // Weights held by the other side, each over its owners' side's total, so taking everything is 100.
  const held: Record<Side, Fixed> = { attackers: 0, defenders: 0 }
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (!here || here.occupier === null) continue
    const owner = sideOfIn(war, here.owner)
    const occupier = sideOfIn(war, here.occupier)
    if (owner === null || occupier === null || owner === occupier) continue
    held[owner] += provinceWeight(state, rules, p.key)
  }
  const heldShare = (side: Side) => {
    const total = sideWeight(state, rules, war, side)
    return total === 0 ? 0 : share(held[side], total)
  }
  const occupied = heldShare('defenders') - heldShare('attackers')
  const total = Math.max(-HUNDRED, Math.min(HUNDRED, occupied + war.battles))
  return { occupied, battles: war.battles, total }
}

/** Whether `war`'s points have held within the band for the stalemate years. */
export function isStalemate(state: GameState, rules: GameRules, war: War): boolean {
  const { stalemateYears } = rules.military.war.peace
  return state.day - war.calm.since >= monthsToDays(rules, stalemateYears * 12)
}

/** Each war's stalemate clock moved on: reset to today's points when they have left the band around it. */
export function withCalm(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const war of state.war.wars) {
    const { total } = warPoints(s, rules, war)
    if (Math.abs(total - war.calm.points) <= rules.military.war.peace.stalemateBand) continue
    s = withWar(s, { ...war, calm: { points: total, since: s.day } })
  }
  return s
}
