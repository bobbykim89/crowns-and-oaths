import { inGreatRevolt } from './great-revolts'
import { slaveStability } from './slaves'
import type { CountryState, Ledger, ProvinceState, StabilityRecord } from './economy-state'
import { advisorEffects } from './advisors'
import { rulerEffects } from './dynasty'
import { emptyLedger } from './economy-state'
import { fromDayNumber } from './calendar'
import { nextFloat } from './dice'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { taxLevelOf } from './government-rules'
import { factionBonus, provinceFactionBonus } from './meters'
import { modifierTotal, nextFirst } from './modifiers'
import { isCore } from './ownership'
import { staffedEffects, workingBuildings } from './classes'
import { effectsIn } from './research'
import {
  contentmentPoints,
  countryContentment,
  countryContentmentPoints,
  provinceMood,
} from './needs'

// Stability: each country's walks toward a target set by how it is run, is pushed by food and the harvest,
// and sets each owned province's local stability. Points are Fixed (50 is 50_000_000), clamped to 0-100.

const MAX = 100 * ONE
const clamp = (points: Fixed): Fixed => Math.min(MAX, Math.max(0, points))

/** Tax, production and corruption change: (stability − base) x effect per point, as a ratio. */
export function stabilityModifier(rules: GameRules, stability: Fixed): Fixed {
  const { base, effectPerPoint } = rules.government.stability
  return mul(stability - base, effectPerPoint)
}

/**
 * Last month's share of luxury demand met, 0..ONE: (made − sold + foreignWeight × bought) ÷ wanted; 0 with
 * no record or no demand.
 */
export function luxuriesShare(ledger: Ledger | null, foreignWeight: Fixed): Fixed {
  if (!ledger || ledger.luxuriesWanted <= 0) return 0
  const met = ledger.luxuriesMade - ledger.luxuriesSold + mul(ledger.luxuriesBought, foreignWeight)
  return Math.min(ONE, ratio(Math.max(0, met), ledger.luxuriesWanted))
}

/** The foreign countries luxuries were bought from in `ledger`'s month. */
export function luxuryVariety(ledger: Ledger | null): number {
  return ledger?.luxuriesFrom.length ?? 0
}

/** The variety part of the tax bonus: variety × the luxury share met (happy classes pay their own bonus). */
export function varietyTaxBonus(rules: GameRules, ledger: Ledger | null): Fixed {
  const share = luxuriesShare(ledger, rules.trade.luxuries.foreignWeight)
  const variety = rules.trade.luxuries.variety.tax * luxuryVariety(ledger)
  return mul(variety, share)
}

/**
 * The target and its causes for `country`, from `ledger` (last month's record). With no record the tax
 * level is today's and there are no luxuries. Counts the stability target modifiers that last past
 * `closeDay` (by default today, the 1st whose close this is, after ended ones were removed).
 */
export function stabilityTarget(
  state: GameState,
  rules: GameRules,
  country: string,
  ledger: Ledger | null,
  closeDay: number = state.day,
): { target: Fixed; causes: StabilityRecord['causes'] } {
  const { stability } = rules.government
  const here = state.countries[country]!
  const taxLevel =
    ledger && ledger.days > 0
      ? roundDiv(ledger.taxStability, ledger.days)
      : taxLevelOf(rules.government, here.taxLevel).stability
  const share = luxuriesShare(ledger, rules.trade.luxuries.foreignWeight)
  const mood = countryContentment(state, rules, country, ledger)
  const { contentment } = rules.government
  const causes = {
    taxLevel,
    happy: mul(contentment.happy, mood.happy),
    unhappy: mul(contentment.unhappy, mood.unhappy),
    variety: mul(rules.trade.luxuries.variety.stability * luxuryVariety(ledger), share),
    treasury: here.stock.gold < 0 ? stability.negativeTreasury : 0,
    advisor: advisorEffects(rules, here).stability,
    modifiers: here.modifiers
      .filter((m) => m.kind === 'stabilityTarget' && m.province === null && m.until > closeDay)
      .reduce((sum, m) => sum + m.amount, 0),
    ruler: rulerEffects(state, rules, country).stability,
    faction: factionBonus(state, rules, country, 'stability.target'),
    slaves: slaveStability(state, rules, country),
  }
  return {
    target: clamp(
      stability.base +
        causes.taxLevel +
        causes.happy +
        causes.unhappy +
        causes.variety +
        causes.treasury +
        causes.advisor +
        causes.modifiers +
        causes.ruler +
        causes.faction +
        causes.slaves,
    ),
    causes,
  }
}

/**
 * The target the next 1st will set if nothing else changes: this month's tax-level days so far plus the
 * rest of the month at today's level, today's treasury, and this month's luxuries so far (last month's on
 * the 1st, before any day has run).
 */
export function projectedTarget(
  state: GameState,
  rules: GameRules,
  country: string,
): { target: Fixed; causes: StabilityRecord['causes'] } {
  const here = state.countries[country]!
  const { month } = here
  const date = fromDayNumber(rules.calendar, state.day)
  const monthDays = rules.calendar.months[date.month - 1]!.days
  const remaining = Math.max(0, monthDays - month.days)
  const today = taxLevelOf(rules.government, here.taxLevel).stability
  const luxuries = month.days > 0 ? month : (here.lastMonth ?? emptyLedger())
  const projected: Ledger = {
    ...luxuries,
    taxStability: month.taxStability + today * remaining,
    days: month.days + remaining,
  }
  // Modifiers that end by the next 1st are gone before its close.
  return stabilityTarget(state, rules, country, projected, nextFirst(rules, state.day))
}

/**
 * The local causes of an owned province: its buildings', its own food shortfall's, its modifiers', and its
 * people's contentment against its country's (`countryPoints`, by default its owner's last month's).
 */
export function localCauses(
  state: GameState,
  rules: GameRules,
  key: string,
  countryPoints?: Fixed,
): { buildings: Fixed; shortfall: Fixed; events: Fixed; nonCore: Fixed; contentment: Fixed } {
  const province = rules.provinces.find((p) => p.key === key)!
  const here = state.provinces[key]!
  let buildings = 0
  for (const { building, staffing } of workingBuildings(state, rules, key)) {
    buildings += staffedEffects(
      effectsIn(state, rules, building, province),
      staffing,
    ).localStability
  }
  const owner = here.owner === null ? undefined : state.countries[here.owner]
  const contentment = owner
    ? contentmentPoints(rules, state, key, provinceMood(state, rules, key)) -
      (countryPoints ?? countryContentmentPoints(state, rules, here.owner!, owner.lastMonth))
    : 0
  return {
    buildings,
    shortfall: mul(rules.government.local.foodShortfall, here.shortfall),
    events: owner ? modifierTotal(owner, 'localStability', key) : 0,
    nonCore: isCore(state, key) ? 0 : rules.military.war.cores.localStability,
    contentment,
  }
}

/**
 * National + the province's local causes, clamped to 0-100; 0 on unowned land. `countryPoints` is its owner's
 * contentment, when the caller has it.
 */
export function localStability(
  state: GameState,
  rules: GameRules,
  key: string,
  countryPoints?: Fixed,
): Fixed {
  const owner = state.provinces[key]?.owner
  if (!owner) return 0
  const causes = localCauses(state, rules, key, countryPoints)
  return clamp(
    state.countries[owner]!.stability +
      causes.buildings +
      causes.shortfall +
      causes.events +
      causes.nonCore +
      causes.contentment,
  )
}

/** Every land province's local stability, from today's national stability. */
export function withLocalStability(state: GameState, rules: GameRules): GameState {
  const provinces: Record<string, ProvinceState> = { ...state.provinces }
  // Each country's contentment once, not once a province.
  const points = new Map<string, Fixed>()
  const pointsOf = (country: string) => {
    let p = points.get(country)
    if (p === undefined) {
      p = countryContentmentPoints(state, rules, country, state.countries[country]!.lastMonth)
      points.set(country, p)
    }
    return p
  }
  for (const p of rules.provinces) {
    const owner = provinces[p.key]!.owner
    provinces[p.key] = {
      ...provinces[p.key]!,
      stability: localStability(state, rules, p.key, owner ? pointsOf(owner) : undefined),
    }
  }
  return { ...state, provinces }
}

/**
 * The 1st's close of stability, after `closeMonth` (and on 1 January the harvest roll): each country moves
 * toward its target by up to the monthly step, takes the food push and on `newYear` the harvest push, then
 * every local stability follows. The record keeps what each step actually changed, so it adds up.
 */
export function closeStability(state: GameState, rules: GameRules, newYear: boolean): GameState {
  const { stability: rule } = rules.government
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    const country = countries[id]!
    const ledger = country.lastMonth
    const { target, causes } = stabilityTarget(state, rules, id, ledger)
    const before = country.stability
    const step = Math.min(rule.movePerMonth, Math.abs(target - before))
    const moved = target >= before ? step : -step
    let now = before + moved
    const push = (amount: Fixed): Fixed => {
      const after = clamp(now + amount)
      const applied = after - now
      now = after
      return applied
    }
    const harvest = push(newYear ? (rule.harvests[country.harvest] ?? 0) : 0)
    const events = push(ledger?.stabilityEvents ?? 0)
    countries[id] = {
      ...country,
      stability: now,
      lastStability: { before, target, causes, moved, harvest, events },
    }
  }
  return withLocalStability({ ...state, countries }, rules)
}

/** The chance of a revolt a month, 0..ONE: (threshold − local) x risk per point below the threshold. */
export function revoltRisk(rules: GameRules, local: Fixed): Fixed {
  const { threshold, riskPerPoint } = rules.government.revolt
  return local < threshold ? mul(threshold - local, riskPerPoint) : 0
}

/**
 * The 1st's revolts, after stability closes, owned provinces in map order: one in revolt recovers when its
 * local stability is at or above the threshold and neither an event's revolt, a great revolt nor its region's
 * meter (a regional band adding revolt risk) still holds it; one not in revolt rolls the game's dice against
 * its risk, its own below the threshold plus its region's meter's. Provinces with no risk draw no dice.
 */
export function rollRevolts(state: GameState, rules: GameRules): GameState {
  const { threshold } = rules.government.revolt
  let dice = state.dice
  let provinces: Record<string, ProvinceState> | null = null
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]!
    if (here.owner === null) continue
    const regional = provinceFactionBonus(state, rules, p.key, 'revolt.risk')
    let revolt = here.revolt
    if (revolt) {
      const held =
        inGreatRevolt(state, p.key) ||
        regional > 0 ||
        state.countries[here.owner]!.modifiers.some((m) => m.holdsRevolt && m.province === p.key)
      revolt = held || here.stability < threshold
    } else {
      const risk = revoltRisk(rules, here.stability) + regional
      if (risk > 0) {
        const [roll, next] = nextFloat(dice)
        dice = next
        revolt = roll * ONE < risk
      }
    }
    if (revolt === here.revolt) continue
    provinces ??= { ...state.provinces }
    provinces[p.key] = { ...here, revolt }
  }
  return { ...state, dice, provinces: provinces ?? state.provinces }
}
