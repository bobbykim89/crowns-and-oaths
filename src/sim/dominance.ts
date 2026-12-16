import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { PIRATES, type Fleet } from './navy'
import { shipOf } from './navy-rules'
import { navalHostile } from './pirates'

// Naval dominance: each country's hold on each sea zone, 0 to 100 points. It moves toward the country's share
// of the naval power there while its fleets hold the zone, and falls while they're away. Kept only for the zones
// a country has sailed.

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

/** `country`'s dominance in `zone`, in Fixed points. */
export function dominanceOf(state: GameState, country: string, zone: string): Fixed {
  return state.navy.dominance[country]?.[zone] ?? 0
}

/**
 * A day of every country's dominance, in country-list order: for each country with a record or fleets at sea
 * (not retreating; pirates have none), in each zone where its fleets are at sea it moves `gain` toward 100 × its
 * power ÷ (its power + hostile power there); elsewhere it falls `loss`, or `hostileLoss` with hostile ships
 * there. A zone at 0 is dropped, and a country with none left.
 */
export function dominanceDay(state: GameState, rules: GameRules): GameState {
  const { gain, loss, hostileLoss } = rules.navy.dominance
  const isSea = new Set(rules.seas.map((z) => z.key))
  const present = Object.values(state.navy.fleets).filter(
    (f) => !f.docked && !f.retreating && isSea.has(f.place),
  )
  const sailing = new Set(present.map((f) => f.country))
  const byZone = new Map<string, Fleet[]>()
  for (const f of present) byZone.set(f.place, [...(byZone.get(f.place) ?? []), f])
  const countries = [
    ...rules.countries,
    ...Object.keys(state.navy.dominance).filter((c) => !rules.countries.includes(c)),
  ].filter((c) => c !== PIRATES && (sailing.has(c) || state.navy.dominance[c] !== undefined))
  const dominance: Record<string, Record<string, Fixed>> = {}
  for (const country of countries) {
    const held = state.navy.dominance[country] ?? {}
    const zones = new Set([
      ...Object.keys(held),
      ...present.filter((f) => f.country === country).map((f) => f.place),
    ])
    const own: Record<string, Fixed> = {}
    for (const zone of zones) {
      const here = byZone.get(zone) ?? []
      const mine = here.filter((f) => f.country === country)
      const hostile = here.filter((f) => navalHostile(state, country, f.country))
      const now = held[zone] ?? 0
      let next: Fixed
      if (mine.length > 0) {
        const power = navalPower(rules, mine, zone)
        const total = power + navalPower(rules, hostile, zone)
        const target = total === 0 ? 0 : mul(HUNDRED, ratio(power, total))
        next = now < target ? Math.min(target, now + gain) : Math.max(target, now - gain)
      } else {
        next = now - (hostile.length > 0 ? hostileLoss : loss)
      }
      next = Math.min(HUNDRED, Math.max(0, next))
      if (next > 0) own[zone] = next
    }
    if (Object.keys(own).length > 0) dominance[country] = own
  }
  return { ...state, navy: { ...state.navy, dominance } }
}
