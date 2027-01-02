import { startingSupport, type WarSupport } from './war-support'
import type { Advisor } from './advisors'
import type { ByArea } from './ai-rules'
import type { Dynasty, Person } from './dynasty'
import type { StockId } from './economy-rules'
import type { Notice, PersonSnapshot } from './succession'
import type { PeaceTermId } from './war'
import type { ModifierKind } from './event-rules'
import { metersOf } from './faction-rules'
import { mul, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'
import { keepsSlaves } from './slaves'
import { fitStaff, fullStaff, type Staff } from './classes'
import type { ProposedTreaty } from './treaties'
import type { StockGood, TradeGood } from './trade-rules'

// What the economy keeps in the game state: each land province's people and buildings, and each country's
// stocks, harvest and monthly record. All plain data.

/** A month of one country's economy, line by line. Losses are negative, so a stock's lines add up. */
export interface Ledger {
  /**
   * Upkeep is what buildings cost to keep, construction what commands paid, advisors their salaries
   * (all ≤ 0).
   */
  gold: {
    tax: Fixed
    corruption: Fixed
    upkeep: Fixed
    construction: Fixed
    advisors: Fixed
    /** What events and decisions gave or took. */
    events: Fixed
    /** What opening trade routes cost (≤ 0). */
    routes: Fixed
    /** Paid (< 0) or received (> 0) for goods moved on trade routes. */
    trade: Fixed
    /** Tariffs earned on trade routes (≥ 0). */
    tariffs: Fixed
    /** Paid to recruit regiments (≤ 0; a cancelled one's refund comes back here). */
    recruiting: Fixed
    /** Paid to hire mercenaries and extend their contracts (≤ 0). */
    mercenaries: Fixed
    /** The regiments' upkeep (≤ 0). */
    armies: Fixed
    /** The commanders' salaries (≤ 0). */
    commanders: Fixed
    /** Paid to justify claims (≤ 0). */
    claims: Fixed
    /** War reparations paid (< 0) or received (> 0). */
    reparations: Fixed
    /** Paid to free captured commanders at a peace (≤ 0). */
    ransom: Fixed
    /** The warships' upkeep (≤ 0). */
    navy: Fixed
    /** The admirals' salaries (≤ 0). */
    admirals: Fixed
    /** The cargo ships' upkeep (≤ 0). */
    merchantFleet: Fixed
    /** Paid to build ships (≤ 0; a cancelled one's refund comes back here). */
    shipbuilding: Fixed
    /** Paid to repair ships (≤ 0). */
    repairs: Fixed
    /** Taken by our raids (≥ 0) or the enemy's (≤ 0). */
    raids: Fixed
    /** Lost with cargo ships pirates sank (≤ 0). */
    pirates: Fixed
    /** Paid for the research boost (≤ 0). */
    research: Fixed
    /** Paid to explore and settle colonies (≤ 0), and natives' trade (≥ 0). */
    colonies: Fixed
    /** Paid to integrate non-cores (≤ 0). */
    integration: Fixed
    /** Paid by a heritage for the slaves a peace's conquests took (≥ 0). */
    newSlaves: Fixed
    /** Earned by markets from what their provinces consumed (≥ 0). */
    markets: Fixed
  }
  /** Of the gold paid on trade routes, what its own paid for goods that count as imports (`isImport`) (≥ 0). */
  imports: Fixed
  /** Eaten is the people's meals, armies the soldiers' (both ≤ 0). */
  food: {
    farming: Fixed
    eaten: Fixed
    spoiled: Fixed
    events: Fixed
    trade: Fixed
    armies: Fixed
    /** The warships' food (≤ 0). */
    navy: Fixed
    /** Taken by our raids (≥ 0) or the enemy's (≤ 0). */
    raids: Fixed
    /** Lost with cargo ships pirates sank (≤ 0). */
    pirates: Fixed
    /** Paid to explore and settle colonies (≤ 0). */
    colonies: Fixed
  }
  /** Pirates: lost with cargo ships pirates sank (≤ 0), in each stock a route sells. */
  /** Guilds: what artisan guilds turned into luxuries (≤ 0). */
  minerals: { mined: Fixed; workshops: Fixed; guilds: Fixed; trade: Fixed; pirates: Fixed }
  /** Burned is what the country's regiments burned (≤ 0). */
  coal: { mined: Fixed; trade: Fixed; pirates: Fixed; burned: Fixed }
  /** The coal the country's regiments wanted this month (≥ 0): with burned, its met share. Not a stock. */
  coalWanted: Fixed
  goods: {
    made: Fixed
    workshops: Fixed
    /** What the people's needs took (≤ 0). */
    needs: Fixed
    construction: Fixed
    trade: Fixed
    shipbuilding: Fixed
    pirates: Fixed
    /** What events and decisions gave or took. */
    events: Fixed
  }
  /**
   * Shipbuilding is what galleys and replacements paid at their order; refits what refits paid; repairs
   * what docked ships paid to mend their hulls; upkeep what the regiments used (all ≤ 0).
   */
  equipment: {
    workshops: Fixed
    trade: Fixed
    recruiting: Fixed
    refilling: Fixed
    shipbuilding: Fixed
    refits: Fixed
    repairs: Fixed
    pirates: Fixed
    /** What events and decisions gave or took. */
    events: Fixed
    upkeep: Fixed
  }
  /** The equipment the country's regiments wanted as upkeep this month (≥ 0): with upkeep, its met share. Not a stock. */
  equipmentWanted: Fixed
  /**
   * The manpower pool's month, in soldiers: the 1st's refill (≥ 0), what recruiting took (≤ 0), what
   * refilling regiments took (≤ 0), what disbanded regiments gave back (≥ 0) and what a lower maximum
   * cut from it (≤ 0), ships' crews taken (≤ 0) or given back (≥ 0), and settlers (≤ 0). Not a stock.
   */
  manpower: {
    refill: Fixed
    recruiting: Fixed
    refilling: Fixed
    disbanded: Fixed
    cut: Fixed
    crews: Fixed
    /** Settlers sent to new colonies (≤ 0). */
    colonies: Fixed
  }
  /**
   * Not a stock change: the gold the income lines received, before any payment (tax before corruption, a
   * sale before a purchase on the trade line). A refund is no income. The campaign's gold earned.
   */
  goldIn: Fixed
  /**
   * Not stock changes: the people's goods needs and what the stock met, and of those (and of the luxuries
   * wanted) the markets' first claims.
   */
  needs: {
    goodsWanted: Fixed
    goodsMet: Fixed
    goodsFirstWanted: Fixed
    goodsFirstMet: Fixed
    luxuriesFirstWanted: Fixed
  }
  /** Not stock changes: food demand that wasn't met, and luxuries made and wanted. */
  foodUnmet: Fixed
  luxuriesMade: Fixed
  /** Of those made, the units of its provinces' own kinds; the rest are plain. */
  luxuriesOwn: Fixed
  luxuriesWanted: Fixed
  /** Luxuries bought abroad and sold abroad on trade routes (units, not yet weighted). */
  luxuriesBought: Fixed
  luxuriesSold: Fixed
  /** What those bought counted for toward the people's want: a rare one more than a unit. */
  luxuriesWorth: Fixed
  /** The rare kinds bought this month, once each, in the order first bought. */
  luxuryKinds: readonly string[]
  /** Each day's tax-level stability change, summed, and the days counted: their average is a cause. */
  taxStability: Fixed
  days: number
  /** The stability pushes events chose this month: they apply at the next close. Not a stock. */
  stabilityEvents: Fixed
}

/** The gold lines whose receipts are income: what they receive counts in a ledger's `goldIn`. */
const INCOME_LINES: ReadonlySet<string> = new Set([
  'tax',
  'trade',
  'tariffs',
  'events',
  'reparations',
  'raids',
  'colonies',
  'newSlaves',
  'markets',
])

/** The part of `amount` added to gold line `line` that is income: a receipt (> 0) on an income line. */
export function goldReceived(line: string, amount: Fixed): Fixed {
  return amount > 0 && INCOME_LINES.has(line) ? amount : 0
}

/** `month` with `amount` added to its gold line `line`, and any receipt on an income line to `goldIn`. */
export function addGold(month: Ledger, line: keyof Ledger['gold'], amount: Fixed): Ledger {
  return {
    ...month,
    gold: { ...month.gold, [line]: month.gold[line] + amount },
    goldIn: month.goldIn + goldReceived(line, amount),
  }
}

export function emptyLedger(): Ledger {
  return {
    gold: {
      tax: 0,
      corruption: 0,
      upkeep: 0,
      construction: 0,
      advisors: 0,
      events: 0,
      routes: 0,
      trade: 0,
      tariffs: 0,
      recruiting: 0,
      mercenaries: 0,
      armies: 0,
      commanders: 0,
      claims: 0,
      reparations: 0,
      ransom: 0,
      navy: 0,
      admirals: 0,
      merchantFleet: 0,
      shipbuilding: 0,
      repairs: 0,
      raids: 0,
      pirates: 0,
      research: 0,
      colonies: 0,
      integration: 0,
      newSlaves: 0,
      markets: 0,
    },
    imports: 0,
    food: {
      farming: 0,
      eaten: 0,
      spoiled: 0,
      events: 0,
      trade: 0,
      armies: 0,
      navy: 0,
      raids: 0,
      pirates: 0,
      colonies: 0,
    },
    minerals: { mined: 0, workshops: 0, guilds: 0, trade: 0, pirates: 0 },
    coal: { mined: 0, trade: 0, pirates: 0, burned: 0 },
    coalWanted: 0,
    goods: {
      made: 0,
      workshops: 0,
      needs: 0,
      construction: 0,
      trade: 0,
      shipbuilding: 0,
      pirates: 0,
      events: 0,
    },
    equipment: {
      workshops: 0,
      trade: 0,
      recruiting: 0,
      refilling: 0,
      shipbuilding: 0,
      refits: 0,
      repairs: 0,
      pirates: 0,
      events: 0,
      upkeep: 0,
    },
    equipmentWanted: 0,
    manpower: {
      refill: 0,
      recruiting: 0,
      refilling: 0,
      disbanded: 0,
      cut: 0,
      crews: 0,
      colonies: 0,
    },
    needs: {
      goodsWanted: 0,
      goodsMet: 0,
      goodsFirstWanted: 0,
      goodsFirstMet: 0,
      luxuriesFirstWanted: 0,
    },
    goldIn: 0,
    foodUnmet: 0,
    luxuriesMade: 0,
    luxuriesOwn: 0,
    luxuriesWanted: 0,
    luxuriesBought: 0,
    luxuriesSold: 0,
    luxuriesWorth: 0,
    luxuryKinds: [],
    taxStability: 0,
    days: 0,
    stabilityEvents: 0,
  }
}

/** The share of food demand a ledger's month left unmet, 0..ONE; 0 when none was. */
export function foodUnmetShare(ledger: Ledger): Fixed {
  if (ledger.foodUnmet <= 0) return 0
  return ratio(
    ledger.foodUnmet,
    -ledger.food.eaten - ledger.food.armies - ledger.food.navy + ledger.foodUnmet,
  )
}

/** A stock's change over a ledger: the sum of its lines. */
export function ledgerChange(ledger: Ledger, stock: StockId): Fixed {
  return Object.values(ledger[stock]).reduce((sum: number, v: number) => sum + v, 0)
}

/** Last month's population change in a province. */
export interface PopulationChange {
  grew: number
  movedAway: number
  movedIn: number
  died: number
}

/**
 * How last month's stability was made: where it started, the target and its causes, and what each step
 * changed (movement, then the food push, then on 1 January the harvest push, then the month's event
 * pushes), clamped as applied.
 */
export interface StabilityRecord {
  before: Fixed
  target: Fixed
  causes: {
    taxLevel: Fixed
    /** Happy people (≥ 0) and unhappy people (≤ 0), each weighted by their tax. */
    happy: Fixed
    unhappy: Fixed
    /** Foreign luxuries from more than one country: on top of the luxury cause's cap. */
    variety: Fixed
    treasury: Fixed
    advisor: Fixed
    modifiers: Fixed
    /** The ruler's trait, or the regency's penalty. */
    ruler: Fixed
    /** The faction's meters' bands and held bonuses. */
    faction: Fixed
    /** The country's slave share, past its faction's line (Aidmir). */
    slaves: Fixed
  }
  moved: Fixed
  harvest: Fixed
  events: Fixed
}

/** What an event happened to: its province, the building and the advisor post it names. */
export interface EventTargets {
  province: string | null
  building: string | null
  advisorType: string | null
  /** The ID of the advisor in that post when the event fired: only they can leave. */
  advisor: string | null
  /** The family member a person effect or plot acts on, by person ID. */
  person: string | null
  /** That person as they were when the event fired, so its text still names them after they have gone. */
  subject: PersonSnapshot | null
  /** The candidates a marriage offer names, rolled as it fires. */
  matches: readonly Person[]
}

/** An event waiting for the player's answer, or a gamble's result waiting to be read. */
export type PendingEvent =
  | { kind: 'event'; instance: string; event: string; day: number; targets: EventTargets }
  | {
      kind: 'result'
      instance: string
      event: string
      option: string
      outcome: string
      day: number
      targets: EventTargets
    }
  /** A family moment: a birth, a death, a coronation, a crisis or a plot's result. */
  | ({ kind: 'notice'; instance: string; day: number } & Notice)
  /** A question another country puts to the player: answered yes or no. */
  | { kind: 'ask'; instance: string; day: number; ask: Ask }

/** What another country asks of the player in a war. */
export type Ask =
  /** `caller`, the player's ally, calls it to `war` on its side. */
  | { kind: 'callToArms'; war: string; caller: string }
  /** `from`, the other side's leader, offers this peace. */
  | {
      kind: 'peace'
      war: string
      from: string
      provinces: readonly string[]
      terms: readonly PeaceTermId[]
    }
  /** `from`, on the other side, asks to leave `war` by a separate peace. */
  | { kind: 'separatePeace'; war: string; from: string }
  /** `from` proposes `treaty`; it pays when the player signs. */
  | { kind: 'treaty'; from: string; treaty: ProposedTreaty }

/** A timed change from an event or decision, feeding a formula the rules already have. */
export interface Modifier {
  from: 'event' | 'decision' | 'dynasty' | 'military'
  source: string
  kind: ModifierKind
  /** Points for stabilityTarget, localStability and corruption; a ratio for tax and farming. */
  amount: Fixed
  /** Null: the whole country. */
  province: string | null
  /** The day it ends; it is removed on the first 1st on or after this day. */
  until: number
  /** An event's revolt: its province can't recover from the revolt while this lasts. */
  holdsRevolt?: true
}

/** A non-core being made a core: the gold paid, the months it takes, and the days of progress so far. */
export interface Integration {
  gold: number
  months: number
  days: number
}

/** What a province is building: a building, or its next infrastructure level. Progress runs 0 to ONE. */
export type Construction =
  | { kind: 'building'; building: string; progress: Fixed }
  | { kind: 'infrastructure'; progress: Fixed }

export interface ProvinceState {
  /** Its owner's country ID; null for unowned land. */
  owner: string | null
  /** Everyone who lives there, slaves included. */
  population: number
  /** How many of its people are slaves (Aidmir and the Kush kingdoms); always fewer than its people. */
  slaves: number
  infrastructure: number
  buildings: readonly string[]
  /** Each building's staff, in the same order as `buildings` (Phase 17a's classes are worked out from it). */
  staff: readonly Staff[]
  /** This month so far: what its own farming made and what its people ate. */
  foodMade: Fixed
  foodEaten: Fixed
  /** Null until a month has ended. */
  lastChange: PopulationChange | null
  /** One construction at a time; null when nothing is being built. */
  construction: Construction | null
  /** Local stability in points: national + local causes, set on the 1st; 0 on unowned land. */
  stability: Fixed
  /** Last month's own food shortfall as a share of what its people ate, 0..ONE. */
  shortfall: Fixed
  /** In revolt: outside its owner's economy until its local stability recovers. */
  revolt: boolean
  /**
   * Null for a core of its owner. A province that changed owner holds the country whose core it was (null:
   * unowned), the day integrating it may start, and the integration running.
   */
  conquest: {
    from: string | null
    /** The day integrating it may start. */
    integrateOn: number
    /** The integration running, if any. */
    integration: Integration | null
  } | null
  /** The country occupying it in a war; null when its owner controls it. The controller is `occupier ?? owner`. */
  occupier: string | null
  /** A siege running: the besieging side's first army's country and the days counted so far. */
  siege: { country: string; days: number } | null
  /** Settled by its owner as a colony; cleared when it changes owner. */
  colony?: true
}

/** In revolt or occupied: no tax, production, food, upkeep, growth or construction for its owner. */
export function outsideEconomy(province: ProvinceState): boolean {
  return province.revolt || province.occupier !== null
}

/** A task the player is working at, due on day `until`. */
export interface OpenTask {
  task: string
  until: number
  /** The province of the event that set it, and its infrastructure level then. */
  province?: string
  level?: number
}

/**
 * What the player hears about as a side card, not a pop-up.
 * - A province taken: `took` and `retook` by the player's side, `lost` from the player to an enemy. `by` is
 *   the country that took it.
 * - A claim, naming the other country: the player's own `claimJustified` or `claimGained` on it, or its
 *   `justifyingOnUs` or `claimOnUs` on the player.
 * - `insulted`: the country insulted the player, who can't improve relations with it until `until`.
 */
export type Headline =
  | { day: number; kind: 'took' | 'retook' | 'lost'; province: string; by: string }
  | {
      day: number
      kind: 'claimJustified' | 'claimGained' | 'justifyingOnUs' | 'claimOnUs'
      country: string
    }
  | { day: number; kind: 'insulted'; country: string; until: number }

/** A headline without its day, as `headline` takes it. */
export type HeadlineBody = Headline extends infer H
  ? H extends Headline
    ? Omit<H, 'day'>
    : never
  : never

/** What a country's day made of each stocked good, and would have used of it at full work. */
export type DayFlows = Readonly<Record<StockGood, { made: Fixed; used: Fixed }>>

/** A country's own price for each good, in gold a unit. */
export type Prices = Readonly<Record<TradeGood, Fixed>>

/** One day's luxuries in a country. */
export interface LuxuriesToday {
  made: Fixed
  wanted: Fixed
  sold: Fixed
  bought: Fixed
  /** What those bought count for toward the want: a rare one more than a unit. */
  worth: Fixed
  /** Of those made, the units of each of its provinces' own kinds, by the kind's ID. The rest are plain. */
  kinds: Readonly<Record<string, Fixed>>
}

/** What an AI country keeps for its army, navy, buildings and trade (see `ai-savings.ts`). */
export interface Savings {
  /** Each area's share of free income this month, set at the think. */
  shares: ByArea
  saved: ByArea
  /** What of this month's spending is already off `saved`; below 0, what of earlier months' isn't yet. */
  counted: ByArea
}

export interface CountryState {
  /** Its capital province; null when it has none. */
  capital: string | null
  stock: Readonly<Record<StockId, Fixed>>
  /** A harvest ID, rolled each 1 January. */
  harvest: string
  /** This month so far. */
  month: Ledger
  /** Null until the first month ends. */
  lastMonth: Ledger | null
  /** The share of workshop demand met on the last day; ONE at the start. */
  workshopShare: Fixed
  /** The share of artisan guilds' mineral demand met on the last day, after the workshops'; ONE at the start. */
  guildShare: Fixed
  /** National stability in points, 0-100. */
  stability: Fixed
  /** The tax level's ID. */
  taxLevel: string
  /** Null until the first month ends. */
  lastStability: StabilityRecord | null
  /** Hired advisors by type ID; a type that's absent is an empty post. */
  advisors: Readonly<Record<string, Advisor>>
  /** Each type's candidates, by type ID; every type is present. */
  candidates: Readonly<Record<string, readonly Advisor[]>>
  /** Whole people it could draft, set on the start date and each 1st (see `withManpower`). */
  manpower: number
  /** Soldiers it can still draft, 0 to its manpower: recruiting and refilling spend it, the 1st refills it. */
  manpowerPool: Fixed
  /** The player's events and results waiting, oldest first; other countries' never wait. */
  pending: readonly PendingEvent[]
  /** The player's newest headlines (provinces taken), newest last; other countries' stay empty. */
  headlines: readonly Headline[]
  modifiers: readonly Modifier[]
  /** `<event>` or `<event>@<province>` → the first day it may fire again. */
  cooldowns: Readonly<Record<string, number>>
  /** Events that spread, due to fire on `day` in `province`. */
  spreads: readonly { event: string; province: string; day: number }[]
  /** Decision → the first day it may be taken again. */
  decisions: Readonly<Record<string, number>>
  /** Marks events and decisions set and read (`flag`), in the order set. */
  flags: readonly string[]
  /** The player's open tasks, in the order started. */
  tasks: readonly OpenTask[]
  /** The player's yearly events → the day each fires this year. */
  yearly: Readonly<Record<string, number>>
  /** Region → the years before its conquests there may start integrating, where an effect set them. */
  coreTimes: Readonly<Record<string, number>>
  /** Its war support, one value for all its wars. */
  support: WarSupport
  /** A new name and ruler's titles a decision gave it (the Kush Empire); null for its own. */
  style: { name: string; titles: string } | null
  /** The royal family; null for a country with no ruler. */
  dynasty: Dynasty | null
  /** Diplomatic power, 0 to the cap. */
  diplomaticPower: Fixed
  /** Gold a unit of each good here, set on the 1st for the month; null before a day has run. */
  prices: Prices | null
  /**
   * Set with the prices: null for a country that isn't large (`TradeRules.large`), else the partners it is friendly
   * enough with to trade on normal terms.
   */
  largeFriends: readonly string[] | null
  /** What the last day made and would have used at full work; null before a day has run. */
  flows: DayFlows | null
  /** Today's luxuries: made and wanted (set by the day's economy), then sold and bought on routes. */
  luxuriesToday: LuxuriesToday
  /** An AI country's gold by area, set at its think; null for the player, and before its first think. */
  savings: Savings | null
}

/** One province's daily food demand. */
export function eatenBy(population: number, rules: GameRules): Fixed {
  return roundDiv(population * ONE, rules.economy.food.eatenPerPopulation)
}

/**
 * What all of one country's people eat in a day, provinces in revolt included: they are still its people,
 * so the store's cap counts them. The day's eating leaves them out (see `runEconomyDay`).
 */
export function foodDemand(state: GameState, rules: GameRules, country: string): Fixed {
  let total = 0
  for (const p of ownedBy(state, rules, country)) {
    total += eatenBy(state.provinces[p.key]!.population, rules)
  }
  return total
}

/**
 * Every land province as the scenario starts it. An owned province of a country that keeps slaves starts with
 * its region's share of its people as slaves.
 */
export function startingProvinces(rules: GameRules): Record<string, ProvinceState> {
  return Object.fromEntries(
    rules.provinces.map((p) => [
      p.key,
      fullyStaffed(rules, {
        owner: rules.start.owners[p.key] ?? null,
        population: rules.start.population[p.key] ?? 0,
        slaves: startingSlaves(rules, p.key, p.region),
        infrastructure: rules.start.infrastructure[p.key] ?? 1,
        buildings: rules.start.buildings[p.key] ?? [],
        staff: [],
        foodMade: 0,
        foodEaten: 0,
        lastChange: null,
        construction: null,
        stability: 0,
        shortfall: 0,
        revolt: false,
        conquest: null,
        occupier: null,
        siege: null,
      }),
    ]),
  )
}

/** `here` with every building's jobs filled (low-wage by its slaves first), as far as its people go. */
export function fullyStaffed(rules: GameRules, here: ProvinceState): ProvinceState {
  let slaves = here.slaves
  const staff = here.buildings.map((id) => {
    const s = fullStaff(rules, id, slaves)
    slaves -= s.slaves
    return s
  })
  return fitStaff(rules, { ...here, staff })
}

function startingSlaves(rules: GameRules, key: string, region: string): number {
  const owner = rules.start.owners[key] ?? null
  const share = rules.start.slaves[region] ?? 0
  if (share === 0 || owner === null || !keepsSlaves(rules, owner)) return 0
  const people = rules.start.population[key] ?? 0
  // A meter capping slaves (Kush caste rigidity) caps them from the start, at its starting value.
  let capped = share
  for (const m of metersOf(rules, owner)) {
    for (const t of m.triggers) {
      if (t.kind !== 'slaveCap') continue
      const value = rules.factions.starts[owner]?.[m.id] ?? m.start
      capped = Math.min(capped, mul(value, t.perPoint))
    }
  }
  return Math.min(Math.max(0, people - 1), roundDiv(people * capped, ONE))
}

/** Every country's starting stocks, with `foodDays` of its demand in store. The harvest is rolled later. */
export function startingCountries(
  state: Pick<GameState, 'provinces'>,
  rules: GameRules,
): Record<string, CountryState> {
  const { start } = rules.economy
  return Object.fromEntries(
    rules.countries.map((id) => [
      id,
      {
        capital: rules.start.capitals[id] ?? null,
        stock: {
          gold: start.gold,
          food: foodDemand(state as GameState, rules, id) * start.foodDays,
          minerals: start.minerals,
          equipment: start.equipment,
          goods: start.goods,
          coal: 0,
        },
        harvest: rules.economy.harvests[0]!.id,
        month: emptyLedger(),
        lastMonth: null,
        workshopShare: ONE,
        guildShare: ONE,
        stability: rules.government.stability.base,
        taxLevel: rules.government.startTaxLevel,
        lastStability: null,
        advisors: {},
        // Rolled by `newGame`, after the harvests.
        candidates: Object.fromEntries(rules.advisors.types.map((t) => [t.id, []])),
        manpower: 0,
        manpowerPool: 0,
        pending: [],
        headlines: [],
        modifiers: [],
        cooldowns: {},
        spreads: [],
        flags: [],
        tasks: [],
        yearly: {},
        coreTimes: {},
        support: startingSupport(rules),
        style: null,
        decisions: {},
        // Set by `newGame`, after the advisor candidates.
        dynasty: null,
        diplomaticPower: rules.diplomacy.power.start,
        flows: null,
        prices: null,
        largeFriends: null,
        luxuriesToday: { made: 0, wanted: 0, sold: 0, bought: 0, worth: 0, kinds: {} },
        savings: null,
      },
    ]),
  )
}

/**
 * `country`'s running bills last month (≥ 0): buildings, advisors, navy, admirals, merchant fleet, armies,
 * commanders and reparations paid; 0 before the first month ends.
 */
export function expensesOf(state: GameState, country: string): Fixed {
  const gold = state.countries[country]?.lastMonth?.gold
  if (!gold) return 0
  const bills =
    gold.upkeep +
    gold.advisors +
    gold.navy +
    gold.admirals +
    gold.merchantFleet +
    gold.armies +
    gold.commanders +
    Math.min(0, gold.reparations)
  return Math.max(0, -bills)
}
