import { withUpkeepStock } from './equipment'
import { emigrationYear } from './emigration'
import { fromDayNumber, toDayNumber, type Calendar, type GameDate } from './calendar'
import type { AdvisorRules } from './advisor-rules'
import type { DifficultyRules } from './difficulty'
import { recordsDay, startingRecords, type CountryRecord } from './records'
import { CAMPAIGN_START, campaignDay, type CampaignState } from './campaign'
import type { Decision, EventRules } from './event-rules'
import { startingDiplomacy, type DiplomacyState } from './diplomacy'
import { diplomacyDay } from './diplomacy-day'
import type { DiplomacyRules, StartRelations } from './diplomacy-rules'
import type { DynastyRules, StartDynasty } from './dynasty-rules'
import { startingTrade, type TradeState } from './trade'
import { closeTrade, tradeDay } from './trade-day'
import type { TradeRules } from './trade-rules'
import type { MilitaryRules } from './military-rules'
import {
  noCargo,
  type CargoFleet,
  type NavyRules,
  type SeaZoneRules,
  type ShipType,
} from './navy-rules'
import type { ResearchRules } from './research-rules'
import { startingFactions, type FactionRules, type FactionState } from './faction-rules'
import type { HeritagesRules } from './heritage-rules'
import type { GreatRevolt } from './great-revolts'
import { startingResearch, type ResearchState } from './research'
import { emptyMilitary, freeArmyNumber, maxMorale, type Army, type MilitaryState } from './military'
import { militaryDay } from './military-day'
import { rollAdmirals } from './admirals'
import { emptyNavy, hasBuilding, withStandingFleets, type NavyState } from './navy'
import { navyDay } from './navy-day'
import { researchDay } from './research-day'
import { rollCommanders } from './commanders'
import { rollCandidates } from './advisors'
import { closeRaids, metersMonth } from './meters'
import { coalitionDay } from './kush-coalition'
import { seedDice, type DiceState } from './dice'
import { withDynasties } from './dynasty'
import { dynastyDay } from './dynasty-day'
import { advanceConstruction } from './construction'
import { hireMonth } from './classes'
import { runEconomyDay } from './economy-day'
import { rollEvents, scheduleYearly, yearlyDay } from './event-firing'
import { rollTemperaments } from './ai-factions'
import { tasksDay } from './tasks'
import type {
  BuildingRules,
  ConstructionRules,
  EconomyRules,
  InfrastructureRules,
  LuxuryRules,
  ProvinceRules,
} from './economy-rules'
import {
  startingCountries,
  startingProvinces,
  type CountryState,
  type ProvinceState,
} from './economy-state'
import { fixed, type Fixed } from './fixed'
import type { GovernmentRules } from './government-rules'
import { withManpower } from './manpower'
import type { LogEntry, WorldRules } from './world-log'
import { aiDay } from './ai'
import type { AiRules } from './ai-rules'
import { expireModifiers } from './modifiers'
import { coresDay, ownedBy } from './ownership'
import { emptyWar, warDay, type WarState } from './war'
import { endWarsWithoutLand, payReparations } from './peace'
import { payMarkets } from './markets'
import { closeMonth, rollHarvests } from './month'
import { supportMonth } from './war-support'
import { closeStability, rollRevolts, stabilityTarget, withLocalStability } from './stability'
import type { ChronicleEntry } from './succession'
import { colonizationDay, type ColonySite } from './colonization'
import { integrationDay } from './integration'

/** The game data the rules need. Passed in, never imported, so tests can hand in small rules. */
export interface GameRules {
  calendar: Calendar
  startDate: GameDate
  difficulty: DifficultyRules
  /** Land provinces only, in map order. Sea zones and wasteland take no part in the economy. */
  provinces: readonly ProvinceRules[]
  /** Every sea zone, in map order. */
  seas: readonly SeaZoneRules[]
  /** Country IDs in file order: the order countries are processed in. */
  countries: readonly string[]
  /** Farming modifier of each terrain and feature, as a ratio: hills -15% is -150_000. */
  farming: Readonly<Record<string, Fixed>>
  economy: EconomyRules
  buildings: readonly BuildingRules[]
  infrastructure: InfrastructureRules
  construction: ConstructionRules
  government: GovernmentRules
  advisors: AdvisorRules
  events: EventRules
  decisions: readonly Decision[]
  dynasty: DynastyRules
  diplomacy: DiplomacyRules
  trade: TradeRules
  luxuries: LuxuryRules
  military: MilitaryRules
  navy: NavyRules
  research: ResearchRules
  factions: FactionRules
  /** Each country's heritage. */
  heritage: HeritagesRules
  world: WorldRules
  ai: AiRules
  /** The scenario's starting provinces. Infrastructure absent from the list is 1. */
  start: {
    /** Each owned land province's owner; land absent from it is unowned. */
    owners: Readonly<Record<string, string>>
    /** Each country's capital province. */
    capitals: Readonly<Record<string, string>>
    population: Readonly<Record<string, number>>
    /** Each region's share of slaves among the people of its provinces whose owners keep slaves. */
    slaves: Readonly<Record<string, Fixed>>
    infrastructure: Readonly<Record<string, number>>
    buildings: Readonly<Record<string, readonly string[]>>
    /** Each ruled country's starting family. */
    dynasties: Readonly<Record<string, StartDynasty>>
    /** Every pair's starting relationship and attitude, and the Federation. */
    relations: StartRelations
    /** The standing armies: each a country's regiments (unit ID → count) in one of its provinces. */
    armies: readonly {
      country: string
      province: string
      regiments: Readonly<Record<string, number>>
    }[]
    /** The standing fleets: each a country's ships by type, home at one of its ports. */
    fleets: readonly {
      country: string
      port: string
      ships: Readonly<Record<ShipType, number>>
    }[]
    /** Historical claims: a country's claim on another's land in a region, held while it holds that land. */
    claims: readonly { country: string; on: string; region: string }[]
    /** Each country's finished research projects; a country absent has none. */
    research: Readonly<Record<string, readonly string[]>>
    /** The sea zones linking Leon to its colonies: its dominance over them feeds the bond. */
    colonialLanes: readonly string[]
  }
}

/** Everything about a game in progress, as plain data: it can be copied, compared and saved. */
export interface GameState {
  /** Today, as days since 1 January of year 1. */
  day: number
  dice: DiceState
  /** Every land province, by its text ID. */
  provinces: Readonly<Record<string, ProvinceState>>
  /** Every country, by its ID. */
  countries: Readonly<Record<string, CountryState>>
  /** The country whose events wait for an answer; null when every country takes the defaults. */
  player: string | null
  /** Coronations and elections that didn't pop up for the player, newest first. */
  chronicle: readonly ChronicleEntry[]
  /** Every pair's relationship, the treaties and the improve and damage actions running. */
  diplomacy: DiplomacyState
  /** Every country's trade routes. */
  trade: TradeState
  /** Armies, regiments in training and commanders. */
  military: MilitaryState
  /** Fleets, ship orders, refits, merchant fleets, admirals and naval battles. */
  navy: NavyState
  /** Claims, the claims being justified, the wars, the truces, and the peace terms still running. */
  war: WarState
  /** Every country's research. */
  research: ResearchState
  /** Every country's meters; only the player's move. */
  factions: Readonly<Record<string, FactionState>>
  /** The great revolts risen, in the order they rose. */
  greatRevolts: readonly GreatRevolt[]
  /** The colonies in the making, by province. */
  colonization: Readonly<Record<string, ColonySite>>
  /** What happened between countries, newest last. */
  log: readonly LogEntry[]
  /** Whether the AI plays the other countries (off in most tests). */
  ai: boolean
  /** The difficulty level's ID: it changes the player's production, and is fixed for the whole game. */
  difficulty: string
  /** Every country's campaign record, from the start day. */
  records: Readonly<Record<string, CountryRecord>>
  /** Whether the player's realm has fallen, and where the year-500 question stands. */
  campaign: CampaignState
}

/**
 * A game on the scenario's start date, with its first year's harvest rolled, played as `player`, the
 * player's yearly events scheduled for the rest of the year.
 */
export function newGame(
  rules: GameRules,
  seed: number,
  player: string | null = null,
  { ai = false, difficulty = rules.difficulty.default }: { ai?: boolean; difficulty?: string } = {},
): GameState {
  const provinces = startingProvinces(rules)
  const state: GameState = {
    day: toDayNumber(rules.calendar, rules.startDate),
    dice: seedDice(seed),
    provinces,
    countries: startingCountries({ provinces }, rules),
    player,
    chronicle: [],
    diplomacy: startingDiplomacy(rules, toDayNumber(rules.calendar, rules.startDate)),
    trade: startingTrade(),
    military: emptyMilitary(),
    navy: emptyNavy(),
    war: emptyWar(),
    research: startingResearch(rules),
    factions: startingFactions(rules),
    greatRevolts: [],
    colonization: {},
    log: [],
    ai,
    difficulty,
    records: {},
    campaign: CAMPAIGN_START,
  }
  const rolled = withDynasties(rollCandidates(rollHarvests(state, rules), rules), rules)
  // Every country starts at its target, and each owned province at its local stability.
  const countries = { ...rolled.countries }
  for (const id of rules.countries) {
    const target = stabilityTarget(rolled, rules, id, null).target
    countries[id] = { ...countries[id]!, stability: target }
  }
  const manned = withManpower(withLocalStability({ ...rolled, countries }, rules), rules)
  // Every manpower pool starts full.
  const full = { ...manned.countries }
  for (const id of rules.countries) {
    full[id] = { ...full[id]!, manpowerPool: fixed(full[id]!.manpower) }
  }
  // Every country starts with months of its standing armies' equipment upkeep.
  const armed = rules.countries.reduce(
    (s, id) => withUpkeepStock(s, rules, id),
    withStandingArmies({ ...manned, countries: full }, rules),
  )
  const commanders = rollCommanders(
    withStandingFleets(withStartingCargo(armed, rules), rules),
    rules,
  )
  const started = rollTemperaments(rollAdmirals(commanders, rules), rules, seed)
  const recorded = { ...started, records: startingRecords(started, rules) }
  return scheduleYearly(recorded, rules, recorded.day + 1)
}

/** Every country with a trading port starts with the navy's starting cargo ships. */
function withStartingCargo(state: GameState, rules: GameRules): GameState {
  const merchant: Record<string, CargoFleet> = {}
  for (const country of rules.countries) {
    const ported = ownedBy(state, rules, country).some((p) =>
      hasBuilding(state, rules, p.key, 'port'),
    )
    if (ported) merchant[country] = { ...noCargo(), ...rules.navy.startingCargo }
  }
  return { ...state, navy: { ...state.navy, merchant } }
}

/** The scenario's standing armies, numbered from 1 in each country, at full strength and morale. */
function withStandingArmies(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const start of rules.start.armies) {
    let nextId = s.military.nextId
    const base: Army = {
      id: `army-${nextId++}`,
      country: start.country,
      number: freeArmyNumber(s, start.country),
      province: start.province,
      regiments: Object.entries(start.regiments).flatMap(([unit, count]) =>
        Array.from({ length: count }, () => ({
          id: `regiment-${nextId++}`,
          unit,
          soldiers: rules.military.regimentSize,
          mercenary: null,
        })),
      ),
      commander: null,
      morale: 0,
      path: [],
      progress: 0,
      retreating: false,
    }
    const army = { ...base, morale: maxMorale(rules, base) }
    s = {
      ...s,
      military: { ...s.military, armies: { ...s.military.armies, [army.id]: army }, nextId },
    }
  }
  return s
}

/**
 * The game one day later: the day's economy runs, then trade (after production and eating, with the
 * day's luxuries), then construction (at that day's workshop share), then the military, the navy and the
 * player's research, then the date moves. On a 1st the month closes and trade's month with it, then on
 * 1 January the harvests and advisor candidates roll, then timed modifiers end and cores form, then the
 * player's meters move, then stability closes, then revolts roll, then manpower follows and its pool
 * refills, then on 1 January the player's commander candidates roll and its yearly events are scheduled.
 * Then, every day, the royal families are born and die, then diplomacy runs, and last, the player's yearly
 * events due today fire and events roll. The player's tasks are checked after the military. At the day's end
 * the records count it, and then the campaign checks for a fallen realm and the year 500. Never changes
 * `state`.
 */
export function advanceDay(state: GameState, rules: GameRules): GameState {
  return campaignDay(recordsDay(dayOf(state, rules), rules), rules)
}

/** The day's work, before the records and the campaign look at its end. */
function dayOf(state: GameState, rules: GameRules): GameState {
  const worked = researchDay(
    navyDay(
      tasksDay(
        militaryDay(
          advanceConstruction(tradeDay(runEconomyDay(state, rules), rules), rules),
          rules,
        ),
        rules,
      ),
      rules,
    ),
    rules,
  )
  // Sites finish on their day, like the day's construction.
  let next: GameState = integrationDay(
    colonizationDay({ ...worked, day: state.day + 1 }, rules),
    rules,
  )
  const date = fromDayNumber(rules.calendar, next.day)
  const events = (s: GameState) => rollEvents(yearlyDay(s, rules), rules)
  if (date.day !== 1) {
    return events(aiDay(warDay(diplomacyDay(dynastyDay(next, rules), rules), rules), rules))
  }
  const newYear = date.month === 1
  next = closeTrade(closeMonth(payMarkets(payReparations(next, rules), rules), rules), rules)
  if (newYear) next = emigrationYear(rollCandidates(rollHarvests(next, rules), rules), rules)
  // Buildings hire from the month's people, the new year's emigrants and settlers included.
  next = hireMonth(next, rules)
  next = closeRaids(metersMonth(coresDay(expireModifiers(next, rules), rules), rules), rules)
  next = coalitionDay(next, rules)
  next = withManpower(rollRevolts(closeStability(next, rules, newYear), rules), rules, {
    refill: true,
  })
  next = supportMonth(endWarsWithoutLand(next, rules), rules)
  if (newYear) {
    next = rollAdmirals(rollCommanders(next, rules), rules)
    next = scheduleYearly(next, rules, next.day)
  }
  return events(aiDay(warDay(diplomacyDay(dynastyDay(next, rules), rules), rules), rules))
}

export function currentDate(state: GameState, rules: GameRules): GameDate {
  return fromDayNumber(rules.calendar, state.day)
}
