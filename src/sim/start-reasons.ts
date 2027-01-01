import { neighboursOf } from './ai-rules'
import { relationOf, wholePoints } from './diplomacy'
import { coloniesOf, metersOf } from './faction-rules'
import { dayFlows } from './first-day'
import { ONE, ratio } from './fixed'
import type { GameRules, GameState } from './game'
import { soldiersOf } from './military'
import { ownedBy } from './ownership'

// What makes a country's start hard or easy, for faction select to show under its stars.

export type StartReason =
  | { kind: 'small' | 'breakaway' | 'large'; provinces: number }
  /** The countries named, and how many more there are. */
  | { kind: 'unfriendly' | 'stronger' | 'friendly'; countries: readonly string[]; more: number }
  | { kind: 'worseTerms' | 'noOre' | 'foodShort' | 'noNeighbours' | 'allOre' | 'foodSurplus' }
  /** It mines this percent of the ore it uses, 1-99. */
  | { kind: 'someOre'; percent: number }
  | { kind: 'luxuries'; kinds: readonly string[] }

/** What makes `country`'s start harder and easier than others', each in the order the screen shows them. */
export function startReasons(
  state: GameState,
  rules: GameRules,
  country: string,
): { harder: readonly StartReason[]; easier: readonly StartReason[] } {
  const limits = rules.difficulty.start
  const { large } = rules.trade
  const land = ownedBy(state, rules, country)
  const size = (c: string) => ownedBy(state, rules, c).length
  const bordering = borderingOf(state, rules, country)
  const relation = (c: string) => wholePoints(relationOf(state, country, c))
  const friendly = (c: string) => relation(c) >= large.friendlyFrom
  /** `kind` with the first few of `countries`: across the land border first, then the larger. */
  const naming = (
    kind: 'unfriendly' | 'stronger' | 'friendly',
    countries: readonly string[],
  ): StartReason[] => {
    if (countries.length === 0) return []
    const near = (c: string) => (bordering.has(c) ? 1 : 0)
    const sorted = [...countries].sort((a, b) => near(b) - near(a) || size(b) - size(a))
    const named = sorted.slice(0, limits.names)
    return [{ kind, countries: named, more: sorted.length - named.length }]
  }

  const others = rules.countries.filter((c) => c !== country && size(c) > 0)
  const neighbours = others.filter((c) => bordering.has(c))
  const soldiers = soldiersOf(state, country)
  const stronger = neighbours.filter((c) => {
    const theirs = soldiersOf(state, c)
    const enough = soldiers === 0 ? theirs > 0 : ratio(theirs, soldiers) >= limits.strongerTimes
    return enough && !friendly(c)
  })
  const breakaway = breakawayProvinces(state, rules, country)
  const isLarge = land.length >= large.provinces

  const { minerals, food } = normalYear(state, rules, country)
  const allOre = minerals.made > 0 && minerals.made >= minerals.used
  const someOre = minerals.made > 0 && !allOre
  const fed = food.used > 0 ? ratio(food.made, food.used) : null
  const luxuries = [...new Set(land.flatMap((p) => (p.luxury === null ? [] : [p.luxury])))]

  const when = (holds: boolean, reason: StartReason): StartReason[] => (holds ? [reason] : [])
  return {
    harder: [
      ...when(land.length <= limits.smallProvinces, { kind: 'small', provinces: land.length }),
      ...when(breakaway > 0, { kind: 'breakaway', provinces: breakaway }),
      ...naming(
        'unfriendly',
        others.filter((c) => relation(c) < limits.unfriendlyBelow),
      ),
      ...naming('stronger', stronger),
      ...when(isLarge, { kind: 'worseTerms' }),
      ...when(minerals.made <= 0, { kind: 'noOre' }),
      ...(someOre
        ? [
            {
              kind: 'someOre',
              percent: Math.max(1, Math.floor((minerals.made * 100) / minerals.used)),
            } as const,
          ]
        : []),
      ...when(fed !== null && fed < ONE, { kind: 'foodShort' }),
    ],
    easier: [
      ...when(isLarge, { kind: 'large', provinces: land.length }),
      ...when(neighbours.length === 0, { kind: 'noNeighbours' }),
      ...naming('friendly', neighbours.filter(friendly)),
      ...when(allOre, { kind: 'allOre' }),
      ...when(fed !== null && fed >= limits.foodSurplus, { kind: 'foodSurplus' }),
      ...when(luxuries.length > 0, { kind: 'luxuries', kinds: luxuries }),
    ],
  }
}

/** The countries whose land touches `country`'s. */
function borderingOf(state: GameState, rules: GameRules, country: string): ReadonlySet<string> {
  const near = neighboursOf(rules)
  const found = new Set<string>()
  for (const p of ownedBy(state, rules, country)) {
    for (const key of near.get(p.key) ?? []) {
      const owner = state.provinces[key]?.owner
      if (owner !== undefined && owner !== null && owner !== country) found.add(owner)
    }
  }
  return found
}

/** How many of `country`'s provinces its faction's meters can make rise and leave: conquered regions, colonies. */
function breakawayProvinces(state: GameState, rules: GameRules, country: string): number {
  const found = new Set<string>()
  for (const trigger of metersOf(rules, country).flatMap((m) => m.triggers)) {
    if (trigger.kind === 'slaveRebellion') {
      for (const p of ownedBy(state, rules, country)) {
        if (Object.hasOwn(trigger.causes, p.region)) found.add(p.key)
      }
    } else if (trigger.kind === 'coloniesRise') {
      for (const key of coloniesOf(state, rules, country)) found.add(key)
    }
  }
  return found.size
}

/**
 * What `country` makes and uses a day in a normal year: as `dayFlows`, without the harvest it has rolled, as one
 * poor year isn't how hard a start is.
 */
function normalYear(state: GameState, rules: GameRules, country: string) {
  const here = { ...state.countries[country]!, harvest: NO_HARVEST, flows: null }
  return dayFlows({ ...state, countries: { ...state.countries, [country]: here } }, rules, country)
}

/** No harvest's ID, so none changes its farming. */
const NO_HARVEST = ''
