import { armyStrength, hostileStrengths } from './ai-armies'
import { mayEnter } from './army-paths'
import type { Command } from './commands'
import type { GameRules, GameState } from './game'
import { cargoNeeded, isFriendlyShore, landingOf, landingPath, landingProblem } from './landings'
import { inBattle, type Army } from './military'
import { cargoOf } from './navy'
import { controllerOf, isCapital, ownedBy, provinceWeight } from './ownership'
import { navalHostile } from './pirates'
import { atWar } from './war'

// AI armies across the sea: at war with nothing to besiege by land, an army sails for the enemy shore it would
// most like to besiege.

/** The provinces that touch a sea zone, built once per map. */
const SHORES = new WeakMap<GameRules['seas'], Set<string>>()
function shoresOf(rules: GameRules): Set<string> {
  let found = SHORES.get(rules.seas)
  if (!found) {
    found = new Set(rules.seas.flatMap((z) => z.touches))
    SHORES.set(rules.seas, found)
  }
  return found
}

/** Whether a fleet hostile to `country` stands at sea in one of `zones`. */
function hostileIn(state: GameState, country: string, zones: readonly string[]): boolean {
  const on = new Set(zones)
  return Object.values(state.navy.fleets).some(
    (f) => !f.docked && on.has(f.place) && navalHostile(state, country, f.country),
  )
}

/** The cargo the largest one of `army`'s regiments needs: what the smallest army split from it needs. */
const oneRegimentCargo = (rules: GameRules, army: Army) =>
  Math.max(...army.regiments.map((r) => cargoNeeded(rules, { ...army, regiments: [r] })))

/**
 * Where `army` sails at war with nothing to besiege by land. The target is the enemy shore province it would
 * most like to besiege (capital first, then weight per zone of voyage, then the shortest voyage, then map
 * order) that it may enter and no stronger hostile army holds, reached from the nearest of its country's own
 * shore provinces it can march to (`steps`) by a voyage no hostile fleet stands in. An army too big for the merchant fleet splits
 * (unless not one regiment would fit); one away from the voyage's start marches there; one on it lands.
 * Undefined: no landing (it stands). Null: on its way to the voyage's start.
 */
export function landingOrder(
  state: GameState,
  rules: GameRules,
  army: Army,
  steps: Map<string, number>,
): Command | null | undefined {
  if (army.retreating || inBattle(state, army.id) || landingOf(state, army.id)) return undefined
  const country = army.country
  const shores = shoresOf(rules)
  // Its own shore provinces it can march to, nearest first (ties to map order: a stable sort).
  const starts = ownedBy(state, rules, country)
    .map((p) => p.key)
    .filter((p) => shores.has(p) && controllerOf(state, p) === country && steps.has(p))
    .sort((x, y) => steps.get(x)! - steps.get(y)!)
  if (starts.length === 0) return undefined

  const ours = armyStrength(rules, army)
  const threat = hostileStrengths(state, rules, country)
  type Target = { key: string; capital: boolean; weight: number }
  const targets: Target[] = []
  for (const p of rules.provinces) {
    if (!shores.has(p.key)) continue
    const holder = controllerOf(state, p.key)
    if (holder === null || !atWar(state, country, holder)) continue
    if (!mayEnter(state, rules, country, p.key)) continue
    if ((threat.get(p.key) ?? 0) > ours) continue
    targets.push({
      key: p.key,
      capital: isCapital(state, p.key),
      weight: provinceWeight(state, rules, p.key),
    })
  }
  targets.sort((a, b) => Number(b.capital) - Number(a.capital))

  type Landing = { target: Target; from: string; zones: number }
  // Weight per zone of voyage (weight ÷ (zones + 1), compared crosswise), so a near shore beats a slightly
  // heavier far one: with weights that follow people, ties are rare and the voyage would otherwise never count.
  const worth = (a: Landing, b: Landing) =>
    a.target.weight * (b.zones + 1) - b.target.weight * (a.zones + 1)
  let best: Landing | null = null
  for (const target of targets) {
    // A capital first: once one is reachable, no other province can beat it.
    if (best && best.target.capital && !target.capital) break
    for (const from of starts) {
      const path = landingPath(state, rules, country, from, target.key)
      if (path === null || hostileIn(state, country, path)) continue
      const here = { target, from, zones: path.length }
      const better =
        best === null ||
        worth(here, best) > 0 ||
        (worth(here, best) === 0 && here.zones < best.zones)
      if (better) best = here
      break
    }
  }
  if (best === null) return undefined
  return embark(state, rules, army, best.from, best.target.key)
}

/**
 * `army`'s next step toward sailing from `from` to `to`: split when too big for the free cargo ships (undefined
 * when not one regiment would fit), march to `from` (null: on its way), then land.
 */
function embark(
  state: GameState,
  rules: GameRules,
  army: Army,
  from: string,
  to: string,
): Command | null | undefined {
  const country = army.country
  const free = cargoOf(state, rules, country)
  if (cargoNeeded(rules, army) > free) {
    if (army.regiments.length > 1 && oneRegimentCargo(rules, army) <= free) {
      return { type: 'splitArmy', army: army.id }
    }
    return undefined
  }
  if (army.province !== from) {
    if (army.path.at(-1) === from) return null
    return { type: 'moveArmy', army: army.id, to: from }
  }
  if (landingProblem(state, rules, country, army, to) !== null) return undefined
  return { type: 'landArmy', army: army.id, to }
}

/**
 * How `army`, abroad with no land path to its country's land (a peace can leave it in an ally's), sails home:
 * from the nearest friendly shore it can march to (`steps`; ties to map order) with a voyage no hostile fleet
 * stands in, by the shortest to a shore its country holds with no hostile army. Undefined: it can walk
 * home, or has no such voyage today. Null: on its way to the voyage's start.
 */
export function homeOrder(
  state: GameState,
  rules: GameRules,
  army: Army,
  steps: Map<string, number>,
): Command | null | undefined {
  if (army.retreating || inBattle(state, army.id) || landingOf(state, army.id)) return undefined
  const country = army.country
  const own = ownedBy(state, rules, country).map((p) => p.key)
  if (own.some((p) => steps.has(p))) return undefined
  const shores = shoresOf(rules)
  // No hostile army at all, rather than no stronger one: halves too weak to land would merge back and split again.
  const threat = hostileStrengths(state, rules, country)
  const homes = own.filter(
    (p) => shores.has(p) && controllerOf(state, p) === country && !threat.has(p),
  )
  const starts = rules.provinces
    .map((p) => p.key)
    .filter((p) => steps.has(p) && isFriendlyShore(state, rules, country, p))
    .sort((x, y) => steps.get(x)! - steps.get(y)!)
  for (const from of starts) {
    let best: { to: string; zones: number } | null = null
    for (const to of homes) {
      const path = landingPath(state, rules, country, from, to)
      if (path === null || hostileIn(state, country, path)) continue
      if (best === null || path.length < best.zones) best = { to, zones: path.length }
    }
    if (best !== null) return embark(state, rules, army, from, best.to)
  }
  return undefined
}
