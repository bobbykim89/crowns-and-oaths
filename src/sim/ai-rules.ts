import { factionOf } from './faction-rules'
import type { Fixed } from './fixed'
import type { ResearchCategory } from './research-rules'
import type { GameRules, GameState } from './game'

// The AI's rules, from common/ai.json: a goal profile per faction and for generic kinds of country, and the
// numbers its turn runs by.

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
  /** Named tendencies: `raids`, the months of the year it raids in peace. */
  habits: { raids?: { months: readonly number[] } }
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
}

export interface AiRules {
  profiles: readonly AiProfile[]
  /** Countries that don't use their faction's profile: country → profile. */
  countries: Readonly<Record<string, string>>
  /** Days between an army's reconsiderations. */
  armyEveryDays: number
  /** An army retreats from a stronger enemy army this many provinces away or nearer. */
  retreatWithin: number
  /** An army attacks an enemy army it is at least this times as strong as. */
  attackRatio: Fixed
  /** Months of its army's upkeep its gold must cover before it declares war. */
  reserveMonths: number
  /** The stability it needs to declare war. */
  minStability: Fixed
  /** The share of its maximum manpower its pool must hold to declare war. */
  warManpower: Fixed
  peace: {
    /** The war points at which a leader demands what it holds. */
    demandAt: Fixed
    /** At or below these points, below this stability, or past these years, a leader offers white peace. */
    whiteAt: Fixed
    whiteStability: Fixed
    whiteYears: number
  }
  economy: AiEconomyRules
  navy: {
    /** A fleet takes a job only with at least this share of its full hull and of its maximum morale. */
    ready: Fixed
    /** An idle fleet of this many ships or more splits to staff a job no other fleet can take. */
    splitFrom: number
  }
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
export function profileOf(rules: GameRules, country: string): AiProfile {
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

const names = (rules: GameRules, list: readonly string[], other: string) => {
  if (list.includes(other)) return true
  const faction = factionOf(rules, other)
  return faction !== null && list.includes(faction)
}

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
  if (isRival(rules, profileOf(rules, country), other)) return true
  const faction = rules.factions.coalition?.faction
  return (
    faction !== undefined &&
    factionOf(rules, country) === faction &&
    state.factions[other]?.coalition === true
  )
}
