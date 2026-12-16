import { profileOf, rivalOf } from './ai-rules'
import { regimentStrength, strengthOf } from './ai-strength'
import { mayEnter } from './army-paths'
import { hostile } from './battles'
import { commanderSalary } from './commanders'
import type { Command } from './commands'
import { mul, mulWide, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { landingOf } from './landings'
import {
  armySoldiers,
  armyUpkeep,
  inBattle,
  recruitCost,
  recruitProblem,
  supplyLimit,
  unitOf,
  type Army,
  type Commander,
} from './military'
import { applyMilitaryCommand } from './military-commands'
import { capitalOf, controllerOf, isCapital, ownedBy, provinceWeight } from './ownership'
import { siegeDays } from './sieges'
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
const armyStrength = (rules: GameRules, army: Army) =>
  army.regiments.reduce((sum, r) => sum + regimentStrength(rules, r), 0)

/** The hostile armies (rebels included) standing in `province`, not fleeing. */
function enemiesIn(state: GameState, country: string, province: string): Army[] {
  return Object.values(state.military.armies).filter(
    (a) => a.province === province && !a.retreating && hostile(state, a.country, country),
  )
}

const strengthIn = (state: GameState, rules: GameRules, country: string, province: string) =>
  enemiesIn(state, country, province).reduce((sum, a) => sum + armyStrength(rules, a), 0)

/** Each province's land neighbours, built once per map. */
const NEIGHBOURS = new WeakMap<GameRules['provinces'], Map<string, readonly string[]>>()
export function neighboursOf(rules: GameRules): Map<string, readonly string[]> {
  let found = NEIGHBOURS.get(rules.provinces)
  if (!found) {
    found = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
    NEIGHBOURS.set(rules.provinces, found)
  }
  return found
}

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

/** The provinces `army` may march to, each with its land steps away. */
const reach = (state: GameState, rules: GameRules, army: Army) =>
  stepsFrom(rules, army.province, (p) => mayEnter(state, rules, army.country, p))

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
  const safe = ownedBy(state, rules, army.country)
    .map((p) => p.key)
    .filter(
      (p) =>
        controllerOf(state, p) === army.country && enemiesIn(state, army.country, p).length === 0,
    )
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
 * The order `army` takes now, by the first rule that applies: retreat from a stronger enemy nearby (to a safe
 * province with supply to spare, if any); merge with idle armies of its country where it stands while the
 * merged army fits the supply there; fight rebels or an enemy in its own land it is at least
 * `attackRatio` times as strong as; retake its own occupied land, nearest first; besiege the most valuable
 * enemy province it can reach (capital first, then weight, then the nearest) not held by a stronger army; in
 * peace, or at war with nothing to besiege, stand at its own province nearest its strongest rival, or at its
 * capital. Besieging and standing, it takes the best place whose supply feeds it beside the armies of its
 * country numbered before it; when none does and it doesn't fit where it stands idle, it splits, else it takes
 * the best place. Null: as it is.
 */
export function armyOrder(state: GameState, rules: GameRules, army: Army): Command | null {
  if (army.retreating || inBattle(state, army.id) || landingOf(state, army.id)) return null
  const country = army.country
  const fled = retreat(state, rules, army)
  if (fled !== undefined) return fled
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
  if (idle && companions.length > 0 && merged <= limit) {
    return { type: 'mergeArmies', army: army.id }
  }

  const ours = armyStrength(rules, army)
  const own = ownedBy(state, rules, country).map((p) => p.key)
  // Where it may march, worked out once when first needed.
  let steps: Map<string, number> | null = null
  const reached = () => (steps ??= reach(state, rules, army))
  const beatable = own.filter((p) => {
    const theirs = strengthIn(state, rules, country, p)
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

  const claimed = claimedBefore(state, army)
  // At war with nothing to besiege, it stands as in peace.
  const place =
    (inAnyWar(state, country) ? siegeTarget(state, rules, army, reached(), claimed) : null) ??
    station(state, rules, army, reached(), claimed)
  // Where no place it can reach feeds it and it doesn't fit where it stands, it splits.
  const starving =
    idle && army.regiments.length > 1 && !fitsIn(state, rules, army, claimed, army.province)
  if ((place === null || !place.fed) && starving) return { type: 'splitArmy', army: army.id }
  return goTo(army, place?.key ?? null)
}

/** A place for an army, and whether its supply feeds it beside its country's armies with first call on it. */
interface Place {
  key: string
  fed: boolean
}

/**
 * The enemy province `army` would besiege: capital first, then weight, then the nearest, among those whose
 * supply feeds it beside `claimed` (the best of all when none does); null for none.
 */
function siegeTarget(
  state: GameState,
  rules: GameRules,
  army: Army,
  steps: Map<string, number>,
  claimed: Map<string, number>,
): Place | null {
  const ours = armyStrength(rules, army)
  type Siege = { key: string; capital: boolean; weight: number; steps: number }
  const beats = (here: Siege, best: Siege | null) =>
    best === null ||
    (here.capital && !best.capital) ||
    (here.capital === best.capital &&
      (here.weight > best.weight || (here.weight === best.weight && here.steps < best.steps)))
  let best: Siege | null = null
  let fed: Siege | null = null
  for (const p of rules.provinces) {
    const holder = controllerOf(state, p.key)
    const d = steps.get(p.key)
    if (holder === null || d === undefined || !atWar(state, army.country, holder)) continue
    if (strengthIn(state, rules, army.country, p.key) > ours) continue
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
    const steps = stepsFrom(rules, from, () => true)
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
    if (t.country === country) total += unitOf(rules, t.unit).upkeepPerMonth
  }
  return total
}

/**
 * What `country` may spend a month on its armies and commanders: its profile's share of last month's income
 * (the war share while at war), but no more than the income leaves after last month's other running bills
 * (buildings, advisors, warships, admirals, cargo ships, reparations paid) and, in debt, a `reserveMonths`th of
 * the debt to pay back; never below 0.
 */
export function armyBudget(state: GameState, rules: GameRules, country: string): Fixed {
  const profile = profileOf(rules, country)
  const share = inAnyWar(state, country) ? profile.warArmyShare : profile.armyShare
  const income = Math.max(0, incomeOf(state, country))
  const gold = state.countries[country]?.lastMonth?.gold
  const bills = gold
    ? gold.upkeep +
      gold.advisors +
      gold.navy +
      gold.admirals +
      gold.merchantFleet +
      Math.min(0, gold.reparations)
    : 0
  const debt = Math.min(0, state.countries[country]?.stock.gold ?? 0)
  const left = income + bills + Math.trunc(debt / rules.ai.reserveMonths)
  return Math.max(0, Math.min(mul(share, income), left))
}

/** `country`'s income last month: taxes, tariffs and trade, less corruption; 0 before the first month ends. */
export function incomeOf(state: GameState, country: string): Fixed {
  const gold = state.countries[country]?.lastMonth?.gold
  return gold ? gold.tax + gold.tariffs + gold.trade + gold.corruption : 0
}

/** The province `country` recruits `unit` in: its capital, else its nearest own province that accepts it. */
function recruitProvince(state: GameState, rules: GameRules, country: string, unit: string) {
  const capital = capitalOf(state, country)
  if (capital !== null && recruitProblem(state, rules, country, capital, unit) === null)
    return capital
  if (capital === null) return null
  const steps = stepsFrom(rules, capital, () => true)
  const fits = ownedBy(state, rules, country)
    .map((p) => p.key)
    .filter((p) => recruitProblem(state, rules, country, p, unit) === null)
  return nearest(rules, steps, fits)
}

/**
 * The strength of `country`'s strongest rival holding land it can reach by land (through anyone's land); 0
 * when it has none.
 */
export function rivalThreat(state: GameState, rules: GameRules, country: string): Fixed {
  const own = ownedBy(state, rules, country).map((p) => p.key)
  if (own.length === 0) return 0
  const reached = stepsFrom(rules, own, () => true)
  let threat = 0
  for (const c of rules.countries) {
    if (!rivalOf(state, rules, country, c)) continue
    if (!ownedBy(state, rules, c).some((p) => reached.has(p.key))) continue
    threat = Math.max(threat, strengthOf(state, rules, [c]))
  }
  return threat
}

/**
 * What `country` recruits at its think: while a unit's upkeep keeps its upkeep within its army budget and its
 * gold stays above `reserveMonths` of upkeep after the cost, the unit giving the most attack and defense for
 * its gold that it may recruit; then the best candidate commander, by offense and
 * defense, hired for its largest army without one while the upkeep (salaries included) stays within the share
 * and its gold covers the reserve. Upkeep here counts commanders' salaries.
 */
export function recruitMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const here = state.countries[country]
  if (!here) return []
  const profile = profileOf(rules, country)
  const cap = armyBudget(state, rules, country)
  const moves: Command[] = []
  let upkeep = upkeepOf(state, rules, country)
  let gold = here.stock.gold
  const roster = rules.military.rosters[rules.military.countryRoster[country] ?? ''] ?? []
  const choices = roster
    .map((id) => unitOf(rules, id))
    .filter((u) => u.gold > 0)
    .sort((a, b) => (b.attack + b.defense) / b.gold - (a.attack + a.defense) / a.gold)
  // Each recruit is planned against the state with the ones before it applied, so the gold, equipment,
  // manpower and slaves they used up are gone; where each unit would be raised is kept until the next.
  let planned = state
  const places = new Map<string, string | null>()
  const placeOf = (unit: string) => {
    if (!places.has(unit)) places.set(unit, recruitProvince(planned, rules, country, unit))
    return places.get(unit)!
  }
  // In peace it recruits to match its strongest rival within reach by land; at war, up to its budget.
  const threat = inAnyWar(state, country) ? Infinity : rivalThreat(state, rules, country)
  const full = (unit: string) =>
    regimentStrength(rules, { unit, soldiers: rules.military.regimentSize })
  let mine = strengthOf(state, rules, [country])
  for (const t of state.military.training) if (t.country === country) mine += full(t.unit)
  while (moves.length < profile.actionsPerMonth && mine < threat) {
    const pick = choices
      .filter(
        (u) =>
          upkeep + u.upkeepPerMonth <= cap &&
          gold - recruitCost(rules, u.id).gold >=
            rules.ai.reserveMonths * (upkeep + u.upkeepPerMonth),
      )
      .map((u) => ({ u, province: placeOf(u.id) }))
      .find(({ province }) => province !== null)
    if (!pick) break
    const move = { type: 'recruit', province: pick.province!, unit: pick.u.id } as const
    moves.push(move)
    planned = applyMilitaryCommand(planned, rules, country, move)
    places.clear()
    upkeep += pick.u.upkeepPerMonth
    gold -= recruitCost(rules, pick.u.id).gold
    mine += full(pick.u.id)
  }
  return [...moves, ...commanderMoves(state, rules, country, gold, upkeep, cap)]
}

/**
 * The best candidate hired for the largest army without a commander, among those whose salary keeps `upkeep`
 * (salaries included) within `cap` with the gold covering the reserve.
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
  const affordable = (c: Commander) => {
    const after = upkeep + commanderSalary(rules, c)
    return after <= cap && gold >= rules.ai.reserveMonths * after
  }
  const best = (state.military.candidates[country] ?? [])
    .filter(affordable)
    .sort((a, b) => b.offense + b.defense - (a.offense + a.defense))[0]
  if (!best) return []
  return [
    { type: 'hireCommander', candidate: best.id },
    { type: 'assignCommander', commander: best.id, army: army.id },
  ]
}
