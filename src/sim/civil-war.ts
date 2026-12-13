import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'

// Muberk's civil war: which provinces rise when the Balance of Power tips past its edge.

/**
 * The provinces a civil war takes from `country`: ⌊its provinces ÷ 3⌋ of them, furthest from its capital
 * first by steps over its own provinces (one it can't reach that way is furthest of all), ties to the lower
 * ID. Never the capital.
 */
export function civilWarProvinces(
  state: GameState,
  rules: GameRules,
  country: string,
): readonly string[] {
  const owned = ownedBy(state, rules, country).map((p) => p.key)
  const own = new Set(owned)
  const capital = state.countries[country]?.capital ?? null
  const neighbors = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
  const steps = new Map<string, number>()
  if (capital !== null && own.has(capital)) {
    steps.set(capital, 0)
    let ring = [capital]
    for (let d = 1; ring.length > 0; d++) {
      const next: string[] = []
      for (const key of ring) {
        for (const n of neighbors.get(key) ?? []) {
          if (!own.has(n) || steps.has(n)) continue
          steps.set(n, d)
          next.push(n)
        }
      }
      ring = next
    }
  }
  const far = (key: string) => steps.get(key) ?? Infinity
  return owned
    .filter((key) => key !== capital)
    .sort((x, y) => (far(x) === far(y) ? (x < y ? -1 : 1) : far(y) - far(x)))
    .slice(0, Math.floor(owned.length / 3))
}
