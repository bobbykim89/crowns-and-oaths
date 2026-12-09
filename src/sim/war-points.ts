import { roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { provinceWeight } from './ownership'

// War points, for the attackers: what they occupy of the enemy's land (less what the enemy occupies of
// theirs) plus what their battles won, within −100..100. And the stalemate: no move of more than the band
// for some years.

const HUNDRED: Fixed = 100_000_000

type Side = 'attackers' | 'defenders'

/** The war side `country` fights on, read from the war itself; null at peace or outside it. */
function sideIn(state: GameState, country: string | null): Side | null {
  const war = state.war.current
  if (!war || country === null) return null
  if (war.sides.attackers.includes(country)) return 'attackers'
  if (war.sides.defenders.includes(country)) return 'defenders'
  return null
}

/** The total weight of the provinces the countries of `side` own. */
function sideWeight(state: GameState, rules: GameRules, side: Side): number {
  let total = 0
  for (const p of rules.provinces) {
    if (sideIn(state, state.provinces[p.key]?.owner ?? null) === side) {
      total += provinceWeight(state, rules, p.key)
    }
  }
  return total
}

/** 100 × the province's weight ÷ the total weight of its owner's side's provinces (Fixed points); 0 for a province of neither side. */
export function provinceValue(state: GameState, rules: GameRules, province: string): Fixed {
  const side = sideIn(state, state.provinces[province]?.owner ?? null)
  if (side === null) return 0
  const total = sideWeight(state, rules, side)
  return total === 0 ? 0 : roundDiv(HUNDRED * provinceWeight(state, rules, province), total)
}

/** The attackers' war points: occupied provinces (theirs held by the enemy count against), battles, and the total within −100..100. */
export function warPoints(
  state: GameState,
  rules: GameRules,
): { occupied: Fixed; battles: Fixed; total: Fixed } {
  const war = state.war.current
  if (!war) return { occupied: 0, battles: 0, total: 0 }
  // Weights held by the other side, each over its owners' side's total, so taking everything is 100.
  const held: Record<Side, number> = { attackers: 0, defenders: 0 }
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (!here || here.occupier === null) continue
    const owner = sideIn(state, here.owner)
    const occupier = sideIn(state, here.occupier)
    if (owner === null || occupier === null || owner === occupier) continue
    held[owner] += provinceWeight(state, rules, p.key)
  }
  const share = (side: Side) => {
    const total = sideWeight(state, rules, side)
    return total === 0 ? 0 : roundDiv(HUNDRED * held[side], total)
  }
  const occupied = share('defenders') - share('attackers')
  const total = Math.max(-HUNDRED, Math.min(HUNDRED, occupied + war.battles))
  return { occupied, battles: war.battles, total }
}

/** Whether the war's points have held within the band for the stalemate years. */
export function isStalemate(state: GameState, rules: GameRules): boolean {
  const war = state.war.current
  if (!war) return false
  const { stalemateYears } = rules.military.war.peace
  return state.day - war.calm.since >= monthsToDays(rules, stalemateYears * 12)
}

/** The stalemate clock moved on: reset to today's points when they have left the band around it. */
export function withCalm(state: GameState, rules: GameRules): GameState {
  const war = state.war.current
  if (!war) return state
  const { total } = warPoints(state, rules)
  if (Math.abs(total - war.calm.points) <= rules.military.war.peace.stalemateBand) return state
  return {
    ...state,
    war: { ...state.war, current: { ...war, calm: { points: total, since: state.day } } },
  }
}
