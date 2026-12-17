import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { laneDominance, lowestMeterValue } from './meters'

// Each faction's goal, checked when the campaign ends, and the world rank the summary shows.

/** One test of a goal, for the country whose goal it is. */
export type GoalCondition =
  /** It owns every province of `region`. */
  | { kind: 'ownsRegion'; region: string }
  /** It owns every province it held on the start day. */
  | { kind: 'holdsStart' }
  /** Its `meter` is at least `value`: a regional meter's lowest region. */
  | { kind: 'meterAtLeast'; meter: string; value: Fixed }
  /** None of its colonies broke away, by its record. */
  | { kind: 'noColonyBrokeAway' }
  /** Its dominance over the colonial lanes, averaged, is at least `atLeast`. */
  | { kind: 'laneDominance'; atLeast: Fixed }
  /** It owns at least one province `country` held on the start day. */
  | { kind: 'ownsStartOf'; country: string }
  /** It has taken `decision`. */
  | { kind: 'tookDecision'; decision: string }

/** A faction's goal: how hard the faction is to play, and the conditions that all achieve it. */
export interface FactionGoal {
  stars: 1 | 2 | 3
  conditions: readonly GoalCondition[]
}

/** `country`'s goal, by its faction; null when its faction has none. */
export function goalOf(rules: GameRules, country: string): FactionGoal | null {
  const faction = rules.factions.of[country]
  return (faction === undefined ? undefined : rules.factions.goals[faction]) ?? null
}

/** Whether `condition` holds for `country` today. */
export function goalConditionHolds(
  state: GameState,
  rules: GameRules,
  country: string,
  condition: GoalCondition,
): boolean {
  const owns = (key: string) => state.provinces[key]?.owner === country
  const startOf = (owner: string) =>
    Object.entries(rules.start.owners)
      .filter(([, o]) => o === owner)
      .map(([key]) => key)
  switch (condition.kind) {
    case 'ownsRegion': {
      const keys = rules.provinces.filter((p) => p.region === condition.region)
      return keys.length > 0 && keys.every((p) => owns(p.key))
    }
    case 'holdsStart':
      return startOf(country).every(owns)
    case 'meterAtLeast': {
      const value = lowestMeterValue(state, rules, country, condition.meter)
      return value !== null && value >= condition.value
    }
    case 'noColonyBrokeAway':
      return (state.records[country]?.coloniesBrokeAway ?? 0) === 0
    case 'laneDominance':
      return laneDominance(state, rules, country) >= condition.atLeast
    case 'ownsStartOf':
      return startOf(condition.country).some(owns)
    case 'tookDecision':
      return Object.hasOwn(state.countries[country]?.decisions ?? {}, condition.decision)
  }
}

/** Whether `country` has achieved its goal today: every condition holds. Null when it has no goal. */
export function goalAchieved(state: GameState, rules: GameRules, country: string): boolean | null {
  const goal = goalOf(rules, country)
  if (goal === null) return null
  return goal.conditions.every((c) => goalConditionHolds(state, rules, country, c))
}

/**
 * `country`'s place among the countries with land, by provinces held and then by population (ties in country
 * order), and how many have land. A country with none ranks after them all.
 */
export function worldRank(
  state: GameState,
  rules: GameRules,
  country: string,
): { rank: number; of: number } {
  const held = new Map<string, { provinces: number; population: number }>()
  for (const p of Object.values(state.provinces)) {
    if (p.owner === null) continue
    const h = held.get(p.owner) ?? { provinces: 0, population: 0 }
    held.set(p.owner, { provinces: h.provinces + 1, population: h.population + p.population })
  }
  const ranked = rules.countries
    .filter((c) => held.has(c))
    .sort((a, b) => {
      const x = held.get(a)!
      const y = held.get(b)!
      return y.provinces - x.provinces || y.population - x.population
    })
  const at = ranked.indexOf(country)
  return { rank: at === -1 ? ranked.length + 1 : at + 1, of: ranked.length }
}
