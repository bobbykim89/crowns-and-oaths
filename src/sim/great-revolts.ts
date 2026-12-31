import { equipmentUpkeepOf, withUpkeepStock } from './equipment'
import { relationOf, withRelationChange } from './diplomacy'
import { recordColonyLost, recordGreatRevolt } from './records'
import {
  isColony,
  metersOf,
  regionalState,
  type GreatRevoltRules,
  type MeterState,
} from './faction-rules'
import { fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { armiesAtSea } from './landings'
import { freeArmyNumber, inBattle, maxMorale, REBELS, type Army } from './military'
import { monthsToDays } from './modifiers'
import { cedeProvince, newCapital } from './ownership'
import { raiseRebels } from './rebels'
import { foundDynasty, noteClaim, notify, type Notice } from './succession'
import { withLog, withNews } from './world-log'

// Great revolts: several of the player's provinces rising together under one cause. Beaten, it ends;
// unbeaten for its cause's wait, its provinces still risen break away together to a dormant country, which
// wakes as a normal country.

export interface GreatRevolt {
  cause: string
  country: string
  /** Its provinces still risen, in the order they rose. */
  provinces: readonly string[]
  /** The day it rose. */
  since: number
  /** The rising country's armies that were in a battle or at sea: a share of each defects once ashore and free. */
  waiting: readonly string[]
  /** An army of the country stood in its regions as its wait ended: it waits its cause's garrison wait. */
  garrisoned?: true
}

function causeOf(rules: GameRules, cause: string): GreatRevoltRules | undefined {
  return rules.factions.causes.find((c) => c.id === cause)
}

export function inGreatRevolt(state: GameState, province: string): boolean {
  return state.greatRevolts.some((r) => r.provinces.includes(province))
}

/** The day a great revolt breaks away if it is still unbeaten. */
export function breakawayDayOf(rules: GameRules, revolt: GreatRevolt): number {
  const cause = causeOf(rules, revolt.cause)
  const months = revolt.garrisoned
    ? (cause?.garrisonWaitMonths ?? cause?.waitMonths ?? 0)
    : (cause?.waitMonths ?? 0)
  return revolt.since + monthsToDays(rules, months)
}

/** Whether an army of `country` stands ashore in a province of one of `provinces`' regions, fighting or not. */
function garrisoned(
  state: GameState,
  rules: GameRules,
  country: string,
  provinces: readonly string[],
): boolean {
  const regionOf = new Map(rules.provinces.map((p) => [p.key, p.region]))
  const regions = new Set(provinces.map((p) => regionOf.get(p)))
  const atSea = armiesAtSea(state)
  return Object.values(state.military.armies).some(
    (a) => a.country === country && !atSea.has(a.id) && regions.has(regionOf.get(a.province)),
  )
}

/** Of `targets`, the nearest to `from` by steps between neighboring provinces; ties to the lower ID. */
function nearest(rules: GameRules, from: string, targets: readonly string[]): string {
  const sorted = [...targets].sort()
  const neighbors = new Map(rules.provinces.map((p) => [p.key, p.neighbors]))
  let ring = [from]
  const seen = new Set(ring)
  while (ring.length > 0) {
    const found = sorted.find((t) => ring.includes(t))
    if (found !== undefined) return found
    const next: string[] = []
    for (const key of ring) {
      for (const n of neighbors.get(key) ?? []) {
        if (seen.has(n)) continue
        seen.add(n)
        next.push(n)
      }
    }
    ring = next
  }
  return sorted[0]!
}

/**
 * The cause's share of `armyId`'s regiments, ⌊regiments ÷ defectOneIn⌋ of its own (never mercenaries),
 * last first, joining the rebels of the revolt's risen province nearest it.
 */
function defect(
  state: GameState,
  rules: GameRules,
  revolt: GreatRevolt,
  armyId: string,
): GameState {
  const army = state.military.armies[armyId]
  const cause = causeOf(rules, revolt.cause)
  if (!army || !cause || cause.defectOneIn <= 0 || revolt.provinces.length === 0) return state
  const own = army.regiments.filter((r) => r.mercenary === null)
  const count = Math.min(own.length, Math.floor(army.regiments.length / cause.defectOneIn))
  if (count === 0) return state
  const leaving = new Set(own.slice(own.length - count).map((r) => r.id))
  const to = nearest(rules, army.province, revolt.provinces)
  const rebels = Object.values(state.military.armies).find(
    (a) => a.country === REBELS && a.province === to,
  )
  if (!rebels) return state
  const armies = { ...state.military.armies }
  const kept = army.regiments.filter((r) => !leaving.has(r.id))
  if (kept.length === 0) delete armies[army.id]
  else armies[army.id] = { ...army, regiments: kept }
  const joined: Army = {
    ...rebels,
    regiments: [...rebels.regiments, ...army.regiments.filter((r) => leaving.has(r.id))],
  }
  armies[rebels.id] = { ...joined, morale: Math.min(rebels.morale, maxMorale(rules, joined)) }
  return { ...state, military: { ...state.military, armies } }
}

/** Whether `armyId` can't defect today: in a battle or at sea. */
function busy(state: GameState, armyId: string, atSea: ReadonlySet<string>): boolean {
  return inBattle(state, armyId) || atSea.has(armyId)
}

/** The rebel regiments standing in `provinces`. */
function rebelRegiments(state: GameState, provinces: readonly string[]): number {
  let n = 0
  for (const a of Object.values(state.military.armies)) {
    if (a.country === REBELS && provinces.includes(a.province)) n += a.regiments.length
  }
  return n
}

/**
 * `country`'s `provinces` (its own, in no other great revolt) rise together for `cause`: each goes into
 * revolt and raises its rebels at once; a cause with defectors takes its share of each of the country's
 * armies (an army in a battle or at sea when it's free); the player hears it. A cause already risen in the
 * country, or no province left to rise, changes nothing.
 */
export function startGreatRevolt(
  state: GameState,
  rules: GameRules,
  country: string,
  cause: string,
  provinces: readonly string[],
): GameState {
  const rule = causeOf(rules, cause)
  if (!rule) return state
  if (state.greatRevolts.some((r) => r.cause === cause && r.country === country)) return state
  const rising = provinces.filter(
    (p) => state.provinces[p]?.owner === country && !inGreatRevolt(state, p),
  )
  if (rising.length === 0) return state
  let s = recordGreatRevolt(state, country, 'faced')
  for (const p of rising) {
    s = { ...s, provinces: { ...s.provinces, [p]: { ...s.provinces[p]!, revolt: true } } }
    ;[s] = raiseRebels(s, rules, p)
  }
  const atSea = armiesAtSea(s)
  const armies = Object.values(s.military.armies).filter((a) => a.country === country)
  let revolt: GreatRevolt = { cause, country, provinces: rising, since: s.day, waiting: [] }
  const waiting: string[] = []
  for (const army of armies) {
    if (rule.defectOneIn <= 0) break
    if (busy(s, army.id, atSea)) waiting.push(army.id)
    else s = defect(s, rules, revolt, army.id)
  }
  revolt = { ...revolt, waiting }
  s = { ...s, greatRevolts: [...s.greatRevolts, revolt] }
  return revoltNews(s, rules, 'rose', {
    notice: 'greatRevoltRose',
    country,
    cause,
    provinces: rising,
    regiments: rebelRegiments(s, rising),
    months: rule.waitMonths,
  })
}

/**
 * A great revolt's news at `stage`: the player's own is logged and told as `notice`; anyone else's goes into
 * the world log, told to the player when it touches them (the country, or the one its land would go to).
 */
function revoltNews(
  state: GameState,
  rules: GameRules,
  stage: 'rose' | 'beaten' | 'brokeAway',
  notice: Extract<Notice, { country: string; cause: string }>,
): GameState {
  const { country, cause } = notice
  const entry = { kind: 'greatRevolt', country, cause, stage } as const
  if (country === state.player) return notify(withLog(state, rules, entry), notice)
  const to = rules.factions.causes.find((c) => c.id === cause)?.to ?? null
  return withNews(state, rules, entry, to === null ? [country] : [country, to])
}

/**
 * The cause's meter set to its reset value, its lean gone; a regional meter's only in its region (where it
 * still has one), its value following the lowest and its lean kept.
 */
function resetMeter(
  state: GameState,
  rules: GameRules,
  country: string,
  cause: GreatRevoltRules,
): GameState {
  const reset = cause.reset
  const here = state.factions[country]
  const current = reset ? here?.meters[reset.meter] : undefined
  if (!reset || !here || !current) return state
  let next: MeterState = { value: reset.value, lean: null }
  if (reset.region !== undefined) {
    const m = metersOf(rules, country).find((x) => x.id === reset.meter)
    if (!m || current.regions?.[reset.region] === undefined) return state
    next = regionalState(m, { ...current.regions, [reset.region]: reset.value }, current.lean)
  }
  return {
    ...state,
    factions: {
      ...state.factions,
      [country]: { ...here, meters: { ...here.meters, [reset.meter]: next } },
    },
  }
}

/**
 * Each great revolt's day: its provinces no longer risen leave it (their rebels were beaten); its waiting
 * armies free today defect; none left, it is beaten; its cause's wait over and none of its rebels in a
 * battle, its provinces break away together. Beaten or broken away, its cause's meter resets and the player
 * hears it.
 */
export function greatRevoltDay(state: GameState, rules: GameRules): GameState {
  if (state.greatRevolts.length === 0) return state
  let s = state
  const kept: GreatRevolt[] = []
  for (const before of state.greatRevolts) {
    const cause = causeOf(rules, before.cause)
    const provinces = before.provinces.filter((p) => {
      const here = s.provinces[p]
      return here?.revolt === true && here.owner === before.country
    })
    if (!cause || provinces.length === 0) {
      if (cause) s = resetMeter(s, rules, before.country, cause)
      // Survived when it still holds the land; a revolt ended by ceding it all away was not beaten.
      if (before.provinces.some((p) => s.provinces[p]?.owner === before.country)) {
        s = recordGreatRevolt(s, before.country, 'survived')
      }
      s = revoltNews(s, rules, 'beaten', {
        notice: 'greatRevoltBeaten',
        country: before.country,
        cause: before.cause,
      })
      continue
    }
    let revolt: GreatRevolt = { ...before, provinces }
    const atSea = armiesAtSea(s)
    const waiting: string[] = []
    for (const id of revolt.waiting) {
      if (!s.military.armies[id]) continue
      if (busy(s, id, atSea)) waiting.push(id)
      else s = defect(s, rules, revolt, id)
    }
    revolt = { ...revolt, waiting }
    // Its wait over with an army of the country standing in its regions: it waits the garrison wait.
    if (
      !revolt.garrisoned &&
      cause.garrisonWaitMonths !== null &&
      s.day >= breakawayDayOf(rules, revolt) &&
      garrisoned(s, rules, revolt.country, provinces)
    ) {
      revolt = { ...revolt, garrisoned: true }
    }
    const fighting = Object.values(s.military.armies).some(
      (a) => a.country === REBELS && provinces.includes(a.province) && inBattle(s, a.id),
    )
    if (s.day < breakawayDayOf(rules, revolt) || fighting) {
      kept.push(revolt)
      continue
    }
    s = breakAway(s, rules, revolt, cause)
  }
  return { ...s, greatRevolts: kept }
}

/** `revolt`'s provinces gone to its cause's country (waking it), or unowned with their rebels gone. */
function breakAway(
  state: GameState,
  rules: GameRules,
  revolt: GreatRevolt,
  cause: GreatRevoltRules,
): GameState {
  let s = state
  // The cede clears the colony flag: the colonies among them are counted first.
  for (const p of revolt.provinces) {
    if (s.provinces[p]?.owner === revolt.country && isColony(s, rules, p)) {
      s = recordColonyLost(s, revolt.country)
    }
  }
  if (cause.to === null) {
    for (const p of revolt.provinces) s = cedeProvince(s, rules, p, null)
    const armies = Object.fromEntries(
      Object.entries(s.military.armies).filter(
        ([, a]) => !(a.country === REBELS && revolt.provinces.includes(a.province)),
      ),
    )
    s = { ...s, military: { ...s.military, armies } }
  } else {
    s = wake(s, rules, cause.to, revolt.provinces, revolt.country)
  }
  s = resetMeter(s, rules, revolt.country, cause)
  return revoltNews(s, rules, 'brokeAway', {
    notice: 'greatRevoltBrokeAway',
    country: revolt.country,
    cause: revolt.cause,
    provinces: revolt.provinces,
    to: cause.to,
  })
}

/**
 * `country` takes `provinces` from `from`: the rebels in them become its armies, it gets a capital if it
 * holds none and a ruler if it has no family, its relationship with `from` is exactly 20, and `from` gains a
 * claim on it for the claims' years.
 */
export function wake(
  state: GameState,
  rules: GameRules,
  country: string,
  provinces: readonly string[],
  from: string,
): GameState {
  let s = state
  for (const p of provinces) s = cedeProvince(s, rules, p, country)
  // A second revolt can join a country already awake: the armies it has got their stock when they joined.
  const already = equipmentUpkeepOf(s, rules, country)
  for (const army of Object.values(s.military.armies)) {
    if (army.country !== REBELS || !provinces.includes(army.province)) continue
    const joined: Army = { ...army, country, number: freeArmyNumber(s, country) }
    delete joined.rose
    s = { ...s, military: { ...s.military, armies: { ...s.military.armies, [army.id]: joined } } }
  }
  // Months of the equipment upkeep of the armies it wakes with, as a country starts with.
  s = withUpkeepStock(s, rules, country, already)
  const here = s.countries[country]
  if (here && (here.capital === null || s.provinces[here.capital]?.owner !== country)) {
    const capital = newCapital(s, rules, country)
    s = { ...s, countries: { ...s.countries, [country]: { ...here, capital } } }
  }
  s = foundDynasty(s, rules, country)
  s = withRelationChange(s, from, country, fixed(20) - relationOf(s, from, country))
  const until = s.day + monthsToDays(rules, rules.military.war.claims.years * 12)
  const claims = [
    ...s.war.claims.filter((c) => !(c.country === from && c.on === country)),
    { country: from, on: country, until },
  ]
  return noteClaim({ ...s, war: { ...s.war, claims } }, from, country, 'gained')
}
