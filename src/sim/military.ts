import type { Refusal } from './commands'
import { fromDayNumber } from './calendar'
import { foodUnmetShare, outsideEconomy } from './economy-state'
import { mul, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { Landing } from './landings'
import { metersOf } from './faction-rules'
import { CAVALRY_CLASSES, type UnitRules } from './military-rules'
import { isCore } from './ownership'
import { staffedEffects, workingBuildings } from './classes'
import { heritageBonus, unitTagStat } from './heritage-rules'
import { researchBonus } from './research'
import { isActive } from './trade'
import { inAnyWar } from './war'

// Armies, the regiments training for them, and commanders: the military's state, and the rules every
// military command and day asks about.

/** The country of rebel armies: it owns nothing, has no treasury, and fights every other country's armies. */
export const REBELS = 'rebels'

export interface Regiment {
  id: string
  unit: string
  /** Soldiers, 0 to the regiment size. */
  soldiers: Fixed
  /** Null for a recruited regiment; a mercenary's contract: its last day, and the days it has run in total so far. */
  mercenary: { ends: number; totalDays: number } | null
}

export interface Army {
  id: string
  country: string
  /** Shown as "Army 3": the lowest number free in its country when it formed. */
  number: number
  province: string
  regiments: readonly Regiment[]
  /** A commander's ID, or null. */
  commander: string | null
  /** Current morale points (0..maxMorale). */
  morale: Fixed
  /** Provinces still to enter, next first; empty when idle. */
  path: readonly string[]
  /** Days already spent toward path[0]. */
  progress: number
  /** Beaten and marching to safety: can't be ordered, starts and joins no battle, until it arrives. */
  retreating: boolean
  /** Rebels only: the day they rose, for breaking away. */
  rose?: number
  /** Its last landing: the day it came ashore, and the penalty a battle it starts or joins that day takes. */
  landed?: { day: number; penalty: Fixed }
}

export interface Training {
  id: string
  country: string
  province: string
  unit: string
  daysLeft: number
}

export interface Commander {
  id: string
  given: string
  family: string
  offense: number
  defense: number
  /** Day number of birth. */
  born: number
}

export type BattleSideId = 'attacker' | 'defender'

export interface BattleSide {
  /** Army IDs, in the order they joined. */
  armies: readonly string[]
  /** Soldiers when it started, each reinforcement's added as it joined. */
  start: Fixed
  /** Soldiers lost so far. */
  lost: Fixed
  /** The soldiers each country brought, by country: at the start, each reinforcement's added as it joined. */
  brought: Readonly<Record<string, Fixed>>
}

/** What made a side's power one day. */
export interface PowerBreakdown {
  /** Σ stat × soldiers ÷ regiment size, before any modifier. */
  units: Fixed
  /** Ratios weighted by stat × soldiers: what each added to the regiments' factor. */
  terrain: Fixed
  matchups: Fixed
  morale: Fixed
  /** The country's heritage on the regiments' tags and the battle's terrain. */
  heritage: Fixed
  /**
   * Ratios weighted by each army's share: archers (attack only), the ruler's trait, its country's attack or
   * defense research, its faction's attack or defense (the player's meters and held bonuses), food
   * shortage (≤ 0).
   */
  archers: Fixed
  trait: Fixed
  research: Fixed
  faction: Fixed
  food: Fixed
  /** A fortress's defense: its controller's side defending there; 0 otherwise. */
  fortress: Fixed
  /** The landing penalty, weighted like terrain (≤ 0); 0 when no army of the side landed into the battle. */
  landing: Fixed
  /** Whether a coal shortage halved a Battle Engine's attack on this side. */
  coalShort: boolean
  /**
   * The share of the side's units' strength an equipment shortage took (≤ 0). Absent from a battle saved
   * before Phase 18h.
   */
  equipment: Fixed
  /** Multipliers. */
  commander: Fixed
  dice: Fixed
  total: Fixed
}

export interface BattleDay {
  roll: number
  power: PowerBreakdown
  lost: Fixed
  moraleLost: Fixed
  /** The part of moraleLost from the enemy's artillery, battlemages and early shock. */
  moraleExtra: Fixed
}

export interface Battle {
  id: string
  province: string
  /** Days fought so far. */
  day: number
  attacker: BattleSide
  defender: BattleSide
  /** Armies that arrived today, and join their side tomorrow before the dice. */
  joining: readonly { army: string; side: BattleSideId }[]
  /** The last day fought; null before the first. */
  last: { attacker: BattleDay; defender: BattleDay } | null
  /** Armies that started or joined it on their landing day: each one's landing penalty (≤ 0). */
  landing?: Readonly<Record<string, Fixed>>
}

export interface MilitaryState {
  armies: Readonly<Record<string, Army>>
  /** In the order they started. */
  training: readonly Training[]
  /** Hired commanders by country. */
  commanders: Readonly<Record<string, readonly Commander[]>>
  /** Each landed country's commander candidates, by country. */
  candidates: Readonly<Record<string, readonly Commander[]>>
  /** Battles being fought, by ID ("battle-N"). */
  battles: Readonly<Record<string, Battle>>
  /** Armies at sea, by landing ID ("landing-N"). */
  landings: Readonly<Record<string, Landing>>
  /** The next number for army, regiment, training and commander IDs ("army-7", "regiment-12", …). */
  nextId: number
  /** Armies the AI reconsiders today out of turn: those that arrived, formed or left a battle today. */
  due: readonly string[]
  /** Countries whose base units are called up: at war or facing a great revolt, or still sending them home. */
  mobilized: readonly string[]
}

export function emptyMilitary(): MilitaryState {
  return {
    armies: {},
    training: [],
    commanders: {},
    candidates: {},
    battles: {},
    landings: {},
    nextId: 1,
    due: [],
    mobilized: [],
  }
}

/** Whether `army` fights in a battle or is joining one. */
export function inBattle(state: GameState, army: string): boolean {
  return Object.values(state.military.battles).some(
    (b) =>
      b.attacker.armies.includes(army) ||
      b.defender.armies.includes(army) ||
      b.joining.some((j) => j.army === army),
  )
}

/** `country`'s armies, by number. */
export function armiesOf(state: GameState, country: string): Army[] {
  return Object.values(state.military.armies)
    .filter((a) => a.country === country)
    .sort((a, b) => a.number - b.number)
}

/** The unit type with `id`. Throws for an unknown one: callers check first. */
export function unitOf(rules: GameRules, id: string): UnitRules {
  const unit = rules.military.units.find((u) => u.id === id)
  if (!unit) throw new Error(`no unit "${id}"`)
  return unit
}

/** The regiments' morale weighted by their soldiers, × the morale scale; 0 for an army with no soldiers. */
export function maxMorale(rules: GameRules, army: Army): Fixed {
  let soldiers = 0
  let weighted = 0
  for (const r of army.regiments) {
    soldiers += r.soldiers
    weighted += mul(unitOf(rules, r.unit).morale, r.soldiers)
  }
  if (soldiers === 0) return 0
  return mul(ratio(weighted, soldiers), rules.military.moraleScale)
}

/**
 * The unit's training days in `province`, less its barrack's or stable's cut and its owner's Training Grounds,
 * rounded up.
 */
export function trainingDays(
  state: GameState,
  rules: GameRules,
  province: string,
  unit: string,
): number {
  const type = unitOf(rules, unit)
  const cavalry = CAVALRY_CLASSES.includes(type.class)
  let cut = 0
  for (const { building, staffing } of workingBuildings(state, rules, province)) {
    const { trainingCut } = staffedEffects(building.effects, staffing)
    cut += cavalry ? trainingCut.cavalry : trainingCut.infantry
  }
  cut -= researchBonus(state, rules, state.provinces[province]?.owner ?? null, 'army.trainingTime')
  const kept = ONE - Math.min(ONE, Math.max(0, cut))
  return Math.ceil((type.trainDays * kept) / ONE)
}

/** What `country`'s heritage multiplies a regiment of `type`'s gold by: 1 + its tags' `units.<tag>.gold`. */
function goldFactor(rules: GameRules, country: string, type: UnitRules): Fixed {
  let bonus = 0
  for (const tag of type.tags) bonus += heritageBonus(rules, country, unitTagStat(tag, 'gold'))
  return ONE + bonus
}

/**
 * What one regiment of `unit` costs `country` to recruit: its gold (× its heritage's), its equipment and a
 * regiment of manpower, or for a unit drawn from slaves a regiment of the province's slaves (in people) instead.
 */
export function recruitCost(
  rules: GameRules,
  country: string,
  unit: string,
): { gold: Fixed; equipment: Fixed; manpower: Fixed; slaves: number } {
  const type = unitOf(rules, unit)
  const regiment = rules.military.regimentSize
  const gold = mul(type.gold, goldFactor(rules, country, type))
  return type.fromSlaves
    ? { gold, equipment: type.equipment, manpower: 0, slaves: toPeople(regiment) }
    : { gold, equipment: type.equipment, manpower: regiment, slaves: 0 }
}

/** A regiment of `unit`'s upkeep a month for `country`: the unit's × its heritage's gold. */
export function unitUpkeep(rules: GameRules, country: string, unit: string): Fixed {
  const type = unitOf(rules, unit)
  return mul(type.upkeepPerMonth, goldFactor(rules, country, type))
}

/** Soldiers (Fixed) as whole people. */
const toPeople = (soldiers: Fixed): number => Math.round(soldiers / ONE)

/** True when `country` and a country of `roster` share an active international route, either's. */
export function hasRouteWithRoster(
  state: GameState,
  rules: GameRules,
  country: string,
  roster: string,
): boolean {
  const ofRoster = (id: string) => rules.military.countryRoster[id] === roster
  return state.trade.routes.some(
    (r) =>
      r.kind === 'international' &&
      ((r.owner === country && ofRoster(r.partner)) ||
        (r.partner === country && ofRoster(r.owner))) &&
      isActive(state, rules, r),
  )
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/**
 * Whether `country`'s base units are called up: it fights a war, or a great revolt against it is under way.
 * Rebels in a province of its own are no war.
 */
export function mobilized(state: GameState, country: string): boolean {
  return inAnyWar(state, country) || state.greatRevolts.some((r) => r.country === country)
}

/** Whether `unit` is a mercenary for `country`: hired on a contract, unless the country is its home. */
export function mercenaryFor(country: string, unit: UnitRules): boolean {
  return unit.mercenary !== null && !unit.home.includes(country)
}

/**
 * Why `country` can't take `unit` for its gate: its meter (in the gate's region, for a regional one) below
 * the gate, or the region not held at all. A country whose faction has no such meter passes; one whose
 * faction has it but which holds it no more (Seirone, having left the federation) is refused.
 */
export function unitGateProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  unit: string,
): Refusal | null {
  const type = rules.military.units.find((u) => u.id === unit)
  const gate = type?.gate
  // A unit's home country takes it ungated.
  if (!gate || type.home.includes(country)) return null
  const m = metersOf(rules, country).find((x) => x.id === gate.meter)
  const current = state.factions[country]?.meters[gate.meter]
  if (!m) return null
  if (!current) return refuse(`unit.${unit}.gated`)
  const value = m.regional && gate.region !== null ? current.regions?.[gate.region] : current.value
  return value === undefined || value < gate.atLeast ? refuse(`unit.${unit}.gated`) : null
}

/** Why `country` can't recruit a regiment of `unit` in `province` now, or null when it can. */
export function recruitProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  unit: string,
): Refusal | null {
  const here = state.provinces[province]
  const treasury = state.countries[country]
  if (!here || here.owner !== country || !treasury) return refuse('ui.military.refusal.notOwned')
  if (state.provinces[province]!.revolt) return refuse('ui.military.refusal.inRevolt')
  if (outsideEconomy(state.provinces[province]!)) return refuse('ui.military.refusal.occupied')
  if (!isCore(state, province)) return refuse('ui.military.refusal.notCore')
  const roster = rules.military.rosters[rules.military.countryRoster[country] ?? ''] ?? []
  const type = rules.military.units.find((u) => u.id === unit)
  if (!type || !roster.includes(unit)) return refuse('ui.military.refusal.notInRoster')
  if (mercenaryFor(country, type)) return refuse('ui.military.refusal.mercenary')
  const gated = unitGateProblem(state, rules, country, unit)
  if (gated) return gated
  if (type.class === 'base' && !mobilized(state, country)) {
    return refuse('ui.military.refusal.peace')
  }
  const needs = type.needsRouteWithRoster
  if (needs !== null && !hasRouteWithRoster(state, rules, country, needs)) {
    return refuse('ui.military.refusal.needsRoute', { roster: needs })
  }
  const cost = recruitCost(rules, country, unit)
  if (treasury.stock.gold < cost.gold) return refuse('ui.military.refusal.gold')
  if (treasury.stock.equipment < cost.equipment) return refuse('ui.military.refusal.equipment')
  if (treasury.manpowerPool < cost.manpower) return refuse('ui.military.refusal.manpower')
  if (here.slaves < cost.slaves) return refuse('ui.military.refusal.slaves')
  return null
}

/** The lowest army number `country` isn't using. */
export function freeArmyNumber(state: GameState, country: string): number {
  const used = new Set(armiesOf(state, country).map((a) => a.number))
  let n = 1
  while (used.has(n)) n++
  return n
}

/**
 * `regiment` joined to `country`'s first idle army in `province` (not marching, retreating or in a battle;
 * its morale keeps its share of the new maximum), or formed into a new army there at full morale.
 */
export function placeRegiment(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  regiment: Regiment,
): GameState {
  const idle = armiesOf(state, country).find(
    (a) =>
      a.province === province && a.path.length === 0 && !a.retreating && !inBattle(state, a.id),
  )
  let army: Army
  let nextId = state.military.nextId
  if (idle) {
    const before = maxMorale(rules, idle)
    const joined: Army = { ...idle, regiments: [...idle.regiments, regiment] }
    const after = maxMorale(rules, joined)
    army = { ...joined, morale: before === 0 ? after : mul(ratio(idle.morale, before), after) }
  } else {
    const formed: Army = {
      id: `army-${nextId++}`,
      country,
      number: freeArmyNumber(state, country),
      province,
      regiments: [regiment],
      commander: null,
      morale: 0,
      path: [],
      progress: 0,
      retreating: false,
    }
    army = { ...formed, morale: maxMorale(rules, formed) }
  }
  return {
    ...state,
    military: { ...state.military, armies: { ...state.military.armies, [army.id]: army }, nextId },
  }
}

/** The army's morale as a share of its maximum (ONE when it has no maximum). */
export function moraleShare(rules: GameRules, army: Army): Fixed {
  const max = maxMorale(rules, army)
  return max === 0 ? ONE : ratio(army.morale, max)
}

/** `army` with its morale set to `share` of its maximum. */
export function atMoraleShare(rules: GameRules, army: Army, share: Fixed): Army {
  return { ...army, morale: mul(share, maxMorale(rules, army)) }
}

/** The army's upkeep a month: each regiment's (with its country's heritage), a mercenary's × the mercenary multiplier. */
export function armyUpkeep(rules: GameRules, army: Army): Fixed {
  let total = 0
  for (const r of army.regiments) {
    const upkeep = unitUpkeep(rules, army.country, r.unit)
    total += r.mercenary ? mul(upkeep, rules.military.mercenaries.upkeepMultiplier) : upkeep
  }
  return total
}

/** The army's soldiers. */
export function armySoldiers(army: Army): Fixed {
  return army.regiments.reduce((sum, r) => sum + r.soldiers, 0)
}

/**
 * Regiments the province supplies for `country` today: 5 + infrastructure, ×2 at home, ×½ in desert and in cold
 * winters, × (1 + its Logistics).
 */
export function supplyLimit(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): number {
  const { supply } = rules.military
  const here = rules.provinces.find((p) => p.key === province)
  if (!here) return 0
  let limit =
    (supply.base + (state.provinces[province]?.infrastructure ?? 1) * supply.perInfrastructure) *
    ONE
  if (state.provinces[province]?.owner === country) limit = mul(limit, supply.ownLand)
  if (here.terrain === 'desert') limit = mul(limit, supply.desert)
  const month = fromDayNumber(rules.calendar, state.day).month
  if (here.features.includes('cold') && supply.winterMonths.includes(month)) {
    limit = mul(limit, supply.coldWinter)
  }
  limit = mul(limit, ONE + researchBonus(state, rules, country, 'army.supplyLimit'))
  return Math.floor(limit / ONE)
}

/** Last month's national food shortfall, rounded down to whole 10% steps (0, 100_000, … ONE). */
export function foodShort(state: GameState, country: string): Fixed {
  const last = state.countries[country]?.lastMonth
  if (!last) return 0
  const step = ONE / 10
  return Math.min(ONE, Math.floor(foodUnmetShare(last) / step) * step)
}

/** A country's soldiers in armies (Fixed). */
export function soldiersOf(state: GameState, country: string): Fixed {
  let soldiers = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.country === country) soldiers += armySoldiers(army)
  }
  return soldiers
}

/** A country's soldiers' food a day: perDay for every perSoldiers, less each army's engineers' saving. */
export function soldierFood(state: GameState, rules: GameRules, country: string): Fixed {
  const { food, auxiliaryCaps } = rules.military
  const per = food.perSoldiers * ONE
  let total = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== country) continue
    let saving = 0
    for (const r of army.regiments) saving += unitOf(rules, r.unit).auxiliary.food
    const eaten = mul(food.perDay, ratio(armySoldiers(army), per))
    total += mul(eaten, ONE - Math.min(saving, auxiliaryCaps.food))
  }
  return total
}
