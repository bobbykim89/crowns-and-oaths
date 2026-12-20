import type { Fixed } from './fixed'
import type { GameRules } from './game'
import type { StatKind } from './research-rules'

// Heritage: a country's small permanent passive, as data. Each effect names a stat a formula reads through
// `heritageBonus`, beside research's and the faction's bonus; a stat in data that isn't here is a load error.

/** Every fixed stat a heritage can change. */
export const HERITAGE_STATS: Readonly<Record<string, StatKind>> = {
  /** A ship order's gold and goods × (1 + this). */
  'ship.cost': 'percent',
  /** A ship order's days and a refit's days × (1 + this), rounded up. */
  'ship.days': 'percent',
  /** A province's slaves' tax × (1 + this). */
  'tax.slaves': 'percent',
  /** Gold for each 1,000 people enslaved in a province ceded at peace. */
  'slaves.conquestGold': 'add',
  /** The wait before integrating a conquest × (1 + this), rounded up in days. */
  'integration.wait': 'percent',
  /** An integration's months × (1 + this), rounded up. */
  'integration.months': 'percent',
  /** An integration's gold × (1 + this), rounded down to whole gold. */
  'integration.gold': 'percent',
  /** A province's growth rate × (1 + this); the one stat an effect may limit to regions. */
  'population.growth': 'percent',
  /** A unit's negative combat terrain modifiers × (1 + this). */
  'army.terrainPenalty': 'percent',
  /** A province's movement terrain cost × (1 + this), never below plains'. */
  'army.terrainCost': 'percent',
}

/** The stats an effect may limit to regions: they reach provinces. */
export const REGION_STATS: ReadonlySet<string> = new Set(['population.growth'])

/** The stat of a bonus to the regiments whose unit carries `tag`: attack and defense in battle, gold to recruit and keep. */
export function unitTagStat(tag: string, stat: 'attack' | 'defense' | 'gold'): string {
  return `units.${tag}.${stat}`
}

/** The stat of every regiment's attack or defense in a province of `terrain`. */
export function terrainStat(stat: 'attack' | 'defense', terrain: string): string {
  return `army.${stat}.${terrain}`
}

/** One effect: a stat and its amount, limited to `regions` when they are named. */
export interface HeritageEffect {
  stat: string
  amount: Fixed
  regions: readonly string[] | null
}

export interface HeritageRules {
  id: string
  effects: readonly HeritageEffect[]
}

export interface HeritagesRules {
  /** Each country's heritage; a country absent has none. */
  of: Readonly<Record<string, HeritageRules>>
}

export function emptyHeritageRules(): HeritagesRules {
  return { of: {} }
}

/** What a heritage stat's kind is checked against: the pack's unit tags and terrains. */
export interface HeritageStatContext {
  tags: readonly string[]
  terrains: readonly string[]
}

/** A heritage stat's kind, or null when no formula reads it. */
export function heritageStatKind(stat: string, known: HeritageStatContext): StatKind | null {
  if (Object.hasOwn(HERITAGE_STATS, stat)) return HERITAGE_STATS[stat]!
  const tagged = known.tags.some((t) =>
    (['attack', 'defense', 'gold'] as const).some((s) => unitTagStat(t, s) === stat),
  )
  if (tagged) return 'percent'
  const terrain = known.terrains.some((t) =>
    (['attack', 'defense'] as const).some((s) => terrainStat(s, t) === stat),
  )
  return terrain ? 'percent' : null
}

/** `country`'s heritage, or null for none. */
export function heritageOf(rules: GameRules, country: string | null): HeritageRules | null {
  if (country === null) return null
  return rules.heritage.of[country] ?? null
}

/**
 * What `country`'s heritage adds to `stat`: its effects on the stat summed, a region-limited one only when
 * `region` is one of its regions; 0 for no country or none.
 */
export function heritageBonus(
  rules: GameRules,
  country: string | null,
  stat: string,
  region?: string,
): Fixed {
  const heritage = heritageOf(rules, country)
  if (!heritage) return 0
  let total = 0
  for (const e of heritage.effects) {
    if (e.stat !== stat) continue
    if (e.regions !== null && (region === undefined || !e.regions.includes(region))) continue
    total += e.amount
  }
  return total
}
