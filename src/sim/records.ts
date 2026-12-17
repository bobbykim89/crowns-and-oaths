import type { Sex } from './dynasty-rules'
import type { Ledger } from './economy-state'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { REBELS } from './military'
import { PIRATES } from './navy'

/**
 * A country's campaign record, kept from the start for every country, AI or not: what the end-of-campaign
 * summary reports. Counted by the rules as things happen; nothing here is rebuilt from the world log.
 */
export interface CountryRecord {
  /** Every ruler who reigned, the first included. */
  rulers: number
  /** The day the current ruler took the throne (the start day for the first). */
  reignStart: number
  /** The longest finished reign: its ruler and its days; null until a reign ends. */
  longestReign: { given: string; regnal: number; sex: Sex; days: number } | null
  wars: { fought: number; won: number; lost: number; drawn: number }
  /** Provinces gained and lost by any means, and the most held at once, with the day. */
  provinces: { gained: number; lost: number; most: number; mostDay: number }
  /** Colonies taken by rebels or a great revolt (not those ceded at a peace). */
  coloniesBrokeAway: number
  /** Soldiers lost in land battles, enemies killed there, and soldiers lost outside battle. */
  soldiers: { lostInBattle: Fixed; killed: Fixed; lostOutside: Fixed }
  /** Land battles won and lost, and the largest won by the enemy's soldiers at its start. */
  battles: { won: number; lost: number; largestWon: Fixed }
  /** Warships lost, enemy warships sunk, and cargo ships pirates sank. */
  ships: { lost: number; sunk: number; cargoLost: number }
  /** Pirate fleets beaten at sea and pirate landings repelled. */
  piracyStopped: number
  /** People lost to pirate landings. */
  takenByPirates: number
  /** Gold taken by others' raiders. */
  plunderedByRaiders: Fixed
  /** People lost to plague, spreads included. */
  plague: number
  /** Gold earned: each month's gold lines above 0. */
  goldEarned: Fixed
  /** The most regiments at once, and the day. */
  largestArmy: { regiments: number; day: number }
  daysAtWar: number
  coloniesFounded: number
  greatRevolts: { faced: number; survived: number }
  /** Provinces and people on the start day; the first month's gold income once it closes. */
  start: { provinces: number; population: number; income: Fixed | null }
}

/** A record with nothing counted yet, starting on `day`. */
export function emptyRecord(day: number): CountryRecord {
  return {
    rulers: 0,
    reignStart: day,
    longestReign: null,
    wars: { fought: 0, won: 0, lost: 0, drawn: 0 },
    provinces: { gained: 0, lost: 0, most: 0, mostDay: day },
    coloniesBrokeAway: 0,
    soldiers: { lostInBattle: 0, killed: 0, lostOutside: 0 },
    battles: { won: 0, lost: 0, largestWon: 0 },
    ships: { lost: 0, sunk: 0, cargoLost: 0 },
    piracyStopped: 0,
    takenByPirates: 0,
    plunderedByRaiders: 0,
    plague: 0,
    goldEarned: 0,
    largestArmy: { regiments: 0, day },
    daysAtWar: 0,
    coloniesFounded: 0,
    greatRevolts: { faced: 0, survived: 0 },
    start: { provinces: 0, population: 0, income: null },
  }
}

/** `country`'s record edited; pirates, rebels and unknown countries keep none. */
export function withRecord(
  state: GameState,
  country: string | null,
  edit: (record: CountryRecord) => CountryRecord,
): GameState {
  if (country === null || country === PIRATES || country === REBELS) return state
  const record = state.records[country]
  if (!record) return state
  return { ...state, records: { ...state.records, [country]: edit(record) } }
}

/** `edit` applied to each of `countries`' records. */
export function withRecords(
  state: GameState,
  countries: readonly string[],
  edit: (record: CountryRecord) => CountryRecord,
): GameState {
  return countries.reduce((s, c) => withRecord(s, c, edit), state)
}

/** Every country's record on the start day: its provinces, people and first ruler. */
export function startingRecords(
  state: GameState,
  rules: GameRules,
): Readonly<Record<string, CountryRecord>> {
  const records: Record<string, CountryRecord> = {}
  for (const id of rules.countries) {
    const owned = Object.values(state.provinces).filter((p) => p.owner === id)
    const provinces = owned.length
    const population = owned.reduce((sum, p) => sum + p.population, 0)
    const empty = emptyRecord(state.day)
    const regiments = Object.values(state.military.armies)
      .filter((a) => a.country === id)
      .reduce((sum, a) => sum + a.regiments.length, 0)
    records[id] = {
      ...empty,
      largestArmy: { regiments, day: state.day },
      rulers: state.countries[id]?.dynasty ? 1 : 0,
      provinces: { ...empty.provinces, most: provinces },
      start: { provinces, population, income: null },
    }
  }
  return records
}

/** How many provinces `country` owns. */
function provincesOf(state: GameState, country: string): number {
  return Object.values(state.provinces).filter((p) => p.owner === country).length
}

/** A province passed from `from` to `to`: gained, lost, and the most held. */
export function recordCede(state: GameState, from: string | null, to: string | null): GameState {
  const s = withRecord(state, from, (r) => ({
    ...r,
    provinces: { ...r.provinces, lost: r.provinces.lost + 1 },
  }))
  if (to === null) return s
  const held = provincesOf(s, to)
  return withRecord(s, to, (r) => ({
    ...r,
    provinces: {
      ...r.provinces,
      gained: r.provinces.gained + 1,
      ...(held > r.provinces.most ? { most: held, mostDay: s.day } : {}),
    },
  }))
}

/** A new ruler crowned in `country` today, ending `old`'s reign (null: the country had none). */
export function recordCrowned(
  state: GameState,
  country: string,
  old: { given: string; regnal: number; sex: Sex } | null,
): GameState {
  return withRecord(state, country, (r) => {
    const days = state.day - r.reignStart
    const longer =
      old !== null && (r.longestReign === null || days > r.longestReign.days)
        ? { given: old.given, regnal: old.regnal, sex: old.sex, days }
        : r.longestReign
    return { ...r, rulers: r.rulers + 1, reignStart: state.day, longestReign: longer }
  })
}

/** How a war ended for each of `countries`. */
export function recordWarEnd(
  state: GameState,
  countries: readonly string[],
  how: 'won' | 'lost' | 'drawn',
): GameState {
  return withRecords(state, countries, (r) => ({
    ...r,
    wars: { ...r.wars, [how]: r.wars[how] + 1 },
  }))
}

/** Each of `countries` in one more war. */
export function recordWarFought(state: GameState, countries: readonly string[]): GameState {
  return withRecords(state, countries, (r) => ({
    ...r,
    wars: { ...r.wars, fought: r.wars.fought + 1 },
  }))
}

/** One more of `country`'s colonies taken by rebels or a great revolt. */
export function recordColonyLost(state: GameState, country: string): GameState {
  return withRecord(state, country, (r) => ({ ...r, coloniesBrokeAway: r.coloniesBrokeAway + 1 }))
}

/** Amounts by country: soldiers for a land battle, ships for a sea battle. */
export type ByCountry = ReadonlyMap<string, number>

/** One side of a fight: each country's strength that morning, and what each lost. */
export interface FightSide {
  strength: ByCountry
  lost: ByCountry
}

const sum = (m: ByCountry) => [...m.values()].reduce((a, b) => a + b, 0)

/**
 * `total` split by `weights`, in whole units, the remainders going to the largest fractions (ties in map order),
 * so the parts add up to `total` exactly.
 */
export function splitWhole(total: number, weights: ByCountry): Map<string, number> {
  const all = sum(weights)
  const parts = new Map<string, number>()
  if (all <= 0 || total <= 0) return parts
  const exact = [...weights].map(([c, w]) => [c, (total * w) / all] as const)
  let left = total
  for (const [c, x] of exact) {
    parts.set(c, Math.floor(x))
    left -= Math.floor(x)
  }
  const byFraction = [...exact].sort((a, b) => b[1] - Math.floor(b[1]) - (a[1] - Math.floor(a[1])))
  for (let i = 0; i < left; i++) {
    const c = byFraction[i % byFraction.length]![0]
    parts.set(c, parts.get(c)! + 1)
  }
  return parts
}

/**
 * A day of fighting: each country's own losses, and the other side's losses credited to each country by its
 * share of its side's strength. On land the amounts are soldiers (Fixed), at sea whole ships.
 */
export function recordFight(
  state: GameState,
  kind: 'land' | 'sea',
  sides: readonly [FightSide, FightSide],
): GameState {
  let s = state
  for (const [i, side] of sides.entries()) {
    const enemyLost = sum(sides[1 - i]!.lost)
    const credit = splitWhole(enemyLost, side.strength)
    for (const [c, lost] of side.lost) {
      if (lost === 0) continue
      s = withRecord(s, c, (r) =>
        kind === 'land'
          ? { ...r, soldiers: { ...r.soldiers, lostInBattle: r.soldiers.lostInBattle + lost } }
          : { ...r, ships: { ...r.ships, lost: r.ships.lost + lost } },
      )
    }
    for (const [c, killed] of credit) {
      if (killed === 0) continue
      s = withRecord(s, c, (r) =>
        kind === 'land'
          ? { ...r, soldiers: { ...r.soldiers, killed: r.soldiers.killed + killed } }
          : { ...r, ships: { ...r.ships, sunk: r.ships.sunk + killed } },
      )
    }
  }
  return s
}

/** A land battle over: won by each of `winners`, lost by each of `losers`; `size` is the losers' start. */
export function recordBattleEnd(
  state: GameState,
  winners: readonly string[],
  losers: readonly string[],
  size: number,
): GameState {
  const s = withRecords(state, [...new Set(winners)], (r) => ({
    ...r,
    battles: {
      ...r.battles,
      won: r.battles.won + 1,
      largestWon: Math.max(r.battles.largestWon, size),
    },
  }))
  return withRecords(s, [...new Set(losers)], (r) => ({
    ...r,
    battles: { ...r.battles, lost: r.battles.lost + 1 },
  }))
}

/** Soldiers `country` lost outside battle: attrition, or drowned with their transports. */
export function recordLostOutside(state: GameState, country: string, soldiers: number): GameState {
  if (soldiers <= 0) return state
  return withRecord(state, country, (r) => ({
    ...r,
    soldiers: { ...r.soldiers, lostOutside: r.soldiers.lostOutside + soldiers },
  }))
}

/** A number field of `country`'s record raised by `amount`. */
export function recordAdd(
  state: GameState,
  country: string | null,
  field:
    | 'piracyStopped'
    | 'takenByPirates'
    | 'plunderedByRaiders'
    | 'plague'
    | 'coloniesFounded'
    | 'cargoLost',
  amount = 1,
): GameState {
  if (amount <= 0) return state
  return withRecord(state, country, (r) =>
    field === 'cargoLost'
      ? { ...r, ships: { ...r.ships, cargoLost: r.ships.cargoLost + amount } }
      : { ...r, [field]: r[field] + amount },
  )
}

/** A great revolt risen against `country`, or beaten by it. */
export function recordGreatRevolt(
  state: GameState,
  country: string,
  stage: 'faced' | 'survived',
): GameState {
  return withRecord(state, country, (r) => ({
    ...r,
    greatRevolts: { ...r.greatRevolts, [stage]: r.greatRevolts[stage] + 1 },
  }))
}

/** A month's gold income: what its income lines received, before any payment (`Ledger.goldIn`). */
export function goldIncome(ledger: Ledger): Fixed {
  return ledger.goldIn
}

/** The gold `country` has earned so far: its closed months' income and the unfinished month's. */
export function goldEarnedSoFar(state: GameState, country: string): Fixed {
  const month = state.countries[country]?.month
  return (state.records[country]?.goldEarned ?? 0) + (month ? goldIncome(month) : 0)
}

/** `country`'s month closed with `ledger`: its income is earned, and the first month's is the start income. */
export function recordMonth(state: GameState, country: string, ledger: Ledger): GameState {
  const income = goldIncome(ledger)
  return withRecord(state, country, (r) => ({
    ...r,
    goldEarned: r.goldEarned + income,
    start: r.start.income === null ? { ...r.start, income } : r.start,
  }))
}

/** `country`'s largest army raised to the regiments it has now, when that is more. */
export function recordLargestArmy(state: GameState, country: string): GameState {
  const record = state.records[country]
  if (!record) return state
  const now = Object.values(state.military.armies)
    .filter((a) => a.country === country)
    .reduce((sum, a) => sum + a.regiments.length, 0)
  if (now <= record.largestArmy.regiments) return state
  return withRecord(state, country, (r) => ({
    ...r,
    largestArmy: { regiments: now, day: state.day },
  }))
}

/** The day's end for every record: a day at war for each country fighting, and the largest army raised. */
export function recordsDay(state: GameState, rules: GameRules): GameState {
  const regiments = new Map<string, number>()
  for (const army of Object.values(state.military.armies)) {
    regiments.set(army.country, (regiments.get(army.country) ?? 0) + army.regiments.length)
  }
  const fighting = new Set<string>()
  for (const war of state.war.wars) {
    for (const id of [...war.sides.attackers, ...war.sides.defenders]) fighting.add(id)
  }
  const records = { ...state.records }
  for (const id of rules.countries) {
    const record = records[id]
    if (!record) continue
    const now = regiments.get(id) ?? 0
    const atWar = fighting.has(id)
    if (!atWar && now <= record.largestArmy.regiments) continue
    records[id] = {
      ...record,
      daysAtWar: record.daysAtWar + (atWar ? 1 : 0),
      largestArmy:
        now > record.largestArmy.regiments
          ? { regiments: now, day: state.day }
          : record.largestArmy,
    }
  }
  return { ...state, records }
}
