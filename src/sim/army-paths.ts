import { hostile } from './battles'
import { coalMobility } from './coal'
import { hasTreaty, isFederation } from './diplomacy'
import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { foodShort, unitOf, type Army } from './military'
import { capitalOf, controllerOf, ownedBy } from './ownership'
import { heritageBonus } from './heritage-rules'
import { atWar } from './war'

// Where armies may go and how long it takes: each province's days from the army's slowest regiment there,
// and the fastest path by those days.

/** No army moves slower than a tenth of a point of mobility, however bad the ground. */
const SLOWEST: Fixed = ONE / 10

/** Whether `country`'s armies may stand in `province`: its own, an ally's (alliance or Federation), an enemy's at war, or unowned land. */
export function mayEnter(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): boolean {
  const here = state.provinces[province]
  if (!here) return false
  const owner = here.owner
  if (owner === null || owner === country) return true
  return (
    isFederation(state, country, owner) ||
    hasTreaty(state, rules, 'alliance', country, owner) ||
    atWar(state, country, owner)
  )
}

/**
 * Whether `province` is held by `country` or an ally (alliance or Federation): its controller's, so land the
 * enemy occupies is theirs. Not unowned land.
 */
export function isFriendlyLand(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): boolean {
  const holder = controllerOf(state, province)
  if (holder === null) return false
  if (holder === country) return true
  return (
    isFederation(state, country, holder) || hasTreaty(state, rules, 'alliance', country, holder)
  )
}

/** The army's engineers' bonus to its mobility (a ratio), within the cap. */
function engineersBonus(rules: GameRules, army: Army): Fixed {
  let bonus = 0
  for (const r of army.regiments) bonus += unitOf(rules, r.unit).auxiliary.mobility
  return Math.min(bonus, rules.military.auxiliaryCaps.mobility)
}

/** Each province by key, with its place in the map's list, built once per map. */
const INDEX = new WeakMap<
  GameRules['provinces'],
  Map<string, { at: number; province: GameRules['provinces'][number] }>
>()
function indexOf(rules: GameRules) {
  let found = INDEX.get(rules.provinces)
  if (!found) {
    found = new Map(rules.provinces.map((province, at) => [province.key, { at, province }]))
    INDEX.set(rules.provinces, found)
  }
  return found
}

/**
 * The army's mobility entering `province` today (Fixed): its slowest regiment's after the province's
 * terrain and features, × (1 + engineers + 5% per infrastructure level above 1), less 5% for each 10% of
 * last month's food short, × (1 + coal's mobility for a burner), never under a tenth.
 */
export function armyMobility(
  state: GameState,
  rules: GameRules,
  army: Army,
  province: string,
): Fixed {
  const here = indexOf(rules).get(province)?.province
  const places = here ? [here.terrain, ...here.features] : []
  let slowest = Infinity
  for (const r of army.regiments) {
    const unit = unitOf(rules, r.unit)
    let change = 0
    for (const place of places) change += unit.terrain[place]?.mobility ?? 0
    slowest = Math.min(slowest, mul(unit.mobility, ONE + change))
  }
  if (slowest === Infinity) slowest = 0
  const infrastructure = Math.max(0, (state.provinces[province]?.infrastructure ?? 1) - 1)
  const bonus =
    engineersBonus(rules, army) + infrastructure * rules.military.movement.infrastructurePerLevel
  const steps = Math.round(foodShort(state, army.country) / (ONE / 10))
  const shortage = Math.min(ONE, steps * rules.military.shortage.perTenPercent)
  const coal = coalMobility(state, rules, army.country)
  return Math.max(SLOWEST, mul(mul(mul(slowest, ONE + bonus), ONE - shortage), ONE + coal))
}

/**
 * Whole days to enter `province`: ceil(daysBase × terrain cost ÷ mobility), the cost × (1 + the army's
 * heritage's `army.terrainCost`) but never cut below plains'.
 */
export function stepDays(state: GameState, rules: GameRules, army: Army, province: string): number {
  const here = indexOf(rules).get(province)?.province
  const table = rules.military.movement.terrainCost
  const listed = (here && table[here.terrain]) ?? ONE
  const floor = Math.min(listed, table.plains ?? ONE)
  const cut = mul(listed, ONE + heritageBonus(rules, army.country, 'army.terrainCost'))
  const cost = Math.max(floor, cut)
  const work = rules.military.movement.daysBase * cost
  const mobility = armyMobility(state, rules, army, province)
  return Math.floor((work + mobility - 1) / mobility)
}

/** Whole days until a marching army enters the last province of its path (0 when idle). */
export function daysToArrive(state: GameState, rules: GameRules, army: Army): number {
  let days = 0
  army.path.forEach((province, i) => {
    const step = stepDays(state, rules, army, province)
    days += i === 0 ? Math.max(1, step - army.progress) : step
  })
  return days
}

/**
 * The fastest path by days from the army's province to `to`, over land neighbours its country may enter
 * (ties to the province first in map order), or null when there is none. The path leaves out the start.
 */
export function findPath(
  state: GameState,
  rules: GameRules,
  army: Army,
  to: string,
): { path: string[]; days: number } | null {
  if (to === army.province) return { path: [], days: 0 }
  const index = indexOf(rules)
  if (!index.has(to) || !mayEnter(state, rules, army.country, to)) return null
  const best = new Map<string, number>([[army.province, 0]])
  const from = new Map<string, string>()
  const done = new Set<string>()
  for (;;) {
    let current: string | null = null
    for (const [key, days] of best) {
      if (done.has(key)) continue
      if (
        current === null ||
        days < best.get(current)! ||
        (days === best.get(current)! && index.get(key)!.at < index.get(current)!.at)
      ) {
        current = key
      }
    }
    if (current === null) return null
    if (current === to) break
    done.add(current)
    for (const next of index.get(current)?.province.neighbors ?? []) {
      if (done.has(next) || !index.has(next) || !mayEnter(state, rules, army.country, next))
        continue
      const days = best.get(current)! + stepDays(state, rules, army, next)
      if (!best.has(next) || days < best.get(next)!) {
        best.set(next, days)
        from.set(next, current)
      }
    }
  }
  const path: string[] = []
  for (let at = to; at !== army.province; at = from.get(at)!) path.unshift(at)
  return { path, days: best.get(to)! }
}

/**
 * The provinces `country`'s armies can reach from its capital, over land they may enter and by sea between
 * friendly shores (any but an enemy's), whatever its ships.
 */
function linkedToCapital(state: GameState, rules: GameRules, country: string): Set<string> {
  const capital = capitalOf(state, country)
  const index = indexOf(rules)
  const linked = new Set(capital === null ? [] : [capital])
  const waters = new Set<string>()
  const enemy = (key: string) => {
    const owner = state.provinces[key]?.owner ?? null
    return owner !== null && atWar(state, country, owner)
  }
  // The set grows while it is walked: every province reached is looked at once.
  for (const at of linked) {
    for (const next of index.get(at)?.province.neighbors ?? []) {
      if (mayEnter(state, rules, country, next)) linked.add(next)
    }
    if (enemy(at)) continue
    for (const { water, touches } of rules.seas) {
      if (waters.has(water) || !touches.includes(at)) continue
      waters.add(water)
      for (const zone of rules.seas) {
        if (zone.water !== water) continue
        for (const shore of zone.touches) {
          if (mayEnter(state, rules, country, shore) && !enemy(shore)) linked.add(shore)
        }
      }
    }
  }
  return linked
}

/**
 * The province `country`'s army in `start` goes home to: the nearest of its own by land steps (ties to the
 * first in map order) that isn't cut off from its capital, where the army would be stuck, else its capital;
 * null when it has no land at all.
 */
export function nearestOwnProvince(
  state: GameState,
  rules: GameRules,
  country: string,
  start: string,
): string | null {
  const all = ownedBy(state, rules, country)
  if (all.length === 0) return null
  const linked = linkedToCapital(state, rules, country)
  const joined = all.filter((p) => linked.has(p.key))
  const own = joined.length > 0 ? joined : all
  const neighbors = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
  const order = new Map(rules.provinces.map((p, i) => [p.key, i]))
  const seen = new Set([start])
  let ring = [start]
  while (ring.length > 0) {
    const found = ring.filter((k) => own.some((p) => p.key === k))
    if (found.length > 0) return found.sort((a, b) => order.get(a)! - order.get(b)!)[0]!
    const next: string[] = []
    for (const key of ring) {
      for (const n of neighbors.get(key) ?? []) {
        if (!seen.has(n) && order.has(n)) {
          seen.add(n)
          next.push(n)
        }
      }
    }
    ring = next
  }
  const capital = capitalOf(state, country)
  return (own.find((p) => p.key === capital) ?? own[0]!).key
}

/**
 * Where `army`, beaten in `from`, retreats to: the nearest by land steps (ties in map order) of the
 * provinces it may enter that are friendly land, other than `from`, with no army hostile to it; null when
 * there is none.
 */
export function retreatTarget(
  state: GameState,
  rules: GameRules,
  army: Army,
  from: string,
): string | null {
  const neighbors = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
  const order = new Map(rules.provinces.map((p, i) => [p.key, i]))
  const enemies = new Set(
    Object.values(state.military.armies)
      .filter((a) => hostile(state, a.country, army.country))
      .map((a) => a.province),
  )
  const safe = (key: string) =>
    key !== from && isFriendlyLand(state, rules, army.country, key) && !enemies.has(key)
  const seen = new Set([from])
  let ring = [from]
  while (ring.length > 0) {
    const next: string[] = []
    for (const key of ring) {
      for (const n of neighbors.get(key) ?? []) {
        if (seen.has(n) || !order.has(n) || !mayEnter(state, rules, army.country, n)) continue
        seen.add(n)
        next.push(n)
      }
    }
    const found = next.filter(safe).sort((a, b) => order.get(a)! - order.get(b)!)
    if (found.length > 0) return found[0]!
    ring = next
  }
  return null
}
