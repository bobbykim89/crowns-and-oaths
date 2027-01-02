import { mayEnter } from './army-paths'
import type { GameRules, GameState } from './game'
import { cargoAway, isFriendlyShore, landingOf } from './landings'
import { inBattle, type Army } from './military'
import { cargoOf } from './navy'
import { controllerOf, ownedBy } from './ownership'
import { atWar } from './war'

// Stranded armies: a peace can leave an army in an ally's land (or land no one owns) with no way home.

/** The bodies of water `province` lies on. */
const watersOf = (rules: GameRules, province: string) =>
  rules.seas.filter((z) => z.touches.includes(province)).map((z) => z.water)

/**
 * Whether `army` stands outside its country's land with no way on: over land it may enter it reaches neither
 * its country's land, nor an enemy to fight at war, nor a shore to sail from to one of its country's own, for
 * which its country needs a cargo ship (one away at sea counts: it comes back). Never one in a battle,
 * retreating or at sea, nor one whose country has no land.
 */
export function isStranded(state: GameState, rules: GameRules, army: Army): boolean {
  const country = army.country
  if (state.provinces[army.province]?.owner === country) return false
  if (army.retreating || inBattle(state, army.id) || landingOf(state, army.id)) return false
  const own = ownedBy(state, rules, country)
  if (own.length === 0) return false

  const ships = cargoOf(state, rules, country) + cargoAway(state, rules, country) > 0
  const home = new Set(ships ? own.flatMap((p) => watersOf(rules, p.key)) : [])
  const neighbours = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
  const seen = new Set([army.province])
  // The set grows while it is walked: every province reached is looked at once.
  for (const at of seen) {
    const owner = state.provinces[at]?.owner ?? null
    const holder = controllerOf(state, at)
    if (owner === country) return false
    if (owner !== null && atWar(state, country, owner)) return false
    if (holder !== null && atWar(state, country, holder)) return false
    if (
      isFriendlyShore(state, rules, country, at) &&
      watersOf(rules, at).some((water) => home.has(water))
    ) {
      return false
    }
    for (const next of neighbours.get(at) ?? []) {
      if (!seen.has(next) && mayEnter(state, rules, country, next)) seen.add(next)
    }
  }
  return true
}
