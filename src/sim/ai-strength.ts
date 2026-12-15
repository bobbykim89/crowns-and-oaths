import { mulWide, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { unitOf } from './military'

// Strength: the soldiers of a side's armies, each weighed by the average of its unit's attack and defense.

/** The strength of the armies of `countries`: Σ soldiers × (attack + defense) ÷ 2. */
export function strengthOf(
  state: GameState,
  rules: GameRules,
  countries: readonly string[],
): Fixed {
  let total = 0
  for (const army of Object.values(state.military.armies)) {
    if (!countries.includes(army.country)) continue
    for (const r of army.regiments) total += regimentStrength(rules, r)
  }
  return total
}

/** One regiment's strength: its soldiers × the average of its unit's attack and defense. */
export function regimentStrength(
  rules: GameRules,
  regiment: { unit: string; soldiers: Fixed },
): Fixed {
  const unit = unitOf(rules, regiment.unit)
  return mulWide(regiment.soldiers, Math.round((unit.attack + unit.defense) / 2))
}
