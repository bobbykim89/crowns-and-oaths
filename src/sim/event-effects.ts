import { provinceEffectTotal, removeBuilding } from './classes'
import { fromDayNumber } from './calendar'
import { recordAdd } from './records'
import { addSlaves, countrySlaveShare, freeSlaves, slaveShare, withPopulation } from './slaves'
import { nextFloat } from './dice'
import {
  eatenBy,
  foodDemand,
  outsideEconomy,
  type CountryState,
  type EventTargets,
  addGold,
  type Ledger,
  type Modifier,
  type OpenTask,
  type ProvinceState,
} from './economy-state'
import type { Condition, Effect, PlainEffect } from './event-rules'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { addModifier, monthsToDays } from './modifiers'
import { federationMembers, hasTreaty, relationOf, withRelationChange } from './diplomacy'
import { coloniesOf, factionOf, isColony, metersOf } from './faction-rules'
import { meterValue, moveMeter } from './meters'
import { makePeace } from './peace'
import { breakTreaty, withTreaty } from './treaties'
import { isActive } from './trade'
import { inAnyWar, onSameSide, sideIn, truceBetween, warBetween, warsOf } from './war'
import { BLOCKING_TREATIES, declareWar } from './war-sides'
import { plotProblem, runPlot } from './plots'
import { perState } from './per-state'
import { provinceOutput } from './province-output'
import { fortressIn } from './research'
import { localStability } from './stability'
import { leaveFamily, noteClaim, notify } from './succession'
import { leaveFederation } from './federation'
import { formCoalition } from './kush-coalition'
import { movingSeaRoutes } from './navy'
import { ownedBy } from './ownership'

// What events and decisions check and do: their conditions, what their options cost, and their effects.
// Gold is priced in months of the country's own tax, food in days of eating, so a choice weighs the same
// for a small country as a large one.

/** A trade relationship's top: 100 points. */
const HUNDRED = 100 * ONE

/**
 * A month of `country`'s tax, at least the floor: last month's tax before corruption, or before the first
 * month ends, a full month at today's rate (its provinces not in revolt), so day one's prices are real.
 */
export function monthOfTax(state: GameState, rules: GameRules, country: string): Fixed {
  const last = state.countries[country]!.lastMonth
  const tax = last !== null ? last.gold.tax : firstMonthOfTax(state, rules, country)
  return Math.max(tax, rules.events.minMonthOfTax)
}

/** A full month of `country`'s tax at today's rate, its provinces in revolt or occupied left out. */
const firstMonthOfTax = perState((state, rules, country) => {
  let tax = 0
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]!
    if (here.owner !== country || outsideEconomy(here)) continue
    tax += provinceOutput(state, rules, p.key).tax
  }
  return tax * monthsToDays(rules, 1)
})

/** The region `province` lies in; null for none or no province. */
function regionOf(rules: GameRules, province: string | null): string | null {
  if (province === null) return null
  return rules.provinces.find((p) => p.key === province)?.region ?? null
}

/** Whether a province of `country` touches one of `other`'s overland. */
export function borders(
  state: GameState,
  rules: GameRules,
  country: string,
  other: string,
): boolean {
  return rules.provinces.some(
    (p) =>
      state.provinces[p.key]?.owner === country &&
      p.neighbors.some((n) => state.provinces[n]?.owner === other),
  )
}

/** Whether `value` lies in [atLeast, below), either end open. */
function within(value: Fixed, range: { atLeast?: Fixed; below?: Fixed }): boolean {
  return (
    (range.atLeast === undefined || value >= range.atLeast) &&
    (range.below === undefined || value < range.below)
  )
}

function taxLevelIndex(rules: GameRules, id: string): number {
  return rules.government.taxLevels.findIndex((l) => l.id === id)
}

export function conditionHolds(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string | null,
  condition: Condition,
): boolean {
  const here = state.countries[country]!
  const place = province === null ? undefined : state.provinces[province]
  switch (condition.kind) {
    case 'stabilityBelow':
      return here.stability < condition.points
    case 'stabilityAtLeast':
      return here.stability >= condition.points
    case 'taxLevelAtLeast':
      return taxLevelIndex(rules, here.taxLevel) >= taxLevelIndex(rules, condition.level)
    case 'taxLevelAtMost':
      return taxLevelIndex(rules, here.taxLevel) <= taxLevelIndex(rules, condition.level)
    case 'harvest':
      return condition.in.includes(here.harvest)
    case 'corruptionAtLeast': {
      const last = here.lastMonth
      if (!last || last.gold.tax <= 0) return false
      return ratio(-last.gold.corruption, last.gold.tax) >= condition.share
    }
    case 'hasAdvisor':
      return Object.keys(here.advisors).length > 0
    case 'months':
      return condition.in.includes(fromDayNumber(rules.calendar, state.day).month)
    case 'localStabilityBelow':
      return place !== undefined && place.stability < condition.points
    case 'hasBuilding':
      if (!place) return false
      return condition.in === null
        ? place.buildings.length > 0
        : place.buildings.some((b) => condition.in!.includes(b))
    case 'foodShortfall':
      return place !== undefined && place.shortfall > 0
    case 'isPlayer':
      return state.player === country
    case 'shore':
      return (
        province !== null &&
        !!rules.provinces.find((p) => p.key === province)?.features.includes('shore')
      )
    case 'anyOf':
      return condition.conditions.some((c) => conditionHolds(state, rules, country, province, c))
    case 'meter': {
      const region = condition.region ?? regionOf(rules, province)
      const value = meterValue(state, rules, country, condition.meter, region)
      return value !== null && within(value, condition)
    }
    case 'slaveShare':
      return within(place ? slaveShare(place) : countrySlaveShare(state, rules, country), condition)
    case 'inRegion': {
      const region = regionOf(rules, province)
      return region !== null && condition.in.includes(region)
    }
    case 'atWar':
      return inAnyWar(state, country) === condition.is
    case 'hasDecision':
      return Object.hasOwn(here.decisions, condition.decision)
    case 'federation':
      return state.diplomacy.federation.includes(condition.country ?? country) === condition.is
    case 'flag':
      return here.flags.includes(condition.id) === condition.is
    case 'ownsRegions': {
      const owns = (region: string) =>
        rules.provinces.every(
          (p) => p.region !== region || state.provinces[p.key]?.owner === country,
        ) && rules.provinces.some((p) => p.region === region)
      return condition.every ? condition.regions.every(owns) : condition.regions.some(owns)
    }
    case 'colony':
      return province === null
        ? coloniesOf(state, rules, country).length > 0
        : isColony(state, rules, province)
    case 'infrastructureBelowMax':
      return place !== undefined && place.infrastructure < rules.infrastructure.maxLevel
    case 'holdsIn':
      return rules.provinces.some(
        (p) => p.region === condition.region && state.provinces[p.key]?.owner === condition.country,
      )
    case 'hasRoute':
      return state.trade.routes.some(
        (r) =>
          r.owner === country &&
          r.kind === 'international' &&
          (condition.partner === null || names(rules, condition.partner, r.partner)) &&
          isActive(state, rules, r),
      )
  }
}

/**
 * How many protections `province` has against raiders, for its owner `country`: a fortress there, an army of
 * the country's there and a fleet of the country's in a zone the province touches.
 */
export function raiderProtections(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
): number {
  const fortress = fortressIn(state, rules, province) !== null
  const army = Object.values(state.military.armies).some(
    (a) => a.country === country && a.province === province,
  )
  const zones = rules.provinces.find((p) => p.key === province)?.seaZones ?? []
  const fleet = Object.values(state.navy.fleets).some(
    (f) => f.country === country && zones.includes(f.place),
  )
  return Number(fortress) + Number(army) + Number(fleet)
}

/** The protections against raiders that make a raid hopeless. */
const RAIDER_GUARDS = 3

/** Whether `id` names `country`: the country itself, or its faction. */
function names(rules: GameRules, id: string, country: string): boolean {
  return id === country || factionOf(rules, country) === id
}

type Raiders = Extract<Effect, { kind: 'raiders' }>
type Estrangement = Extract<Effect, { kind: 'estrangement' }>

/** The shores `country`'s Raiders may strike, in map order: those of `targets`' countries, in the economy. */
export function raiderShores(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: readonly string[],
): string[] {
  return rules.provinces
    .filter((p) => {
      const here = state.provinces[p.key]
      const owner = here?.owner ?? null
      return (
        p.seaZones.length > 0 &&
        owner !== null &&
        owner !== country &&
        targets.some((id) => names(rules, id, owner)) &&
        !outsideEconomy(here!)
      )
    })
    .map((p) => p.key)
}

/** The Raiders' chance on `shore`: the stated chance, a third less for each of its owner's protections there. */
export function raiderChance(
  state: GameState,
  rules: GameRules,
  effect: Raiders,
  shore: string,
): Fixed {
  const owner = state.provinces[shore]!.owner!
  const guards = Math.min(RAIDER_GUARDS, raiderProtections(state, rules, owner, shore))
  return Math.round((effect.chance * (RAIDER_GUARDS - guards)) / RAIDER_GUARDS)
}

/** The gold the Raiders take from `shore`'s owner on success: `taxMonths` of its tax, as much as it holds. */
export function raiderPlunder(
  state: GameState,
  rules: GameRules,
  effect: Raiders,
  shore: string,
): Fixed {
  const owner = state.provinces[shore]!.owner!
  const tax = provinceOutput(state, rules, shore).tax * monthsToDays(rules, 1) * effect.taxMonths
  return Math.min(Math.max(0, state.countries[owner]!.stock.gold), tax)
}

/**
 * Who an Estrangement of `country`'s may cast: `among`, the countries `targets` name that hold land (the
 * sender aside), and `victims`, those of them with a sea route moving goods. Nothing happens with no victim or
 * fewer than two among.
 */
export function estrangementCast(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: readonly string[],
): { among: string[]; victims: string[] } {
  const landed = (id: string) =>
    rules.countries.filter(
      (c) => c !== country && names(rules, id, c) && ownedBy(state, rules, c).length > 0,
    )
  const among = [...new Set(targets.flatMap(landed))]
  const victims = among.filter((c) => movingSeaRoutes(state, rules, c).length > 0)
  return { among, victims }
}

/** An Estrangement's chance against `victim`: the convoy chance while a convoy guards one of its routes. */
export function estrangementChance(
  state: GameState,
  rules: GameRules,
  effect: Estrangement,
  victim: string,
): Fixed {
  const routes = new Set(movingSeaRoutes(state, rules, victim).map((r) => r.route.id))
  const convoyed = Object.values(state.navy.operations).some(
    (op) => op.kind === 'convoy' && op.route !== null && routes.has(op.route),
  )
  return convoyed ? effect.convoyChance : effect.chance
}

/** The gold a gold effect gives (positive) or takes (negative). */
export function effectGold(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effect: Extract<PlainEffect, { kind: 'gold' }>,
): Fixed {
  if ('months' in effect) return mul(monthOfTax(state, rules, country), effect.months)
  if ('amount' in effect) return effect.amount
  const building = rules.buildings.find((b) => b.id === targets.building)
  return building ? mul(building.cost.gold, effect.buildingShare) : 0
}

/** The food a food effect gives (positive) or takes (negative), before the store's floor. */
export function effectFood(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effect: Extract<PlainEffect, { kind: 'food' }>,
): Fixed {
  if (effect.of === 'country') return foodDemand(state, rules, country) * effect.days
  const place = targets.province === null ? undefined : state.provinces[targets.province]
  return place ? eatenBy(place.population, rules) * effect.days : 0
}

/** A spread's chance from `province`: its infrastructure and buildings move it, never below the minimum. */
export function spreadChance(
  state: GameState,
  province: string,
  effect: Extract<PlainEffect, { kind: 'spread' }>,
): Fixed {
  const here = state.provinces[province]!
  let chance = effect.chance + effect.perInfrastructure * (here.infrastructure - 1)
  if (effect.halvedBy !== null && here.buildings.includes(effect.halvedBy)) {
    chance = roundDiv(chance, 2)
  }
  return Math.max(effect.min, chance)
}

/**
 * How many protections `province` has against pirates landing, for `country`: a fortress there, an army of
 * the country there, and the country's dominance at `dominance` or more in a zone the province touches.
 */
export function protections(
  state: GameState,
  rules: GameRules,
  country: string,
  province: string,
  dominance: Fixed,
): number {
  const place = state.provinces[province]
  if (!place) return 0
  const fortress = fortressIn(state, rules, province) !== null
  const army = Object.values(state.military.armies).some(
    (a) => a.country === country && a.province === province,
  )
  // The country's own dominance (read directly, to keep imports one-way).
  const zones = rules.provinces.find((p) => p.key === province)?.seaZones ?? []
  const held = zones.some((z) => (state.navy.dominance[country]?.[z] ?? 0) >= dominance)
  return Number(fortress) + Number(army) + Number(held)
}

/** Gold and food taken up front (≥ 0), outside gambles; a plot's own upfront costs count. */
export function upfrontCost(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effects: readonly Effect[],
): { gold: Fixed; food: Fixed; goods: Fixed; equipment: Fixed } {
  let gold = 0
  let food = 0
  let goods = 0
  let equipment = 0
  for (const e of effects) {
    if (e.kind === 'goods') goods += Math.max(0, -e.amount)
    if (e.kind === 'equipment') equipment += Math.max(0, -e.amount)
    if (e.kind === 'gold') gold += Math.max(0, -effectGold(state, rules, country, targets, e))
    if (e.kind === 'food') food += Math.max(0, -effectFood(state, rules, country, targets, e))
    if (e.kind === 'plot') {
      const plot = rules.dynasty.plots.find((p) => p.id === e.plot)
      if (!plot) continue
      const inner = upfrontCost(state, rules, country, targets, plot.effects)
      gold += inner.gold
      food += inner.food
      goods += inner.goods
      equipment += inner.equipment
    }
  }
  return { gold, food, goods, equipment }
}

/** 'ui.event.needGold' | 'ui.event.needFood' | 'ui.event.needGoods' | 'ui.event.needEquipment' | null. */
export function paymentProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effects: readonly Effect[],
): string | null {
  const cost = upfrontCost(state, rules, country, targets, effects)
  const stock = state.countries[country]!.stock
  // Only what is taken up front must be there: a free option works even when gold is below zero.
  if (cost.gold > 0 && cost.gold > stock.gold) return 'ui.event.needGold'
  if (cost.food > 0 && cost.food > stock.food) return 'ui.event.needFood'
  if (cost.goods > 0 && cost.goods > stock.goods) return 'ui.event.needGoods'
  if (cost.equipment > 0 && cost.equipment > stock.equipment) return 'ui.event.needEquipment'
  return null
}

/** Whether the ruler a marriage offer was made to still reigns, unwed. */
export function canMarry(state: GameState, country: string, targets: EventTargets): boolean {
  const dynasty = state.countries[country]?.dynasty
  return !!dynasty && dynasty.ruler.id === targets.person && dynasty.spouse === null
}

/** The country's most restless province: not in revolt, lowest local stability, ties in map order. */
export function mostRestless(state: GameState, rules: GameRules, country: string): string | null {
  let best: string | null = null
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]!
    if (here.owner !== country || outsideEconomy(here)) continue
    if (best === null || here.stability < state.provinces[best]!.stability) best = p.key
  }
  return best
}

/** Calls `each` once for every pair of the federation's members that still exist. */
function eachMemberPair(state: GameState, each: (a: string, b: string) => void): void {
  const members = federationMembers(state).filter((c) => state.countries[c] !== undefined)
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) each(members[i]!, members[j]!)
  }
}

/**
 * The game after `effects`, in order, for `country`; the outcome a gamble among them rolled, or null; and
 * the targets its result names (the raiders' province in place of the event's). Effects that name a
 * province, building, advisor or person that isn't there do nothing, as does a plot that can't run.
 */
export function applyEffects(
  state: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effects: readonly Effect[],
  source: { from: Modifier['from']; id: string },
): { state: GameState; outcome: string | null; targets: EventTargets } {
  let s = state
  let outcome: string | null = null
  let named = targets
  const editCountry = (edit: (c: CountryState) => CountryState) => {
    s = { ...s, countries: { ...s.countries, [country]: edit(s.countries[country]!) } }
  }
  const editProvince = (key: string, edit: (p: ProvinceState) => ProvinceState) => {
    s = { ...s, provinces: { ...s.provinces, [key]: edit(s.provinces[key]!) } }
  }
  const editMonth = (c: CountryState, edit: (m: Ledger) => Ledger): CountryState => ({
    ...c,
    month: edit(c.month),
  })
  const province =
    targets.province !== null && s.provinces[targets.province] ? targets.province : null
  // What the campaign record counts this event's losses as, if anything.
  const counts =
    source.from === 'event'
      ? rules.events.events.find((e) => e.id === source.id)?.records
      : undefined

  for (const effect of effects) {
    switch (effect.kind) {
      case 'gold': {
        const amount = effectGold(s, rules, country, targets, effect)
        editCountry((c) =>
          editMonth({ ...c, stock: { ...c.stock, gold: c.stock.gold + amount } }, (m) =>
            addGold(m, 'events', amount),
          ),
        )
        break
      }
      case 'food': {
        // The store can't go below empty, whatever a gamble takes.
        const wanted = effectFood(s, rules, country, targets, effect)
        const amount = Math.max(wanted, -s.countries[country]!.stock.food)
        editCountry((c) =>
          editMonth({ ...c, stock: { ...c.stock, food: c.stock.food + amount } }, (m) => ({
            ...m,
            food: { ...m.food, events: m.food.events + amount },
          })),
        )
        break
      }
      case 'goods': {
        const amount = Math.max(effect.amount, -s.countries[country]!.stock.goods)
        editCountry((c) =>
          editMonth({ ...c, stock: { ...c.stock, goods: c.stock.goods + amount } }, (m) => ({
            ...m,
            goods: { ...m.goods, events: m.goods.events + amount },
          })),
        )
        break
      }
      case 'equipment': {
        const amount = Math.max(effect.amount, -s.countries[country]!.stock.equipment)
        editCountry((c) =>
          editMonth(
            { ...c, stock: { ...c.stock, equipment: c.stock.equipment + amount } },
            (m) => ({
              ...m,
              equipment: { ...m.equipment, events: m.equipment.events + amount },
            }),
          ),
        )
        break
      }
      case 'stability':
        editCountry((c) =>
          editMonth(c, (m) => ({ ...m, stabilityEvents: m.stabilityEvents + effect.points })),
        )
        break
      case 'population': {
        if (province === null) break
        const before = s.provinces[province]!.population
        // An infirmary spares a share of a plague's deaths.
        const cut =
          counts === 'plague' && effect.share < 0
            ? Math.min(
                ONE,
                provinceEffectTotal(s, rules, province, (e) => e.plagueCut),
              )
            : 0
        const share = mul(effect.share, ONE - cut)
        editProvince(province, (p) =>
          withPopulation(rules, p, Math.max(1, p.population + roundDiv(p.population * share, ONE))),
        )
        const lost = before - s.provinces[province]!.population
        const owner = s.provinces[province]!.owner
        if (counts === 'plague') s = recordAdd(s, owner, 'plague', lost)
        if (counts === 'piracy') s = recordAdd(s, owner, 'takenByPirates', lost)
        break
      }
      case 'slaves': {
        const places =
          province !== null
            ? [province]
            : rules.provinces.filter((p) => s.provinces[p.key]?.owner === country).map((p) => p.key)
        for (const key of places) {
          s =
            effect.share < 0
              ? freeSlaves(s, key, -effect.share)
              : addSlaves(s, key, roundDiv(s.provinces[key]!.slaves * effect.share, ONE))
        }
        break
      }
      case 'modifier': {
        const on = effect.on === 'country' ? null : province
        if (effect.on === 'province' && on === null) break
        editCountry((c) =>
          addModifier(c, {
            from: source.from,
            source: source.id,
            kind: effect.modifier,
            amount: effect.amount,
            province: on,
            until: s.day + monthsToDays(rules, effect.months),
          }),
        )
        break
      }
      case 'taxLevel': {
        const levels = rules.government.taxLevels
        editCountry((c) => {
          const index = levels.findIndex((l) => l.id === c.taxLevel) + effect.steps
          return { ...c, taxLevel: levels[Math.max(0, Math.min(levels.length - 1, index))]!.id }
        })
        break
      }
      case 'revolt': {
        if (province === null) break
        const { revolt } = rules.events
        editCountry((c) =>
          addModifier(c, {
            from: source.from,
            source: source.id,
            kind: 'localStability',
            amount: revolt.localStability,
            province,
            until: s.day + monthsToDays(rules, revolt.months),
            holdsRevolt: true,
          }),
        )
        editProvince(province, (p) => ({ ...p, revolt: true }))
        const stability = localStability(s, rules, province)
        editProvince(province, (p) => ({ ...p, stability }))
        break
      }
      case 'loseBuilding': {
        if (province === null || targets.building === null) break
        const at = s.provinces[province]!.buildings.indexOf(targets.building)
        if (at < 0) break
        editProvince(province, (p) => removeBuilding(p, at))
        break
      }
      case 'spread': {
        if (province === null) break
        const chance = spreadChance(s, province, effect)
        const [roll, next] = nextFloat(s.dice)
        s = { ...s, dice: next }
        if (roll * ONE >= chance) break
        const rule = rules.provinces.find((p) => p.key === province)!
        const cooldowns = s.countries[country]!.cooldowns
        const eligible = rules.provinces.filter(
          (p) =>
            p.key !== province &&
            s.provinces[p.key]!.owner === country &&
            p.region === rule.region &&
            !outsideEconomy(s.provinces[p.key]!) &&
            (cooldowns[`${source.id}@${p.key}`] ?? 0) <= s.day,
        )
        if (eligible.length === 0) break
        const [pick, after] = nextFloat(s.dice)
        s = { ...s, dice: after }
        const target = eligible[Math.floor(pick * eligible.length)]!.key
        editCountry((c) => ({
          ...c,
          spreads: [
            ...c.spreads,
            { event: source.id, province: target, day: s.day + rules.events.spreadDelayDays },
          ],
        }))
        break
      }
      case 'advisorLeaves': {
        // Only the advisor the event named leaves, not one hired into the post since.
        const type = targets.advisorType
        if (type === null || s.countries[country]!.advisors[type]?.id !== targets.advisor) break
        editCountry((c) => {
          const advisors = { ...c.advisors }
          delete advisors[type]
          return { ...c, advisors }
        })
        break
      }
      case 'leaveFamily':
      case 'dies':
        // Unannounced: an effect's own line already said it.
        if (targets.person === null) break
        s = leaveFamily(
          s,
          rules,
          country,
          targets.person,
          effect.kind === 'dies' ? 'died' : 'left',
          false,
        )
        break
      case 'marry': {
        const match = targets.matches[effect.match]
        if (!match || !canMarry(s, country, targets)) break
        editCountry((c) => ({ ...c, dynasty: { ...c.dynasty!, spouse: match, marriageDay: null } }))
        break
      }
      case 'plot': {
        const plot = rules.dynasty.plots.find((p) => p.id === effect.plot)
        const person = targets.person
        if (!plot || person === null) break
        if (plotProblem(s, rules, country, plot, person) !== null) break
        s = runPlot(s, rules, country, plot, person)
        break
      }
      case 'gamble': {
        const [roll, next] = nextFloat(s.dice)
        s = { ...s, dice: next }
        let running = 0
        let chosen = effect.outcomes[effect.outcomes.length - 1]!
        for (const o of effect.outcomes) {
          running += o.chance
          if (roll * ONE < running) {
            chosen = o
            break
          }
        }
        s = applyEffects(s, rules, country, targets, chosen.effects, source).state
        outcome = chosen.id
        break
      }
      case 'meter': {
        // A regional meter moves only where it has a value.
        const m = metersOf(rules, country).find((x) => x.id === effect.meter)
        const region = effect.region ?? regionOf(rules, province)
        if (!m || !s.factions[country]?.meters[effect.meter]) break
        if (
          m.regional &&
          (region === null || meterValue(s, rules, country, m.id, region) === null)
        ) {
          break
        }
        s = moveMeter(s, rules, country, effect.meter, effect.amount, m.regional ? region : null)
        if (!effect.lean) break
        const here = s.factions[country]!
        const lean = {
          perMonth: effect.lean.perMonth,
          until: s.day + monthsToDays(rules, effect.lean.months),
          source: { from: source.from, id: source.id },
        }
        const current = here.meters[effect.meter]!
        s = {
          ...s,
          factions: {
            ...s.factions,
            [country]: {
              ...here,
              meters: { ...here.meters, [effect.meter]: { ...current, lean } },
            },
          },
        }
        break
      }
      case 'relation':
        if ('among' in effect) {
          eachMemberPair(s, (a, b) => {
            s = withRelationChange(s, a, b, effect.amount)
          })
          break
        }
        for (const other of rules.countries) {
          if (other === country || !s.countries[other] || !names(rules, effect.with, other))
            continue
          s = withRelationChange(s, country, other, effect.amount)
        }
        break
      case 'treaty':
        eachMemberPair(s, (a, b) => {
          s = withTreaty(s, rules, effect.treaty, a, b)
        })
        break
      case 'claim': {
        const until = s.day + monthsToDays(rules, rules.military.war.claims.years * 12)
        // A faction: each country of it that borders ours, or with `every` each one of it that exists.
        const on = rules.countries.includes(effect.on)
          ? [effect.on]
          : rules.countries.filter(
              (other) =>
                other !== country &&
                factionOf(rules, other) === effect.on &&
                s.countries[other] !== undefined &&
                (effect.every === true || borders(s, rules, country, other)),
            )
        for (const target of on) {
          const claims = s.war.claims.filter((c) => !(c.country === country && c.on === target))
          const isNew = claims.length === s.war.claims.length
          s = { ...s, war: { ...s.war, claims: [...claims, { country, on: target, until }] } }
          if (isNew) s = noteClaim(s, country, target, 'gained')
        }
        break
      }
      case 'bonus': {
        const here = s.factions[country]
        if (!here) break
        const bonuses = {
          ...here.bonuses,
          [effect.stat]: (here.bonuses[effect.stat] ?? 0) + effect.amount,
        }
        s = { ...s, factions: { ...s.factions, [country]: { ...here, bonuses } } }
        break
      }
      case 'routeRelationship': {
        const routes = s.trade.routes.map((r) =>
          r.owner === country &&
          r.kind === 'international' &&
          (effect.partner === null || names(rules, effect.partner, r.partner))
            ? { ...r, relationship: Math.min(HUNDRED, Math.max(0, r.relationship + effect.amount)) }
            : r,
        )
        s = { ...s, trade: { ...s.trade, routes } }
        break
      }
      case 'embargo': {
        if (effect.on === country || !s.countries[effect.on]) break
        if (hasTreaty(s, rules, 'embargo', country, effect.on)) break
        const embargo = {
          kind: 'embargo' as const,
          from: country,
          to: effect.on,
          since: s.day,
          until: null,
          rulers: null,
        }
        s = { ...s, diplomacy: { ...s.diplomacy, treaties: [...s.diplomacy.treaties, embargo] } }
        break
      }
      case 'flag':
        editCountry((c) => ({
          ...c,
          flags: effect.set
            ? c.flags.includes(effect.id)
              ? c.flags
              : [...c.flags, effect.id]
            : c.flags.filter((f) => f !== effect.id),
        }))
        break
      case 'task': {
        // A task already open runs on to its own deadline.
        const task = rules.events.tasks.find((t) => t.id === effect.task)
        if (!task) break
        if (s.countries[country]!.tasks.some((t) => t.task === task.id)) break
        const until = s.day + monthsToDays(rules, task.months)
        // A province event's task remembers its province and that province's level now.
        const place = targets.province === null ? undefined : s.provinces[targets.province]
        const open: OpenTask =
          targets.province !== null && place
            ? { task: task.id, until, province: targets.province, level: place.infrastructure }
            : { task: task.id, until }
        editCountry((c) => ({ ...c, tasks: [...c.tasks, open] }))
        break
      }
      case 'regionModifier': {
        const target = s.countries[effect.country]
        if (!target) break
        let edited = target
        for (const p of rules.provinces) {
          if (p.region !== effect.region || s.provinces[p.key]?.owner !== effect.country) continue
          edited = addModifier(edited, {
            from: source.from,
            source: source.id,
            kind: effect.modifier,
            amount: effect.amount,
            province: p.key,
            until: s.day + monthsToDays(rules, effect.months),
          })
        }
        s = { ...s, countries: { ...s.countries, [effect.country]: edited } }
        break
      }
      case 'coreTime':
        editCountry((c) => ({ ...c, coreTimes: { ...c.coreTimes, [effect.region]: effect.years } }))
        break
      case 'cores': {
        const provinces = { ...s.provinces }
        for (const p of rules.provinces) {
          const here = provinces[p.key]
          if (p.region !== effect.region || here?.owner !== country || !here.conquest) continue
          provinces[p.key] = { ...here, conquest: null }
        }
        s = { ...s, provinces }
        break
      }
      case 'notice':
        if (country === s.player) s = notify(s, { notice: 'message', country, id: effect.id })
        break
      case 'meterDrift': {
        const here = s.factions[country]
        const current = here?.meters[effect.meter]
        if (!here || !current) break
        const meters = {
          ...here.meters,
          [effect.meter]: { ...current, driftPercent: effect.percent },
        }
        s = { ...s, factions: { ...s.factions, [country]: { ...here, meters } } }
        break
      }
      case 'leaveFederation': {
        s = leaveFederation(s, rules, country)
        // The meters that measured its hold on the federation go with it.
        const here = s.factions[country]
        if (!here) break
        const gone = new Set(
          metersOf(rules, country)
            .filter((m) =>
              m.triggers.some((t) => t.kind === 'memberLeaves' || t.kind === 'membersRefuse'),
            )
            .map((m) => m.id),
        )
        const meters = Object.fromEntries(
          Object.entries(here.meters).filter(([id]) => !gone.has(id)),
        )
        s = { ...s, factions: { ...s.factions, [country]: { ...here, meters } } }
        break
      }
      case 'coalition':
        s = formCoalition(s, rules, country)
        break
      case 'style':
        editCountry((c) => ({ ...c, style: { name: effect.name, titles: effect.titles } }))
        break
      case 'declareWar': {
        // An order that can't be carried out does nothing more: none of its option's later effects.
        if (warBetween(s, country, effect.on) !== null || onSameSide(s, country, effect.on)) {
          return { state: s, outcome: 'atWar', targets: named }
        }
        if (truceBetween(s, country, effect.on) !== null) {
          return { state: s, outcome: 'truce', targets: named }
        }
        if (effect.on === country || !s.countries[effect.on]) break
        for (const kind of BLOCKING_TREATIES) {
          if (hasTreaty(s, rules, kind, country, effect.on)) {
            s = breakTreaty(s, rules, country, effect.on, kind)
          }
        }
        // The effect's own claim: no claimless-war stability; and no power is paid.
        s = applyEffects(
          s,
          rules,
          country,
          targets,
          [{ kind: 'claim', on: effect.on }],
          source,
        ).state
        const power = s.countries[country]!.diplomaticPower
        s = declareWar(s, rules, country, effect.on)
        editCountry((c) => ({ ...c, diplomaticPower: power }))
        break
      }
      case 'forcedPeace':
        {
          // The country's first war ends: a white peace signed by its side's leader.
          const war = warsOf(s, country)[0]
          if (!war) return { state: s, outcome: 'noWar', targets: named }
          const leader = sideIn(war, country) === 'attackers' ? war.attacker : war.defender
          s = makePeace(s, rules, leader, { war: war.id, provinces: [], terms: [] })
        }
        break
      case 'raiders': {
        const shores = raiderShores(s, rules, country, effect.targets)
        if (shores.length === 0) break
        const [pick, afterPick] = nextFloat(s.dice)
        const [roll, afterRoll] = nextFloat(afterPick)
        s = { ...s, dice: afterRoll }
        const shore = shores[Math.floor(pick * shores.length)]!
        const owner = s.provinces[shore]!.owner!
        const chance = raiderChance(s, rules, effect, shore)
        named = { ...targets, province: shore }
        if (roll * ONE < chance) {
          const gold = raiderPlunder(s, rules, effect, shore)
          const take = (c: CountryState, amount: Fixed): CountryState =>
            editMonth({ ...c, stock: { ...c.stock, gold: c.stock.gold + amount } }, (m) =>
              addGold(m, 'events', amount),
            )
          s = { ...s, countries: { ...s.countries, [owner]: take(s.countries[owner]!, -gold) } }
          s = recordAdd(s, owner, 'plunderedByRaiders', gold)
          editCountry((c) => take(c, gold))
          s = applyEffects(s, rules, country, targets, effect.success.effects, source).state
          outcome = effect.success.id
        } else {
          s = withRelationChange(s, country, owner, effect.relation)
          if (relationOf(s, country, owner) < effect.claimBelow) {
            const claim: Effect = { kind: 'claim', on: country }
            s = applyEffects(s, rules, owner, targets, [claim], source).state
          }
          s = applyEffects(s, rules, country, targets, effect.failure.effects, source).state
          outcome = effect.failure.id
        }
        if (owner === s.player) {
          const took = outcome === effect.success.id
          s = notify(s, { notice: 'raided', country: owner, by: country, province: shore, took })
        }
        break
      }
      case 'estrangement': {
        const { among, victims } = estrangementCast(s, rules, country, effect.targets)
        if (victims.length === 0 || among.length < 2) break
        const [pickVictim, afterVictim] = nextFloat(s.dice)
        const victim = victims[Math.floor(pickVictim * victims.length)]!
        const disguises = among.filter((c) => c !== victim)
        const [pickDisguise, afterDisguise] = nextFloat(afterVictim)
        const disguise = disguises[Math.floor(pickDisguise * disguises.length)]!
        const [roll, afterRoll] = nextFloat(afterDisguise)
        s = { ...s, dice: afterRoll }
        if (roll * ONE < estrangementChance(s, rules, effect, victim)) {
          s = withRelationChange(s, victim, disguise, effect.relation)
          s = applyEffects(s, rules, country, targets, effect.success.effects, source).state
          outcome = effect.success.id
          if (s.player === victim) {
            s = notify(s, { notice: 'estranged', country: victim, by: disguise })
          } else if (s.player === disguise) {
            s = notify(s, { notice: 'framed', country: disguise, victim })
          }
        } else {
          for (const other of [victim, disguise]) {
            s = withRelationChange(s, country, other, effect.exposed)
            if (relationOf(s, country, other) < effect.claimBelow) {
              const claim: Effect = { kind: 'claim', on: country }
              s = applyEffects(s, rules, other, targets, [claim], source).state
            }
          }
          s = applyEffects(s, rules, country, targets, effect.failure.effects, source).state
          outcome = effect.failure.id
          if (s.player === victim || s.player === disguise) {
            s = notify(s, {
              notice: 'estrangementExposed',
              country: s.player,
              by: country,
              as: disguise,
            })
          }
        }
        break
      }
      case 'repel': {
        const [roll, next] = nextFloat(s.dice)
        s = { ...s, dice: next }
        const guards =
          province === null ? 0 : protections(s, rules, country, province, effect.dominance)
        const chosen = roll * ONE < guards * effect.perProtection ? effect.repelled : effect.raided
        s = applyEffects(s, rules, country, targets, chosen.effects, source).state
        if (chosen === effect.repelled && counts === 'piracy')
          s = recordAdd(s, country, 'piracyStopped')
        outcome = chosen.id
        break
      }
    }
  }
  return { state: s, outcome, targets: named }
}
