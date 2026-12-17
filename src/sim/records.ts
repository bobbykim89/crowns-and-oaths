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
  longestReign: { given: string; regnal: number; days: number } | null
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
    records[id] = {
      ...empty,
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
  old: { given: string; regnal: number } | null,
): GameState {
  return withRecord(state, country, (r) => {
    const days = state.day - r.reignStart
    const longer =
      old !== null && (r.longestReign === null || days > r.longestReign.days)
        ? { given: old.given, regnal: old.regnal, days }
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
