import { neighboursOf, profileOf, rivalOf } from './ai-rules'
import { regimentStrength, strengthOf } from './ai-strength'
import { landNeighbours, requiredRatio, sideStrengths, warTarget } from './ai-targets'
import { mayEnter } from './army-paths'
import { hostile } from './battles'
import { coalShort } from './coal'
import { commanderSalary } from './commanders'
import type { Command } from './commands'
import { available, freeIncome, sharesOf } from './ai-savings'
import { outsideEconomy, type CountryState } from './economy-state'
import { equipmentUpkeepOf } from './equipment'
import { mul, mulWide, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { homeOrder, landingOrder } from './ai-landings'
import { cargoNeeded, landingOf } from './landings'
import {
  armySoldiers,
  armyUpkeep,
  inBattle,
  mercenaryFor,
  recruitCost,
  unitUpkeep,
  recruitProblem,
  supplyLimit,
  unitOf,
  type Army,
  type Commander,
} from './military'
import { applyMilitaryCommand, militaryCommandRefusal } from './military-commands'
import type { UnitRules } from './military-rules'
import { cargoOf } from './navy'
import { capitalOf, controllerOf, isCapital, ownedBy, provinceWeight } from './ownership'
import { siegeDays } from './sieges'
import { hasSlaveRegiments } from './legitimacy'
import { lowestMeterValue, meterRegions, meterValue } from './meters'
import { atWar, inAnyWar } from './war'

// The AI's armies: what each country recruits at its think, and the order each army takes when it is due
// (every few days by its number, and when it arrives somewhere or its battle ends).

/** A siege this close to falling holds its army against a stronger enemy. */
const NEARLY_FALLEN_DAYS = 10

/** Whether `army` is due to be reconsidered today. */
export function armyDue(state: GameState, rules: GameRules, army: Army): boolean {
  return (
    (state.day + army.number) % rules.ai.armyEveryDays === 0 || state.military.due.includes(army.id)
  )
}

/** The strength of one army. */
export const armyStrength = (rules: GameRules, army: Army) =>
  army.regiments.reduce((sum, r) => sum + regimentStrength(rules, r), 0)

/**
 * The strength of the armies hostile to `country` (rebels included), not fleeing, by the province they stand
 * in: a province with none is missing.
 */
export function hostileStrengths(
  state: GameState,
  rules: GameRules,
  country: string,
): Map<string, number> {
  const found = new Map<string, number>()
  for (const a of Object.values(state.military.armies)) {
    if (a.retreating || !hostile(state, a.country, country)) continue
    found.set(a.province, (found.get(a.province) ?? 0) + armyStrength(rules, a))
  }
  return found
}

export { neighboursOf } from './ai-rules'

/** Each province's place in the map's list, built once per map. */
const MAP_ORDER = new WeakMap<GameRules['provinces'], Map<string, number>>()
function mapOrderOf(rules: GameRules): Map<string, number> {
  let found = MAP_ORDER.get(rules.provinces)
  if (!found) {
    found = new Map(rules.provinces.map((p, i) => [p.key, i]))
    MAP_ORDER.set(rules.provinces, found)
  }
  return found
}

/**
 * Land steps from `from` (one province, or the nearest of several) to every province reached through `open`
 * provinces (each start at 0), breadth first.
 */
function stepsFrom(
  rules: GameRules,
  from: string | readonly string[],
  open: (province: string) => boolean,
  limit = Infinity,
): Map<string, number> {
  const neighbours = neighboursOf(rules)
  const queue = typeof from === 'string' ? [from] : [...from]
  const steps = new Map(queue.map((p) => [p, 0]))
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!
    const next = steps.get(at)! + 1
    if (next > limit) continue
    for (const n of neighbours.get(at) ?? []) {
      if (steps.has(n) || !open(n)) continue
      steps.set(n, next)
      queue.push(n)
    }
  }
  return steps
}

/**
 * The provinces `army` may march to, each with its land steps away. Whether it may enter a province turns on
 * the province's owner alone, so each owner is asked once.
 */
export function reach(state: GameState, rules: GameRules, army: Army): Map<string, number> {
  const byOwner = new Map<string | null, boolean>()
  return stepsFrom(rules, army.province, (p) => {
    const here = state.provinces[p]
    if (!here) return false
    let open = byOwner.get(here.owner)
    if (open === undefined) {
      open = mayEnter(state, rules, army.country, p)
      byOwner.set(here.owner, open)
    }
    return open
  })
}

/** Land steps from the nearest of `from` over the whole map, kept per map for the last few sets asked. */
const FROM = new WeakMap<GameRules['provinces'], Map<string, Map<string, number>>>()
function stepsFromAll(rules: GameRules, from: readonly string[]): Map<string, number> {
  let kept = FROM.get(rules.provinces)
  if (!kept) {
    kept = new Map()
    FROM.set(rules.provinces, kept)
  }
  const key = from.join(',')
  let found = kept.get(key)
  if (!found) {
    if (kept.size >= 64) kept.clear()
    found = stepsFrom(rules, from, () => true)
    kept.set(key, found)
  }
  return found
}

/** The nearest of `places` in `steps` (ties to map order), or null. */
function nearest(rules: GameRules, steps: Map<string, number>, places: readonly string[]) {
  const order = mapOrderOf(rules)
  let best: string | null = null
  for (const p of places) {
    const d = steps.get(p)
    if (d === undefined) continue
    if (
      best === null ||
      d < steps.get(best)! ||
      (d === steps.get(best)! && order.get(p)! < order.get(best)!)
    ) {
      best = p
    }
  }
  return best
}

/**
 * `army` sent to `to`: stopped when it stands there on its way elsewhere; null when it is there and still, or
 * already on its way.
 */
function goTo(army: Army, to: string | null): Command | null {
  if (to === null) return null
  if (to === army.province) return army.path.length > 0 ? { type: 'stopArmy', army: army.id } : null
  if (army.path.at(-1) === to) return null
  return { type: 'moveArmy', army: army.id, to }
}

/** Whether `army` besieges a province that falls within 10 days. */
function nearlyTaken(state: GameState, rules: GameRules, army: Army): boolean {
  const siege = state.provinces[army.province]?.siege
  if (!siege || army.path.length > 0 || siege.country !== army.country) return false
  const left = siegeDays(state, rules, army.province, army.country) - siege.days
  return left <= NEARLY_FALLEN_DAYS
}

/**
 * The regiments of `army`'s country in armies numbered before it, by the province each stands in or is bound
 * for: the supply those armies have first call on.
 */
function claimedBefore(state: GameState, army: Army): Map<string, number> {
  const claimed = new Map<string, number>()
  for (const a of Object.values(state.military.armies)) {
    if (a.country !== army.country || a.number >= army.number) continue
    const at = a.path.at(-1) ?? a.province
    claimed.set(at, (claimed.get(at) ?? 0) + a.regiments.length)
  }
  return claimed
}

/** Whether `army` fits within `province`'s supply beside the armies of its country with first call on it. */
function fitsIn(
  state: GameState,
  rules: GameRules,
  army: Army,
  claimed: Map<string, number>,
  province: string,
): boolean {
  const regiments = army.regiments.length + (claimed.get(province) ?? 0)
  return regiments <= supplyLimit(state, rules, army.country, province)
}

/**
 * Rule 1, retreat: with a stronger hostile army within `retreatWithin` provinces (and no siege about to fall),
 * to the nearest own province without a hostile army; staying put when it stands in one.
 */
function retreat(state: GameState, rules: GameRules, army: Army): Command | null | undefined {
  const ours = armyStrength(rules, army)
  const near = stepsFrom(rules, army.province, () => true, rules.ai.retreatWithin)
  const threatened = Object.values(state.military.armies).some(
    (a) =>
      near.has(a.province) &&
      !a.retreating &&
      hostile(state, a.country, army.country) &&
      armyStrength(rules, a) > ours,
  )
  if (!threatened || nearlyTaken(state, rules, army)) return undefined
  const enemies = hostileStrengths(state, rules, army.country)
  const safe = ownedBy(state, rules, army.country)
    .map((p) => p.key)
    .filter((p) => controllerOf(state, p) === army.country && !enemies.has(p))
  // The nearest safe province whose supply holds it beside its country's armies numbered before it, else the
  // nearest.
  const steps = reach(state, rules, army)
  const claimed = claimedBefore(state, army)
  const fed = safe.filter((p) => fitsIn(state, rules, army, claimed, p))
  const to = nearest(rules, steps, fed) ?? nearest(rules, steps, safe)
  if (to === null) return undefined
  if (to === army.province) {
    return army.path.length > 0 ? { type: 'stopArmy', army: army.id } : null
  }
  return goTo(army, to)
}

/**
 * The order `army` takes now, by the first rule that applies: merge with idle armies of its country where it
 * stands while the merged army fits the supply there, or, for a small army, past it (even with an enemy near); retreat from a stronger enemy
 * nearby (to a safe province with supply to spare, if any); fight rebels or an enemy in its own land it is at least
 * `attackRatio` times as strong as; retake its own occupied land, nearest first; besiege the most valuable
 * enemy province it can reach (capital first, then weight, then the nearest) not held by a stronger army; at
 * war with nothing to besiege by land, sail for an enemy shore (`landingOrder`); abroad with no land path home,
 * sail home (`homeOrder`); in peace, or at war with
 * neither, stand at its own province nearest its strongest rival, or at its
 * capital. Besieging and standing, it takes the best place whose supply feeds it beside the armies of its
 * country numbered before it; when none does and it doesn't fit where it stands idle, it splits if a place it
 * can reach feeds the half that leaves, else it takes the best place. Null: as it is.
 */
export function armyOrder(state: GameState, rules: GameRules, army: Army): Command | null {
  if (army.retreating || inBattle(state, army.id) || landingOf(state, army.id)) return null
  const country = army.country
  const idle = army.path.length === 0
  const limit = supplyLimit(state, rules, country, army.province)
  const companions = Object.values(state.military.armies).filter(
    (a) =>
      a.id !== army.id &&
      a.country === country &&
      a.province === army.province &&
      a.path.length === 0 &&
      !a.retreating &&
      !inBattle(state, a.id),
  )
  const merged = companions.reduce((sum, a) => sum + a.regiments.length, army.regiments.length)
  const ours = armyStrength(rules, army)
  const own = ownedBy(state, rules, country).map((p) => p.key)
  // Where it may march, worked out once when first needed.
  let steps: Map<string, number> | null = null
  const reached = () => (steps ??= reach(state, rules, army))
  const claimed = claimedBefore(state, army)
  const threat = hostileStrengths(state, rules, country)
  const atWarNow = inAnyWar(state, country)
  // At war with nothing to besiege by land, worked out once when first needed.
  let besiege: Place | null | undefined
  const target = () =>
    besiege !== undefined
      ? besiege
      : (besiege = atWarNow ? siegeTarget(state, rules, army, reached(), claimed, threat) : null)

  // Abroad with nothing to besiege and no land path home, it sails home; on an enemy's land it holds what it took.
  const homebound = () => {
    const owner = state.provinces[army.province]?.owner ?? null
    if (owner === country || (owner !== null && atWar(state, country, owner))) return undefined
    return target() === null ? homeOrder(state, rules, army, reached()) : undefined
  }

  // Merging comes first: a small army beside its own under a stronger enemy's threat would otherwise hold
  // where it stands (the retreat rule) and never merge. A small army merges even past the supply limit: it adds
  // no regiment to the province.
  const small = army.regiments.length * 100 <= rules.ai.gather.percent * limit
  if (idle && companions.length > 0 && (merged <= limit || small)) {
    // It doesn't merge back into an army too big for the transports when it is bound for a landing.
    const all = [army, ...companions].flatMap((a) => a.regiments)
    const tooBig = cargoNeeded(rules, { ...army, regiments: all }) > cargoOf(state, rules, country)
    const sails =
      tooBig &&
      ((atWarNow &&
        target() === null &&
        landingOrder(state, rules, army, reached()) !== undefined) ||
        homebound() !== undefined)
    // They merge into the army with a commander, else the largest, else the lowest number: the main army keeps
    // its commander, its number and its first call on supply.
    const led = (a: Army) => (a.commander === null ? 0 : 1)
    const keeper = [army, ...companions].reduce((best, a) => {
      if (led(a) !== led(best)) return led(a) > led(best) ? a : best
      if (a.regiments.length !== best.regiments.length)
        return a.regiments.length > best.regiments.length ? a : best
      return a.number < best.number ? a : best
    })
    if (!sails) return { type: 'mergeArmies', army: keeper.id }
  }
  const fled = retreat(state, rules, army)
  if (fled !== undefined) return fled
  const beatable = own.filter((p) => {
    const theirs = threat.get(p) ?? 0
    return theirs > 0 && ours >= mulWide(rules.ai.attackRatio, theirs)
  })
  const fight = beatable.length > 0 ? nearest(rules, reached(), beatable) : null
  if (fight !== null) return goTo(army, fight)

  const occupied = own.filter((p) => {
    const holder = controllerOf(state, p)
    return holder !== null && holder !== country
  })
  const retake = occupied.length > 0 ? nearest(rules, reached(), occupied) : null
  if (retake !== null) return goTo(army, retake)

  const sailsHome = homebound()
  if (sailsHome !== undefined) return sailsHome

  // A small army that runs no siege where it stands and holds no region down joins a bigger army of its own
  // nearby.
  const sieging = state.provinces[army.province]?.siege?.country === country
  if (!sieging && small && suppressionPlace(state, rules, army, reached, claimed) === null) {
    const to = gatherTarget(state, rules, army, reached())
    if (to !== null) return goTo(army, to)
  }

  // At war with nothing to besiege by land, it sails for an enemy shore, else stands as in peace.
  const siege = target()
  if (atWarNow && siege === null) {
    const sail = landingOrder(state, rules, army, reached())
    if (sail !== undefined) return sail
  }
  // With nothing to besiege, at peace or at war, it may hold a restless region down.
  const held = siege === null ? suppressionPlace(state, rules, army, reached, claimed) : null
  const place = siege ?? held ?? station(state, rules, army, reached(), claimed)
  // Where no place it can reach feeds it and it doesn't fit where it stands, it splits, so long as its own land it
  // can reach (where the half would stand) feeds the half that leaves: else both halves would starve where it
  // stands. A small army doesn't split into smaller ones, which would merge straight back.
  const starving =
    idle &&
    !small &&
    army.regiments.length > 1 &&
    !fitsIn(state, rules, army, claimed, army.province)
  if ((place === null || !place.fed) && starving) {
    const half = {
      ...army,
      regiments: army.regiments.slice(0, Math.floor(army.regiments.length / 2)),
    }
    const room = own.some(
      (p) =>
        p !== army.province &&
        controllerOf(state, p) === country &&
        reached().has(p) &&
        fitsIn(state, rules, half, claimed, p),
    )
    if (room) return { type: 'splitArmy', army: army.id }
    // With only a station that feeds it no better, it stays: marching there would starve it all the same.
    if (siege === null && held === null) return null
  }
  return goTo(army, place?.key ?? null)
}

/**
 * Where small `army` gathers: the nearest province (by `steps`, ties to map order) within `gather.within` steps
 * holding an idle army of its country (not retreating, fighting or bound for a landing) with more regiments
 * (on a tie, a lower number), whose supply feeds this army beside the country's regiments bound there (or standing
 * there with nowhere to go); null for none.
 */
function gatherTarget(
  state: GameState,
  rules: GameRules,
  army: Army,
  steps: Map<string, number>,
): string | null {
  const ours = Object.values(state.military.armies).filter((a) => a.country === army.country)
  const bigger = (a: Army) =>
    a.regiments.length > army.regiments.length ||
    (a.regiments.length === army.regiments.length && a.number < army.number)
  const places = ours
    .filter(
      (a) =>
        a.id !== army.id &&
        a.path.length === 0 &&
        !a.retreating &&
        !inBattle(state, a.id) &&
        landingOf(state, a.id) === null &&
        bigger(a) &&
        (steps.get(a.province) ?? Infinity) <= rules.ai.gather.within,
    )
    .map((a) => a.province)
    .filter((p) => {
      // Its armies bound there (or standing there idle) have first call on the room; those leaving don't.
      const there = ours
        .filter((a) => (a.path.at(-1) ?? a.province) === p && a.id !== army.id)
        .reduce((n, a) => n + a.regiments.length, 0)
      return there + army.regiments.length <= supplyLimit(state, rules, army.country, p)
    })
  return places.length === 0 ? null : nearest(rules, steps, [...new Set(places)])
}

/**
 * Where `army` stands to hold a region down, for a profile with the `suppression` habit, or null: its country's
 * regions whose meter is below `below`, lowest first (ties to map order), one army each among its armies
 * without slave regiments in number order; each takes the lowest left that it can reach, and stands in its own
 * province there with the fewest steps.
 */
function suppressionPlace(
  state: GameState,
  rules: GameRules,
  army: Army,
  reached: () => Map<string, number>,
  claimed: Map<string, number>,
): Place | null {
  const country = army.country
  const profile = profileOf(state, rules, country)
  const below = profile.habits.suppression?.below
  const meter = profile.meter?.id
  if (below === undefined || meter === undefined || hasSlaveRegiments(rules, army)) return null
  const regionOrder = new Map<string, number>()
  for (const p of rules.provinces) {
    if (p.region !== undefined && !regionOrder.has(p.region))
      regionOrder.set(p.region, regionOrder.size)
  }
  const restless = meterRegions(state, rules, country, meter)
    .map((region) => ({ region, value: meterValue(state, rules, country, meter, region)! }))
    .filter((r) => r.value < below)
    .sort((x, y) => x.value - y.value || regionOrder.get(x.region)! - regionOrder.get(y.region)!)
    .map((r) => r.region)
  if (restless.length === 0) return null
  // Its own provinces of `region` it holds that `steps` reach.
  const heldIn = (region: string, steps: Map<string, number>) =>
    ownedBy(state, rules, country)
      .filter(
        (p) => p.region === region && controllerOf(state, p.key) === country && steps.has(p.key),
      )
      .map((p) => p.key)
  const taken = new Set<string>()
  const armies = Object.values(state.military.armies)
    .filter((a) => a.country === country && a.number <= army.number && !hasSlaveRegiments(rules, a))
    .sort((x, y) => x.number - y.number)
  for (const a of armies) {
    const steps = a.id === army.id ? reached() : reach(state, rules, a)
    const region = restless.find((r) => !taken.has(r) && heldIn(r, steps).length > 0)
    if (region === undefined) continue
    if (a.id !== army.id) {
      taken.add(region)
      continue
    }
    const key = nearest(rules, steps, heldIn(region, steps))!
    return { key, fed: fitsIn(state, rules, army, claimed, key) }
  }
  return null
}

/** A place for an army, and whether its supply feeds it beside its country's armies with first call on it. */
interface Place {
  key: string
  fed: boolean
}

/**
 * The enemy province `army` would besiege: capital first, then weight per step, then the nearest, among those no
 * hostile army stronger than it holds (`threat`) whose supply feeds it beside `claimed` (the best of all when none does); null for none.
 */
function siegeTarget(
  state: GameState,
  rules: GameRules,
  army: Army,
  steps: Map<string, number>,
  claimed: Map<string, number>,
  threat: Map<string, number>,
): Place | null {
  const ours = armyStrength(rules, army)
  type Siege = { key: string; capital: boolean; weight: number; steps: number }
  // Weight per step (weight ÷ (steps + 1), compared crosswise), so a near province beats a slightly heavier
  // far one: with weights that follow people, ties are rare and distance would otherwise never count.
  const worth = (a: Siege, b: Siege) => a.weight * (b.steps + 1) - b.weight * (a.steps + 1)
  const beats = (here: Siege, best: Siege | null) =>
    best === null ||
    (here.capital && !best.capital) ||
    (here.capital === best.capital &&
      (worth(here, best) > 0 || (worth(here, best) === 0 && here.steps < best.steps)))
  let best: Siege | null = null
  let fed: Siege | null = null
  for (const p of rules.provinces) {
    const holder = controllerOf(state, p.key)
    const d = steps.get(p.key)
    if (holder === null || d === undefined || !atWar(state, army.country, holder)) continue
    if ((threat.get(p.key) ?? 0) > ours) continue
    const here = {
      key: p.key,
      capital: isCapital(state, p.key),
      weight: provinceWeight(state, rules, p.key),
      steps: d,
    }
    if (beats(here, best)) best = here
    if (beats(here, fed) && fitsIn(state, rules, army, claimed, p.key)) fed = here
  }
  if (fed !== null) return { key: fed.key, fed: true }
  return best === null ? null : { key: best.key, fed: false }
}

/**
 * Where `army` stands in peace: among its country's own provinces it can march to (`reach`), the one nearest
 * (by land steps) to its strongest rival's land, ties to map order, or with no rival holding land (or none
 * reachable) the one nearest its capital; the first of those whose supply feeds it beside `claimed`, else the
 * first.
 */
function station(
  state: GameState,
  rules: GameRules,
  army: Army,
  reach: Map<string, number>,
  claimed: Map<string, number>,
): Place | null {
  const country = army.country
  let rival: { c: string; strength: Fixed } | null = null
  for (const c of rules.countries) {
    if (!rivalOf(state, rules, country, c) || ownedBy(state, rules, c).length === 0) continue
    const strength = strengthOf(state, rules, [c])
    if (rival === null || strength > rival.strength) rival = { c, strength }
  }
  const capital = capitalOf(state, country)
  // Its own provinces the army can march to.
  const held = ownedBy(state, rules, country)
    .map((p) => p.key)
    .filter((p) => controllerOf(state, p) === country && reach.has(p))
  // Its provinces nearest `from` first, ties to map order (a stable sort of the map-ordered list).
  const ranked = (from: readonly string[]) => {
    const steps = stepsFromAll(rules, from)
    return held.filter((p) => steps.has(p)).sort((x, y) => steps.get(x)! - steps.get(y)!)
  }
  let places = rival === null ? [] : ranked(ownedBy(state, rules, rival.c).map((p) => p.key))
  if (places.length === 0 && capital !== null) places = ranked([capital])
  if (places.length === 0 && capital !== null && reach.has(capital)) places = [capital]
  const fed = places.find((p) => fitsIn(state, rules, army, claimed, p))
  if (fed !== undefined) return { key: fed, fed: true }
  return places.length === 0 ? null : { key: places[0]!, fed: false }
}

/** `country`'s regiments' upkeep a month, those in training included, and its commanders' salaries. */
export function upkeepOf(state: GameState, rules: GameRules, country: string): Fixed {
  let total = 0
  for (const c of state.military.commanders[country] ?? []) total += commanderSalary(rules, c)
  for (const a of Object.values(state.military.armies)) {
    if (a.country === country) total += armyUpkeep(rules, a)
  }
  for (const t of state.military.training) {
    if (t.country === country) total += unitUpkeep(rules, country, t.unit)
  }
  return total
}

/**
 * What `country` may spend a month on its armies and commanders: the army's share of its free income
 * (`ai-savings.ts`), but no more than its income leaves after last month's other running bills (buildings, advisors,
 * warships, admirals, cargo ships, reparations paid) and, in debt, a `reserveMonths`th of the debt to pay back; never
 * below 0. Nothing when none of its provinces earns: last month's income is gone.
 */
export function armyBudget(state: GameState, rules: GameRules, country: string): Fixed {
  const earning = ownedBy(state, rules, country).some(
    (p) => !outsideEconomy(state.provinces[p.key]!),
  )
  if (!earning) return 0
  const share = mul(sharesOf(state, rules, country).army, freeIncome(state, country))
  const income = Math.max(0, incomeOf(state, country))
  const debt = Math.min(0, state.countries[country]?.stock.gold ?? 0)
  const left = income + otherBills(state, country) + Math.trunc(debt / rules.ai.reserveMonths)
  return Math.max(0, Math.min(share, left)) + idleDrawdown(state, rules, country)
}

/**
 * Last month's running costs of `country` other than its army (buildings, advisors, warships, admirals, cargo
 * ships, reparations paid), ≤ 0; 0 before the first month ends.
 */
export function otherBills(state: GameState, country: string): Fixed {
  const gold = state.countries[country]?.lastMonth?.gold
  if (!gold) return 0
  return (
    gold.upkeep +
    gold.advisors +
    gold.navy +
    gold.admirals +
    gold.merchantFleet +
    Math.min(0, gold.reparations)
  )
}

/**
 * What `country`'s gold holds above `idleGold.months` of its monthly bills (its army's upkeep and
 * `otherBills`); 0 or less when it holds no more, and 0 when the rules draw nothing down.
 */
function idleExcess(state: GameState, rules: GameRules, country: string): Fixed {
  const idle = rules.ai.idleGold
  if (idle === null) return 0
  const gold = state.countries[country]?.stock.gold ?? 0
  return gold - idle.months * (upkeepOf(state, rules, country) - otherBills(state, country))
}

/**
 * Whether `country` is rich: its army's savings are full, or its gold is above `idleGold.months` of its monthly
 * bills, its army counted at no less than its profile's peacetime share of its free income, so a country isn't rich
 * for having lost its army. Never before its first month ends, when its bills aren't known yet.
 */
export function isRich(state: GameState, rules: GameRules, country: string): boolean {
  const here = state.countries[country]
  if (!here?.lastMonth || rules.ai.idleGold === null) return false
  if (here.savings && here.savings.saved.army >= rules.ai.savings.limits.army) return true
  const usual = mul(profileOf(state, rules, country).priorities.army, freeIncome(state, country))
  const missing = Math.max(0, usual - upkeepOf(state, rules, country))
  return idleExcess(state, rules, country) > rules.ai.idleGold.months * missing
}

/**
 * The monthly upkeep `country` may pay from gold that has piled up: a `drawdownMonths`th of `idleExcess`; 0
 * when it has none.
 */
function idleDrawdown(state: GameState, rules: GameRules, country: string): Fixed {
  const excess = idleExcess(state, rules, country)
  return excess > 0 ? Math.trunc(excess / rules.ai.idleGold!.drawdownMonths) : 0
}

/** `country`'s income last month: taxes, tariffs and trade, less corruption; 0 before the first month ends. */
export function incomeOf(state: GameState, country: string): Fixed {
  const gold = state.countries[country]?.lastMonth?.gold
  return gold ? gold.tax + gold.tariffs + gold.trade + gold.corruption : 0
}

/**
 * The province `country` recruits `unit` in: of its own provinces that accept it and whose supply feeds its
 * regiments standing and training there and the recruit, the one nearest its largest army (most regiments, ties
 * to the lower number), so recruits join that army instead of standing apart; with no army, the one nearest its
 * capital (the capital first), as when no own land joins its largest army by land (at sea, or ashore overseas). Null
 * when none does: it raises no regiment its land can't feed.
 */
function recruitProvince(state: GameState, rules: GameRules, country: string, unit: string) {
  const largest = Object.values(state.military.armies)
    .filter((a) => a.country === country)
    .reduce<Army | null>(
      (best, a) =>
        best === null ||
        a.regiments.length > best.regiments.length ||
        (a.regiments.length === best.regiments.length && a.number < best.number)
          ? a
          : best,
      null,
    )
  const capital = capitalOf(state, country)
  if (largest === null && capital === null) return null
  // Its regiments standing or training in each province: a recruit is raised only where supply feeds it too.
  const standing = new Map<string, number>()
  const add = (p: string, n: number) => standing.set(p, (standing.get(p) ?? 0) + n)
  for (const a of Object.values(state.military.armies))
    if (a.country === country) add(a.province, a.regiments.length)
  for (const t of state.military.training) if (t.country === country) add(t.province, 1)
  const fits = ownedBy(state, rules, country)
    .map((p) => p.key)
    .filter((p) => recruitProblem(state, rules, country, p, unit) === null)
    .filter((p) => (standing.get(p) ?? 0) + 1 <= supplyLimit(state, rules, country, p))
  // From an army at sea or on land cut off from home by land, by its capital.
  const beside =
    largest === null
      ? null
      : nearest(
          rules,
          stepsFrom(rules, largest.province, () => true),
          fits,
        )
  if (beside !== null || capital === null) return beside
  return nearest(
    rules,
    stepsFrom(rules, capital, () => true),
    fits,
  )
}

/**
 * The strength of `country`'s strongest rival holding land it can reach by land (through anyone's land); 0
 * when it has none.
 */
export function rivalThreat(state: GameState, rules: GameRules, country: string): Fixed {
  return strongest(state, rules, rivalsByLand(state, rules, country))
}

/**
 * The strength `country` arms against in peace: its strongest rival holding land it can reach by land, or, when
 * it reaches none (an island), its strongest rival anywhere, which would come by sea.
 */
export function peaceThreat(state: GameState, rules: GameRules, country: string): Fixed {
  const near = rivalsByLand(state, rules, country)
  if (near.length > 0) return strongest(state, rules, near)
  return strongest(
    state,
    rules,
    rules.countries.filter((c) => rivalOf(state, rules, country, c)),
  )
}

/**
 * The strength `country` recruits up to in peace: with a target (`warTarget`), enough for its side to hold the
 * lead declaring needs, allies counted as `readyForWar` counts them, and never less than `peaceThreat`; without
 * one, `peaceThreat`.
 */
export function peaceGoal(state: GameState, rules: GameRules, country: string): Fixed {
  const threat = peaceThreat(state, rules, country)
  const target = warTarget(state, rules, country)
  if (target === null) return threat
  const { ours, theirs } = sideStrengths(state, rules, country, target)
  const own = strengthOf(state, rules, [country])
  const lead = mulWide(requiredRatio(state, rules, country, target), theirs) - (ours - own)
  return Math.max(threat, lead)
}

/** `country`'s rivals holding land it can reach by land (through anyone's land). */
function rivalsByLand(state: GameState, rules: GameRules, country: string): string[] {
  const own = ownedBy(state, rules, country).map((p) => p.key)
  if (own.length === 0) return []
  const reached = stepsFrom(rules, own, () => true)
  return rules.countries.filter(
    (c) =>
      rivalOf(state, rules, country, c) && ownedBy(state, rules, c).some((p) => reached.has(p.key)),
  )
}

/** The strength of the strongest of `countries`; 0 for none. */
function strongest(state: GameState, rules: GameRules, countries: readonly string[]): Fixed {
  return countries.reduce((most, c) => Math.max(most, strengthOf(state, rules, [c])), 0)
}

/** Sorts units the best first: the most attack and defense, then the dearer. */
const byBest = (a: UnitRules, b: UnitRules) =>
  b.attack + b.defense - (a.attack + a.defense) || b.gold - a.gold

/** Sorts units the best value first: the most attack and defense for their gold. */
const byValue = (a: UnitRules, b: UnitRules) =>
  (b.attack + b.defense) / b.gold - (a.attack + a.defense) / a.gold

/**
 * What `country` recruits at its think: while a unit's upkeep keeps its upkeep within its army budget, the gold its
 * army may spend (`available`) covers the cost and a month of upkeep, and its equipment upkeep stays within its supply
 * (`equipmentSupply`), the unit giving the most attack and defense for its gold that it may recruit, or while
 * it is rich (`isRich`) the best one, and with none to recruit in peace a swap (`swapFor`); then the best
 * candidate commander, by offense and defense, hired for its
 * largest army without one (`commanderMoves`). Upkeep here counts commanders' salaries.
 */
export function recruitMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const here = state.countries[country]
  if (!here) return []
  const profile = profileOf(state, rules, country)
  const cap = armyBudget(state, rules, country)
  const moves: Command[] = []
  let upkeep = upkeepOf(state, rules, country)
  let gold = available(state, country, 'army')
  // Equipment upkeep counts regiments in training, as gold upkeep does.
  let equipment = equipmentUpkeepOf(state, rules, country)
  for (const t of state.military.training)
    if (t.country === country) equipment += unitEquipmentUpkeep(rules, country, t.unit)
  const supply = equipmentSupply(here, rules, equipment)
  const roster = rules.military.rosters[rules.military.countryRoster[country] ?? ''] ?? []
  // Below its meter's band it raises nothing that lowers the meter (Aidmir's Slave Infantry).
  const meter = profile.meter
  const lowest = meter === null ? null : lowestMeterValue(state, rules, country, meter.id)
  const low = meter !== null && lowest !== null && lowest < meter.min
  const rich = isRich(state, rules, country)
  // While rich it raises nothing its coal shortage would weaken (Seirone's Battle Engines).
  const weak = rich && coalShort(state, rules, country) ? rules.factions.coal.weakUnits : []
  const choices = roster
    .map((id) => unitOf(rules, id))
    .filter((u) => u.gold > 0)
    .filter((u) => !(low && u.onRecruit?.meter === meter.id && u.onRecruit.amount < 0))
    .filter((u) => !weak.includes(u.id))
    .sort(rich ? byBest : byValue)
  // Each recruit is planned against the state with the ones before it applied, so the gold, equipment,
  // manpower and slaves they used up are gone; where each unit would be raised is kept until the next.
  let planned = state
  const places = new Map<string, string | null>()
  const placeOf = (unit: string) => {
    if (!places.has(unit)) places.set(unit, recruitProvince(planned, rules, country, unit))
    return places.get(unit)!
  }
  // In peace it recruits toward the lead its target needs, or to match its strongest rival within reach by land
  // (by sea for an island); at war, up to its budget.
  const threat = inAnyWar(state, country) ? Infinity : peaceGoal(state, rules, country)
  // While rich it also arms up to its strongest land neighbour, rival or not, but never past it: two rich
  // neighbours that each went a regiment past the other would arm without end.
  const neighbour =
    rich && threat !== Infinity
      ? strongest(state, rules, [...landNeighbours(state, rules, country)])
      : 0
  const full = (unit: string) =>
    regimentStrength(rules, { unit, soldiers: rules.military.regimentSize })
  let mine = strengthOf(state, rules, [country])
  for (const t of state.military.training) if (t.country === country) mine += full(t.unit)
  // Whether it can keep a regiment of `u`, once the one it replaces (null for none) is gone.
  const keeps = (u: UnitRules, old: UnitRules | null) => {
    const pay =
      upkeep + unitUpkeep(rules, country, u.id) - (old ? unitUpkeep(rules, country, old.id) : 0)
    const gear = unitEquipmentUpkeep(rules, country, u.id)
    const freed = old ? unitEquipmentUpkeep(rules, country, old.id) : 0
    return (
      pay <= cap &&
      gold - recruitCost(rules, country, u.id).gold >= pay &&
      (gear === 0 || equipment + gear - freed <= supply)
    )
  }
  while (moves.length < profile.actionsPerMonth && (mine < threat || mine < neighbour)) {
    const pick = choices
      .filter((u) => keeps(u, null))
      .map((u) => ({ u, province: placeOf(u.id) }))
      .find(({ province }) => province !== null)
    if (!pick || (mine >= threat && mine + full(pick.u.id) > neighbour)) break
    const move = { type: 'recruit', province: pick.province!, unit: pick.u.id } as const
    moves.push(move)
    planned = applyMilitaryCommand(planned, rules, country, move)
    places.clear()
    upkeep += unitUpkeep(rules, country, pick.u.id)
    equipment += unitEquipmentUpkeep(rules, country, pick.u.id)
    gold -= recruitCost(rules, country, pick.u.id).gold
    mine += full(pick.u.id)
  }
  if (rich && moves.length === 0 && !inAnyWar(state, country)) {
    const swap = swapFor(state, rules, country, choices, keeps)
    if (swap) {
      moves.push(swap.disband, swap.recruit)
      upkeep += unitUpkeep(rules, country, swap.recruit.unit) - unitUpkeep(rules, country, swap.old)
      gold -= recruitCost(rules, country, swap.recruit.unit).gold
      planned = applyMilitaryCommand(planned, rules, country, swap.disband)
    }
  }
  // An army whose last regiment a swap sends home is gone when the commanders are given out.
  return [...moves, ...commanderMoves(planned, rules, country, gold, upkeep, cap)]
}

/**
 * The swap `country` makes in peace while rich: its weakest regiment sent home and a better unit recruited, the
 * first of `choices` (the best first) that it `keeps` and that a province of its own takes once the old
 * regiment's men are back. Null while `swapShare` of its regiments (at least one) are in training, and when no
 * better unit can take the place of its weakest. Mercenaries, and regiments abroad or that can't be disbanded
 * now (in a battle, retreating, at sea), are passed over.
 */
function swapFor(
  state: GameState,
  rules: GameRules,
  country: string,
  choices: readonly UnitRules[],
  keeps: (unit: UnitRules, old: UnitRules) => boolean,
) {
  const armies = Object.values(state.military.armies).filter((a) => a.country === country)
  const standing = armies.reduce((n, a) => n + a.regiments.length, 0)
  const inTraining = state.military.training.filter((t) => t.country === country).length
  if (inTraining >= Math.max(1, Math.floor((standing * rules.ai.swapShare) / ONE))) return null
  const weakest = armies
    .filter(
      (a) =>
        state.provinces[a.province]?.owner === country &&
        militaryCommandRefusal(state, rules, country, { type: 'disbandArmy', army: a.id }) === null,
    )
    .flatMap((a) => a.regiments.filter((r) => r.mercenary === null))
    .map((r) => ({ id: r.id, unit: unitOf(rules, r.unit) }))
    .sort((a, b) => byBest(b.unit, a.unit))[0]
  if (!weakest) return null
  const better = choices.filter((u) => byBest(u, weakest.unit) < 0 && keeps(u, weakest.unit))
  if (better.length === 0) return null
  const disband = { type: 'disbandRegiment', regiment: weakest.id } as const
  const after = applyMilitaryCommand(state, rules, country, disband)
  for (const u of better) {
    const province = recruitProvince(after, rules, country, u.id)
    if (province === null) continue
    const recruit = { type: 'recruit', province, unit: u.id } as const
    return { old: weakest.unit.id, disband, recruit }
  }
  return null
}

/** The equipment `country`'s regiment of `unit` uses a month: none for a mercenary, who brings its own gear. */
function unitEquipmentUpkeep(rules: GameRules, country: string, unit: string): Fixed {
  const u = unitOf(rules, unit)
  return mercenaryFor(country, u) ? 0 : u.equipmentUpkeepPerMonth
}

/**
 * The equipment upkeep a month `here` can keep up: what its workshops made last month, plus its stock above
 * the trade rules' `wantMonths` of `upkeep` (its current equipment upkeep) drawn down over `equipmentDrawdownMonths`.
 */
function equipmentSupply(here: CountryState, rules: GameRules, upkeep: Fixed): Fixed {
  const { equipmentDrawdownMonths } = rules.ai.economy
  const { wantMonths } = rules.trade.stocks.equipment
  const made = Math.max(0, here.lastMonth?.equipment.workshops ?? 0)
  const above = here.stock.equipment - wantMonths * upkeep
  return made + Math.max(0, Math.trunc(above / equipmentDrawdownMonths))
}

/**
 * The best candidate hired for the largest army without a commander, among those whose salary keeps `upkeep`
 * (salaries included) within `cap` with the army's `gold` covering a month of it, as a recruit's must, and who
 * make that army at least as much stronger as their pay would in regiments.
 */
function commanderMoves(
  state: GameState,
  rules: GameRules,
  country: string,
  gold: Fixed,
  upkeep: Fixed,
  cap: Fixed,
): Command[] {
  const led = new Set(Object.values(state.military.armies).map((a) => a.commander))
  const army = Object.values(state.military.armies)
    .filter((a) => a.country === country && a.commander === null)
    .sort((a, b) => armySoldiers(b) - armySoldiers(a) || a.number - b.number)[0]
  if (!army) return []
  const idle = (state.military.commanders[country] ?? []).find((c) => !led.has(c.id))
  if (idle) return [{ type: 'assignCommander', commander: idle.id, army: army.id }]
  // A point adds its bonus to attack or to defense, so half of it to the army's strength, which its upkeep stands for.
  const perPoint = mul(armyUpkeep(rules, army), rules.military.battle.commanderPerPoint)
  const worthwhile = (c: Commander) => {
    const salary = commanderSalary(rules, c)
    const after = upkeep + salary
    return (c.offense + c.defense) * perPoint >= 2 * salary && after <= cap && gold >= after
  }
  const best = (state.military.candidates[country] ?? [])
    .filter(worthwhile)
    .sort((a, b) => b.offense + b.defense - (a.offense + a.defense))[0]
  if (!best) return []
  return [
    { type: 'hireCommander', candidate: best.id },
    { type: 'assignCommander', commander: best.id, army: army.id },
  ]
}
