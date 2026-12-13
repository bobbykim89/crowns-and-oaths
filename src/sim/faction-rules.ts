import type { Condition } from './event-rules'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { StatKind } from './research-rules'

// Factions: each faction's signature meters, as data. A meter has a range, a start, a monthly drift, named
// inputs and bands whose effects name stats the formulas read. Only the player's country runs its meters
// until the AI arrives; every other country keeps its start, and its bands give nothing.

/**
 * Every stat a meter's band (or a held bonus) can change: each is read by its formula through
 * `factionBonus`, beside research's bonus where research has the stat too. A stat in data that isn't here is
 * a load error, so no meter changes something nothing reads.
 */
export const FACTION_STATS: Readonly<Record<string, StatKind>> = {
  /** An army's attack and defense, in a battle's bracket beside research. */
  'army.attack': 'percent',
  'army.defense': 'percent',
  /** Points on the country's stability target. */
  'stability.target': 'add',
  /** The country's tariffs: a term in its trade bonus. */
  'trade.income': 'percent',
}

/** One effect of a band. With `to`, the amount slides from `amount` at the band's edge to `to` at the next. */
export interface BandEffect {
  stat: string
  amount: Fixed
  to?: Fixed
  /** Counts only while the country is at war. */
  atWar?: true
}

export interface MeterBand {
  /** Its lower edge; it runs to the next band's. */
  from: Fixed
  effects: readonly BandEffect[]
}

/** A meter's named monthly inputs, each a formula in the meters' registry. An event's lean is meter state, not an input. */
export type MeterInput =
  | { kind: 'warLean'; decision: string; perMonth: Fixed }
  | { kind: 'perActiveTradeRoute'; amount: Fixed }
  | { kind: 'raids'; amount: Fixed }

/** What a meter sets off: a great revolt past a value, or an event on a monthly chance. */
export type MeterTrigger =
  | { kind: 'civilWar'; above?: Fixed; below?: Fixed; cause: string }
  | { kind: 'event'; event: string; chance: Fixed; conditions: readonly Condition[] }

export interface MeterRules {
  id: string
  min: Fixed
  max: Fixed
  start: Fixed
  /** Its change each month on its own. */
  drift: Fixed
  inputs: readonly MeterInput[]
  /** Rising by `from`; the first starts at `min`. */
  bands: readonly MeterBand[]
  triggers: readonly MeterTrigger[]
}

/** A kind of great revolt: who its provinces go to, how long it waits, who defects, what it resets. */
export interface GreatRevoltRules {
  id: string
  /** The dormant country its provinces wake; null: they become unowned land. */
  to: string | null
  waitMonths: number
  /** One of each this many of an army's regiments defects to it, rounded down; 0 for none. */
  defectOneIn: number
  /** The meter set to a value when it ends, beaten or broken away. */
  reset: { meter: string; value: Fixed } | null
}

/** How a faction that keeps slaves enslaves a conquered province's free people: a share, or a meter's points × a share. */
export type SlaveConquest =
  { faction: string; share: Fixed } | { faction: string; meter: string; perPoint: Fixed }

/** Slaves: a province fact in the provinces of the factions that keep them, read by every country's formulas. */
export interface SlaveRules {
  /** The factions whose provinces keep slaves; a province passing to any other country frees them. */
  factions: readonly string[]
  /** The share of a free person's tax each slave's masters pay. */
  mastersTax: Fixed
  /** Production gained per share of slaves (0.5: +1% per 2%). */
  labor: Fixed
  conquest: readonly SlaveConquest[]
  /** −points × each whole `step` a faction's national slave share stands above `above`. */
  stability: readonly { faction: string; above: Fixed; step: Fixed; points: Fixed }[]
}

export interface FactionRules {
  /** Each country's faction; a country absent has none. */
  of: Readonly<Record<string, string>>
  /** Each faction's meters, in its file order. */
  meters: Readonly<Record<string, readonly MeterRules[]>>
  /** A country's meter starts that differ from the meter's. */
  starts: Readonly<Record<string, Readonly<Record<string, Fixed>>>>
  /** The factions whose fleets raid at peace. */
  raidsAtPeace: readonly string[]
  /** Relation a country loses each month for each raid at peace that took from it (≤ 0). */
  peaceRaidRelation: Fixed
  causes: readonly GreatRevoltRules[]
  /** The countries that start with no provinces, to wake in a great revolt. */
  dormant: readonly string[]
  slaves: SlaveRules
}

export function emptyFactionRules(): FactionRules {
  return {
    of: {},
    meters: {},
    starts: {},
    raidsAtPeace: [],
    peaceRaidRelation: 0,
    causes: [],
    dormant: [],
    slaves: { factions: [], mastersTax: 0, labor: 0, conquest: [], stability: [] },
  }
}

export function factionOf(rules: GameRules, country: string): string | null {
  return rules.factions.of[country] ?? null
}

export function metersOf(rules: GameRules, country: string): readonly MeterRules[] {
  const faction = factionOf(rules, country)
  return faction === null ? [] : (rules.factions.meters[faction] ?? [])
}

/** Whether an event's or decision's `who` names `country` or its faction; null names everyone. */
export function whoMatches(
  rules: GameRules,
  who: readonly string[] | null,
  country: string,
): boolean {
  if (who === null || who.includes(country)) return true
  const faction = factionOf(rules, country)
  return faction !== null && who.includes(faction)
}

/** A dormant country sleeps while it holds no province: before it wakes, and after it is conquered back. */
export function isDormant(state: GameState, rules: GameRules, country: string): boolean {
  if (!rules.factions.dormant.includes(country)) return false
  for (const p of Object.values(state.provinces)) if (p.owner === country) return false
  return true
}

/** A meter's value and its lean: an amount a month added until a day. */
export interface MeterState {
  value: Fixed
  /** Its source: the event or decision that started it, for its line in the Faction panel. */
  lean: {
    perMonth: Fixed
    until: number
    source?: { from: 'event' | 'decision' | 'dynasty' | 'military'; id: string }
  } | null
}

/** A country's meters and the stat bonuses its decisions gave for good. */
export interface FactionState {
  meters: Readonly<Record<string, MeterState>>
  bonuses: Readonly<Record<string, Fixed>>
}

/** Every country's meters at their start: its own start where the scenario gives one. */
export function startingFactions(rules: GameRules): Record<string, FactionState> {
  return Object.fromEntries(
    rules.countries.map((country) => [
      country,
      {
        meters: Object.fromEntries(
          metersOf(rules, country).map((m) => [
            m.id,
            { value: rules.factions.starts[country]?.[m.id] ?? m.start, lean: null },
          ]),
        ),
        bonuses: {},
      },
    ]),
  )
}
