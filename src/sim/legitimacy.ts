import { mul, roundDiv, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { armiesAtSea } from './landings'
import { armySoldiers, type Army } from './military'
import { recordLostOutside } from './records'
import { addSlaves } from './slaves'

// Aidmir's levers on its regions' legitimacy: an army standing idle in a region holds its slaves down, at a
// cost in soldiers and slaves; Slave Infantry raised there costs it at the order (a unit's `onRecruit`).

/** `country`'s armies standing in `region`: ashore in one of its provinces, idle (no path, not retreating). */
export function idleArmiesIn(
  state: GameState,
  rules: GameRules,
  country: string,
  region: string,
): readonly Army[] {
  const inRegion = new Set(rules.provinces.filter((p) => p.region === region).map((p) => p.key))
  const atSea = armiesAtSea(state)
  return Object.values(state.military.armies).filter(
    (a) =>
      a.country === country &&
      inRegion.has(a.province) &&
      a.path.length === 0 &&
      !a.retreating &&
      !atSea.has(a.id),
  )
}

/** Whether `army` has a regiment raised from slaves, which keeps it from holding a region down. */
export function hasSlaveRegiments(rules: GameRules, army: Army): boolean {
  const fromSlaves = new Set(rules.military.units.filter((u) => u.fromSlaves).map((u) => u.id))
  return army.regiments.some((r) => fromSlaves.has(r.unit))
}

/**
 * `country`'s armies that hold `region` down: standing idle in it (`idleArmiesIn`) with no regiment raised
 * from slaves. Mercenaries count as free soldiers.
 */
export function suppressors(
  state: GameState,
  rules: GameRules,
  country: string,
  region: string,
): readonly Army[] {
  return idleArmiesIn(state, rules, country, region).filter((a) => !hasSlaveRegiments(rules, a))
}

/**
 * Suppression's cost in `region` this month, when any army holds it down: each such army loses `losses` of
 * each regiment's soldiers, and `losses` of the region's slaves (in `country`'s provinces there) die, once.
 */
export function suppressionCost(
  state: GameState,
  rules: GameRules,
  country: string,
  region: string,
  losses: Fixed,
): GameState {
  const armies = suppressors(state, rules, country, region)
  if (armies.length === 0 || losses <= 0) return state
  const kept = { ...state.military.armies }
  let lost = 0
  for (const army of armies) {
    kept[army.id] = {
      ...army,
      regiments: army.regiments.map((r) => ({
        ...r,
        soldiers: r.soldiers - mul(r.soldiers, losses),
      })),
    }
    lost += armySoldiers(army) - armySoldiers(kept[army.id]!)
  }
  // The soldiers it costs are lost outside battle, in the country's record.
  let s: GameState = recordLostOutside(
    { ...state, military: { ...state.military, armies: kept } },
    country,
    lost,
  )
  for (const p of rules.provinces) {
    const here = s.provinces[p.key]
    if (p.region !== region || here?.owner !== country || here.slaves === 0) continue
    s = addSlaves(s, p.key, -roundDiv(here.slaves * losses, ONE))
  }
  return s
}
