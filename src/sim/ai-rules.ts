import type { Condition } from './event-rules'
import { factionOf } from './faction-rules'
import type { Fixed } from './fixed'
import type { ResearchCategory } from './research-rules'
import type { GameRules, GameState } from './game'

// The AI's rules, from common/ai.json: a goal profile per faction and for generic kinds of country, and the
// numbers its turn runs by.

/** What an AI country's money goes to, each with savings of its own (`ai-savings.ts`). */
export const AREAS = ['army', 'navy', 'building', 'trade'] as const
export type Area = (typeof AREAS)[number]
/** An amount for each area. */
export type ByArea = Readonly<Record<Area, Fixed>>

export interface AiProfile {
  id: string
  /** Countries or factions it would ally with and improve its relationship with. */
  friends: readonly string[]
  /** Countries or factions it would take land from. */
  rivals: readonly string[]
  /** Whom it declares war on: no one, rivals, or rivals and the neighbours it holds a claim on. */
  attacks: 'never' | 'rivals' | 'rivalsAndNeighbours'
  /** Its side's strength must be at least this times the target side's to declare. */
  ratio: Fixed
  /** Whether it declares without a claim. */
  withoutClaim: boolean
  /** Each area's share of its free income, ONE in all. */
  priorities: ByArea
  /** Upkeep it keeps its army under, as a share of income: in peace, and at war. */
  armyShare: Fixed
  warArmyShare: Fixed
  /** The most commands a think issues. */
  actionsPerMonth: number
  /** What its peace offers ask for first: provinces, or trade terms. */
  prefers: 'provinces' | 'trade'
  /** Whether it values merchants: trade buildings and routes. */
  tradeMinded: boolean
  /** The research categories it keeps busy; military joins them while a reachable rival is stronger. */
  research: readonly ResearchCategory[]
  /** The advisor types it hires, in order. */
  advisors: readonly string[]
  /** Whether it embargoes its rivals. */
  embargoRivals: boolean
  /** The share of income its warships' gold and its admirals' salaries stay within. */
  navyShare: Fixed
  /** Whether its fleets' patrol adds the scenario's colonial lanes. */
  guardsColonialLanes: boolean
  /**
   * Named tendencies: `raids`, the months of the year it raids in peace; `temperament`, the characters one
   * of which each of its countries is given at the start; `suppression`, the regional meter value below
   * which its idle armies stand in a region; `colonizes`, how many colonies it makes at once.
   */
  habits: {
    raids?: { months: readonly number[] }
    temperament?: { kinds: readonly Temperament[] }
    suppression?: { below: Fixed }
    colonizes?: { sites: number }
  }
  /** What a month of income, a point of stability or meter, a relation point, land and safety are worth. */
  weights: AiWeights
  /** The band it steers its faction's meter to, or null. */
  meter: MeterTarget | null
  /** Its stages, in order, the first where a country starts; empty: none. */
  stages: readonly AiStage[]
}

/**
 * What a stage's exit asks: an event condition (for the country itself, with no province), every listed
 * condition of another country (`of`; never met by a country gone or holding no land), gold for `months` of
 * its army's upkeep, a war lost within `months`, any federation member at war (`is`), or every province of the
 * region its starting capital stands in held.
 */
export type StageCondition =
  | Condition
  /** `ifGone` is what it reads when the country is gone or holds no land (false when left out). */
  | { kind: 'of'; country: string; conditions: readonly Condition[]; ifGone?: boolean }
  | { kind: 'goldMonths'; months: number }
  | { kind: 'lostWar'; months: number }
  | { kind: 'federationAtWar'; is: boolean }
  | { kind: 'ownsHomeRegion' }

/** A way out of a stage: to `to` once every condition has held at `months` monthly thinks running. */
export interface StageExit {
  to: string
  months: number
  when: readonly StageCondition[]
}

/**
 * A step in a faction's aims: what it changes in the profile while a country is in it, the regions it holds
 * old claims on, whom it may target (`only` these, only `busyOnly` ones fighting another war, `first` these
 * before the best score), and its ways out.
 */
export interface AiStage {
  id: string
  friends?: readonly string[]
  rivals?: readonly string[]
  attacks?: AiProfile['attacks']
  ratio?: Fixed
  weights?: Partial<AiWeights>
  priorities?: ByArea
  claims: readonly string[]
  targets: { only: readonly string[] | null; busyOnly: boolean; first: readonly string[] }
  next: readonly StageExit[]
}

/**
 * The worth of each kind of gain, in the same units: `gold` a month of income, `stability` a point,
 * `meter` a point closer to its target, `relations` a point with a friend (minus with a rival), `land` a
 * claim or war it can use, `safety` a claim or war against it.
 */
export interface AiWeights {
  gold: Fixed
  stability: Fixed
  meter: Fixed
  relations: Fixed
  land: Fixed
  safety: Fixed
}

/**
 * The band a profile steers its faction meter to (`war` while at war), the band it treats as a crisis, and
 * the lowest value it declares war at.
 */
export interface MeterTarget {
  id: string
  min: Fixed
  max: Fixed
  war?: { min: Fixed; max: Fixed }
  danger?: { below?: Fixed; above?: Fixed }
  warFrom?: Fixed
}

/**
 * A character an AI country may be given at the start, by its chance: whom it attacks (its profile's rule
 * when not given), whether it wants a pact with every neighbour, and the decisions only it takes, each when
 * its strength is at least `strengthRatio` times the strongest other of its faction.
 */
export interface Temperament {
  id: string
  chance: Fixed
  attacks?: AiProfile['attacks']
  pactsWithNeighbours: boolean
  decisions: readonly { id: string; strengthRatio?: Fixed }[]
}

/** The numbers an option's score is worked out by. */
export interface ChoiceRules {
  /** Local stability's worth as a share of the country's. */
  localStabilityShare: Fixed
  /** The worth of a percent of a bonus. */
  bonusPerPercent: Fixed
  /** A treaty's worth as this many relation points with its partner. */
  treatyAsRelation: Fixed
  /** The chance a task that isn't a wait is counted to succeed at. */
  taskChance: Fixed
}

/** The numbers the AI's economy and diplomacy run by. */
export interface AiEconomyRules {
  /** The tax levels it sets: high from `highFrom` stability with no revolt, low below `lowBelow`. */
  tax: { high: string; moderate: string; low: string; highFrom: Fixed; lowBelow: Fixed }
  /** Food is short when its stock is below this many days of demand. */
  foodShortDays: number
  /** Food's worth is multiplied by this while food is short. */
  foodShortWeight: Fixed
  /** What a fortress on a rival's border is worth a month, in gold. */
  fortressGoldPerMonth: Fixed
  /** Months before an AI proposes the same treaty to the player again. */
  proposeToPlayerMonths: number
  /** An infirmary's growth is worth the tax of the people it adds over this many years. */
  growthYears: number
  /** Equipment's worth is multiplied by this while its stock is below what repairs and refills wait on. */
  equipmentShortWeight: Fixed
  /** Minerals are worth nothing while the stock is above this many years of the workshops' use. */
  mineralsYears: number
  /** Recruiting may draw the stock above the trade rules' `stocks.equipment.wantMonths` of upkeep down over this many months. */
  equipmentDrawdownMonths: number
  /** The share of a month's tax the AI may spend a month on minerals, goods and coal from abroad. */
  importBudget: Fixed
  /** The AI buys goods or coal from abroad while its stock is below this share of its want. */
  importBelow: Fixed
  /** The AI opens no route to sell that takes over this many months to pay back its opening. */
  routePaybackMonths: number
  /** With no merchant free, a domestic route gives way to a route abroad worth this many times as much. */
  swap: Fixed
  /** Goods are worth nothing while the stock is above this many years of its people's goods needs plus `goodsFloor`. */
  goodsSurplusYears: number
  /** Goods kept on top of the surplus's years, for building. */
  goodsFloor: Fixed
  /** A cargo ship's price is spread over this many months in what a sea route is worth. */
  shipMonths: number
  /** The most cargo ships the AI has on order at once. */
  shipsAtOnce: number
  /** The share of a month's tax the AI may spend a month on luxuries from abroad. */
  luxuryBudget: Fixed
  /** A middleman route brings each merchant at least this many times what the best other new route would. */
  middleman: Fixed
  /** For each good it weighs middleman routes from this many cheapest sellers to as many best buyers. */
  middlemanChoices: number
}

export interface AiRules {
  profiles: readonly AiProfile[]
  /** Countries that don't use their faction's profile: country → profile. */
  countries: Readonly<Record<string, string>>
  /** Days between an army's reconsiderations. */
  armyEveryDays: number
  /** An army retreats from a stronger enemy army this many provinces away or nearer. */
  retreatWithin: number
  /**
   * A small army (no more regiments than `percent`% of the supply limit where it stands) gathers to a bigger
   * army of its country this many steps away or nearer.
   */
  gather: { percent: number; within: number }
  /** An army attacks an enemy army it is at least this times as strong as. */
  attackRatio: Fixed
  /** Months of its army's upkeep its gold must cover before it declares war. */
  reserveMonths: number
  /** The stability it needs to declare war. */
  minStability: Fixed
  /** The share of its maximum manpower its pool must hold to declare war. */
  warManpower: Fixed
  /** A target is within reach while its side holds this share of the strength needed to declare on it. */
  reachShare: Fixed
  /** A target fighting another war needs only this share of the usual ratio. */
  busyRatio: Fixed
  /**
   * Gold piled up past `months` of the country's monthly bills goes to the army: a `drawdownMonths`th of the
   * excess is added to the monthly army budget. Null: none is drawn down.
   */
  idleGold: { months: number; drawdownMonths: number } | null
  /**
   * A rich country swaps its weakest regiment for a better one only while fewer than this share of its regiments
   * (at least one) are in training.
   */
  swapShare: Fixed
  savings: {
    /** The gold each area saves up to; what is past it any area may use. */
    limits: ByArea
    /** At war, the part of building's share and of trade's that goes to the army. */
    war: Fixed
    /** At peace, under `threatRatio` times as strong as its strongest rival: the part of building's that goes to the army. */
    threatRatio: Fixed
    threat: Fixed
    /** With less than `luxuriesBelow` of the luxuries its people want: the part of building's that goes to trade. */
    luxuriesBelow: Fixed
    unhappy: Fixed
  }
  peace: {
    /** The war points at which a leader demands what it holds. */
    demandAt: Fixed
    /** At or below these points, or below this stability, a leader offers white peace. */
    whiteAt: Fixed
    whiteStability: Fixed
  }
  economy: AiEconomyRules
  navy: {
    /** A fleet takes a job only with at least this share of its full hull and of its maximum morale. */
    ready: Fixed
    /** An idle fleet of this many ships or more splits to staff a job no other fleet can take. */
    splitFrom: number
  }
  choices: ChoiceRules
}

const DEFENSIVE = 'defensive'
const REBEL_STATE = 'rebel_state'

function profileById(rules: GameRules, id: string): AiProfile | undefined {
  return rules.ai.profiles.find((p) => p.id === id)
}

/**
 * `country`'s goal profile: the countries table's, else `rebel_state` for a dormant country (one that woke),
 * else its faction's, else `defensive`.
 */
export function baseProfileOf(rules: GameRules, country: string): AiProfile {
  const named = rules.ai.countries[country]
  const faction = factionOf(rules, country)
  const id =
    named ??
    (rules.factions.dormant.includes(country)
      ? REBEL_STATE
      : faction !== null && profileById(rules, faction)
        ? faction
        : DEFENSIVE)
  const found = profileById(rules, id)
  if (!found) throw new Error(`no AI profile "${id}"`)
  return found
}

/**
 * The stage `country` is in: the one its faction state records, else (none recorded, or one the profile no
 * longer has) its profile's first; null for a profile without stages.
 */
export function stageOf(state: GameState, rules: GameRules, country: string): AiStage | null {
  const stages = baseProfileOf(rules, country).stages
  if (stages.length === 0) return null
  const id = state.factions[country]?.stage?.id
  return stages.find((s) => s.id === id) ?? stages[0]!
}

/** Each stage's profile, built once: the stage's overrides on top of the profile it belongs to. */
const STAGED = new WeakMap<AiStage, AiProfile>()

/** `country`'s goal profile now: its profile (`baseProfileOf`) with its stage's overrides on top. */
export function profileOf(state: GameState, rules: GameRules, country: string): AiProfile {
  const base = baseProfileOf(rules, country)
  const stage = stageOf(state, rules, country)
  if (stage === null) return base
  let found = STAGED.get(stage)
  if (!found) {
    found = {
      ...base,
      friends: stage.friends ?? base.friends,
      rivals: stage.rivals ?? base.rivals,
      attacks: stage.attacks ?? base.attacks,
      ratio: stage.ratio ?? base.ratio,
      weights: { ...base.weights, ...stage.weights },
      priorities: stage.priorities ?? base.priorities,
    }
    STAGED.set(stage, found)
  }
  return found
}

/** The regions `country` holds old claims on by its stage. */
export function stageClaims(
  state: GameState,
  rules: GameRules,
  country: string,
): readonly string[] {
  return stageOf(state, rules, country)?.claims ?? []
}

/** Whether `list` names `other`, by its id or its faction's. */
export function isNamed(rules: GameRules, list: readonly string[], other: string): boolean {
  if (list.includes(other)) return true
  const faction = factionOf(rules, other)
  return faction !== null && list.includes(faction)
}
const names = isNamed

/** Whether `other` (by its id or its faction) is one of the profile's friends. */
export const isFriend = (rules: GameRules, profile: AiProfile, other: string) =>
  names(rules, profile.friends, other)

/** Whether `other` (by its id or its faction) is one of the profile's rivals. */
export const isRival = (rules: GameRules, profile: AiProfile, other: string) =>
  names(rules, profile.rivals, other)

/**
 * Whether `country` counts `other` a rival: its profile's, or the target of a coalition of the faction
 * `country` belongs to.
 */
export function rivalOf(
  state: GameState,
  rules: GameRules,
  country: string,
  other: string,
): boolean {
  if (other === country) return false
  if (isRival(rules, profileOf(state, rules, country), other)) return true
  const faction = rules.factions.coalition?.faction
  return (
    faction !== undefined &&
    factionOf(rules, country) === faction &&
    state.factions[other]?.coalition === true
  )
}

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
