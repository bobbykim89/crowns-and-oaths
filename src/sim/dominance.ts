import { atWar } from './war'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { Fleet } from './navy'
import { shipOf } from './navy-rules'

// Naval dominance: the player's hold on each sea zone, 0 to 100 points. It moves toward the player's share of
// the naval power there while its fleets hold the zone, and falls while they're away.

const HUNDRED = 100 * ONE

/** Σ over the fleets' ships of attack × (1 + the zone's terrain attack) × hull ÷ full hull. */
export function navalPower(rules: GameRules, fleets: readonly Fleet[], zone: string): Fixed {
  const kind = rules.seas.find((z) => z.key === zone)?.kind ?? 'coastal'
  let power = 0
  for (const fleet of fleets) {
    for (const ship of fleet.ships) {
      const type = shipOf(rules, ship.type)
      const strength = mul(type.attack, ONE + type.terrain[kind].attack)
      power += mul(strength, ratio(ship.hull, type.hull))
    }
  }
  return power
}

/** The player's dominance in `zone`, in Fixed points. */
export function dominanceOf(state: GameState, zone: string): Fixed {
  return state.navy.dominance[zone] ?? 0
}

/** Whether fleets of `country` are hostile to the player's at sea. */
function hostileToPlayer(state: GameState, player: string, country: string): boolean {
  return country !== player && atWar(state, player, country)
}

/**
 * A day of the player's dominance: in each zone where its fleets are at sea (not retreating) it moves `gain`
 * toward 100 × its power ÷ (its power + hostile power there); elsewhere it falls `loss`, or `hostileLoss`
 * with hostile ships there. A zone at 0 is dropped.
 */
export function dominanceDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  if (player === null) return state
  const { gain, loss, hostileLoss } = rules.navy.dominance
  const isSea = new Set(rules.seas.map((z) => z.key))
  const present = Object.values(state.navy.fleets).filter(
    (f) => !f.docked && !f.retreating && isSea.has(f.place),
  )
  const zones = new Set([
    ...Object.keys(state.navy.dominance),
    ...present.filter((f) => f.country === player).map((f) => f.place),
  ])
  const dominance: Record<string, Fixed> = {}
  for (const zone of zones) {
    const here = present.filter((f) => f.place === zone)
    const mine = here.filter((f) => f.country === player)
    const hostile = here.filter((f) => hostileToPlayer(state, player, f.country))
    const now = dominanceOf(state, zone)
    let next: Fixed
    if (mine.length > 0) {
      const own = navalPower(rules, mine, zone)
      const total = own + navalPower(rules, hostile, zone)
      const target = total === 0 ? 0 : mul(HUNDRED, ratio(own, total))
      next = now < target ? Math.min(target, now + gain) : Math.max(target, now - gain)
    } else {
      next = now - (hostile.length > 0 ? hostileLoss : loss)
    }
    next = Math.min(HUNDRED, Math.max(0, next))
    if (next > 0) dominance[zone] = next
  }
  return { ...state, navy: { ...state.navy, dominance } }
}
