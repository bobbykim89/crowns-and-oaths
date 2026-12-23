import type { Condition } from './event-rules'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { FactionGoal } from './goals'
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
  /** Every province's production, beside stability's modifier, the ruler and slave labor. */
  production: 'percent',
  /** Every province's tax, beside its buildings' bonuses. */
  tax: 'percent',
  /** A province's revolt chance a month: a regional meter's, reaching its region's provinces. */
  'revolt.risk': 'percent',
  /** The country's manpower maximum. */
  manpower: 'percent',
  /** The country's research a day. */
  research: 'percent',
  /** A province's luxuries: a regional or covering meter's, reaching the provinces it covers. */
  luxuries: 'percent',
}

/** The stats only a regional or covering meter's bands may change: they reach provinces, not the country. */
export const PROVINCE_STATS: ReadonlySet<string> = new Set(['revolt.risk', 'luxuries'])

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
  /** Whether a text names what the band does beyond its stats (`meter.<id>.note.<place>`). */
  note?: true
}

/** A meter's named monthly inputs, each a formula in the meters' registry. An event's lean is meter state, not an input. */
export type MeterInput =
  | { kind: 'warLean'; decision: string; perMonth: Fixed }
  | { kind: 'perActiveTradeRoute'; amount: Fixed }
  | { kind: 'raids'; amount: Fixed }
  /** A regional meter's: `amount` while the region's slave share is above `above`. */
  | { kind: 'slaveShare'; above: Fixed; amount: Fixed }
  /**
   * A regional meter's: `amount` while an idle army of the country with no Slave Infantry stands ashore in the
   * region; each such army then loses `losses` of its soldiers, and the region's slaves `losses` once.
   */
  | { kind: 'suppression'; amount: Fixed; losses: Fixed }
  /** `amount` for each building or infrastructure level finished in a colony this month. */
  | { kind: 'colonyBuildings'; amount: Fixed }
  /** `amount` for each colony settled this month. */
  | { kind: 'coloniesSettled'; amount: Fixed }
  /** `amount` a month while the player's dominance over the scenario's colonial lanes averages below `below`. */
  | { kind: 'colonialLink'; below: Fixed; amount: Fixed }

/** What a meter sets off: a great revolt past a value, or an event on a monthly chance. */
export type MeterTrigger =
  | { kind: 'civilWar'; above?: Fixed; below?: Fixed; cause: string }
  | { kind: 'event'; event: string; chance: Fixed; conditions: readonly Condition[] }
  /** A regional meter's: a region at or below `atMost` rises as its cause, every province the country holds there. */
  | { kind: 'slaveRebellion'; atMost: Fixed; causes: Readonly<Record<string, string>> }
  /** At or below `atMost`, `cause` rises in every colony the country holds (Leon's colonies breaking away). */
  | { kind: 'coloniesRise'; atMost: Fixed; cause: string }
  /** Each of the country's provinces holds at most value × `perPoint` of its people as slaves; the rest go free. */
  | { kind: 'slaveCap'; perPoint: Fixed }
  /** Below `below`, on its monthly `chance`, the member lowest in relation with the country leaves the federation. */
  | { kind: 'memberLeaves'; below: Fixed; chance: Fixed }
  /**
   * Read when the country calls its allies to war: an allied member below `belowRelation` with it, or any
   * while the meter is below `below`, refuses, the meter moving by `change` for each. While the country holds
   * `pledge.flag`, every allied member joins its war on `pledge.against` whatever it would have answered, and
   * the flag clears when that war is declared.
   */
  | {
      kind: 'membersRefuse'
      belowRelation: Fixed
      below: Fixed
      change: Fixed
      pledge?: { flag: string; against: string }
    }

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
  /** A regional meter: one value for each region the country holds land in, but those it names. */
  regional?: RegionalMeter
  /**
   * A covering meter (Leon's bond): its bands reach only the country's colonies, the provinces it holds in
   * `regions` or settled; with `manpower`, a colony's people count toward manpower by value ÷ max.
   */
  covers?: { regions: readonly string[]; manpower: boolean }
}

export interface RegionalMeter {
  /** The regions it never covers. */
  except: readonly string[]
  /** Regions starting elsewhere than the meter's start. */
  starts: Readonly<Record<string, Fixed>>
  /** Where a region gained after the start begins, on the next 1st. */
  regained: Fixed
}

/** A kind of great revolt: who its provinces go to, how long it waits, who defects, what it resets. */
export interface GreatRevoltRules {
  id: string
  /** The dormant country its provinces wake; null: they become unowned land. */
  to: string | null
  waitMonths: number
  /** The wait instead, from its rising, when an army of the country stands in its regions as `waitMonths` ends. */
  garrisonWaitMonths: number | null
  /** One of each this many of an army's regiments defects to it, rounded down; 0 for none. */
  defectOneIn: number
  /** The meter set to a value when it ends, beaten or broken away; a regional meter's in `region`. */
  reset: { meter: string; value: Fixed; region?: string } | null
}

/** How a faction that keeps slaves enslaves a conquered province's free people: a share, or a meter's points × a share. */
export type SlaveConquest =
  { faction: string; share: Fixed } | { faction: string; meter: string; perPoint: Fixed }

/** Slaves: a province fact in the provinces of the factions that keep them, read by every country's formulas. */
export interface SlaveRules {
  /** The factions whose provinces keep slaves; a province passing to any other country frees them. */
  factions: readonly string[]
  /** Production gained per share of slaves (0.5: +1% per 2%). */
  labor: Fixed
  conquest: readonly SlaveConquest[]
  /** −points × each whole `step` a faction's national slave share stands above `above`. */
  stability: readonly { faction: string; above: Fixed; step: Fixed; points: Fixed }[]
}

/** Coal, burned by the player's armies when its faction is a burner (Seirone). */
export interface CoalRules {
  /** The factions whose player burns coal. */
  burners: readonly string[]
  /** Coal a regiment burns a day. */
  perRegiment: Fixed
  /** A unit's own burn a regiment a day, instead of `perRegiment`. */
  perUnit: Readonly<Record<string, Fixed>>
  /** Production gained at a fully met month, scaled by the share met. */
  production: Fixed
  /** Mobility gained at a fully met month, scaled by the share met. */
  mobility: Fixed
  /** A share met below this is a shortage. */
  shortBelow: Fixed
  /** Production in a shortage, instead of the scaled gain (≤ 0). */
  shortProduction: Fixed
  /** The units that fight at half attack in a shortage. */
  weakUnits: readonly string[]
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
  coal: CoalRules
  /**
   * The coalition against a runaway: once against each country, when a country of `faction` holds more than
   * `growth` × its starting provinces, or another holds `outsiderProvinces` or more of the provinces of the
   * faction's starting regions that it did not start with (or by an effect), every other country of the
   * faction moves its relation by `relation` and the bordering ones sign defensive pacts among themselves.
   * Null: none.
   */
  coalition: { faction: string; growth: Fixed; relation: Fixed; outsiderProvinces: number } | null
  /**
   * Each 1 January the player of `faction` loses `share` of its mainland's people to its colonies, `times` as
   * many while its stability is below `belowStability`. Null: nobody emigrates.
   */
  emigration: { faction: string; share: Fixed; belowStability: Fixed; times: number } | null
  /** Exploring and settling native land next to a colony. Null: nobody colonizes. */
  colonization: ColonizationRules | null
  /** Each faction's goal; a faction absent has none. */
  goals: Readonly<Record<string, FactionGoal>>
}

/** How the natives answer an exploration. */
export type ColonyResponse = 'welcome' | 'trade' | 'resist'

/**
 * Colonization: the player of one of `factions` explores unowned land of `regions` that borders one of its
 * colonies, then settles it. Land of a `harder` terrain costs `percent` more of everything and takes
 * `percent` longer, rounded up. The natives answer an exploration by the dice, each response with its
 * `chance`: a welcome scales the settling time by `settleTime`, trade pays `gold`, and resisting natives
 * rise as rebels, a regiment for each `natives.peoplePerRegiment` people (at least one).
 */
export interface ColonizationRules {
  factions: readonly string[]
  regions: readonly string[]
  explore: { gold: Fixed; food: Fixed; months: number }
  /** Manpower is soldiers taken from the pool, who join the colony's people when it is settled. */
  settle: { gold: Fixed; food: Fixed; months: number; manpower: number }
  harder: { terrains: readonly string[]; percent: Fixed }
  responses: readonly { id: ColonyResponse; chance: Fixed; settleTime?: Fixed; gold?: Fixed }[]
  natives: { peoplePerRegiment: number }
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
    slaves: { factions: [], labor: 0, conquest: [], stability: [] },
    coal: {
      burners: [],
      perRegiment: 0,
      perUnit: {},
      production: 0,
      mobility: 0,
      shortBelow: 0,
      shortProduction: 0,
      weakUnits: [],
    },
    coalition: null,
    emigration: null,
    colonization: null,
    goals: {},
  }
}

export function factionOf(rules: GameRules, country: string): string | null {
  return rules.factions.of[country] ?? null
}

export function metersOf(rules: GameRules, country: string): readonly MeterRules[] {
  const faction = factionOf(rules, country)
  return faction === null ? [] : (rules.factions.meters[faction] ?? [])
}

/** Whether `country`'s faction has a regional meter (Aidmir's legitimacy): what the Legitimacy map mode shows. */
export function hasRegionalMeter(rules: GameRules, country: string): boolean {
  return metersOf(rules, country).some((m) => m.regional !== undefined)
}

/** `country`'s covering meter (Leon's bond), if its faction has one. */
export function coveringMeter(rules: GameRules, country: string): MeterRules | undefined {
  return metersOf(rules, country).find((m) => m.covers !== undefined)
}

/**
 * Whether `province` is a colony of its owner: the owner has a covering meter, and the province lies in one of
 * its regions or was settled by it.
 */
export function isColony(state: GameState, rules: GameRules, province: string): boolean {
  const here = state.provinces[province]
  if (!here || here.owner === null) return false
  const covers = coveringMeter(rules, here.owner)?.covers
  if (!covers) return false
  if (here.colony) return true
  const region = rules.provinces.find((p) => p.key === province)?.region
  return region !== undefined && covers.regions.includes(region)
}

/** `country`'s colonies, in map order. */
export function coloniesOf(state: GameState, rules: GameRules, country: string): string[] {
  if (!coveringMeter(rules, country)) return []
  return rules.provinces
    .filter((p) => state.provinces[p.key]?.owner === country && isColony(state, rules, p.key))
    .map((p) => p.key)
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
  /** A regional meter's value in each region it covers, in map order; `value` is the lowest. */
  regions?: Readonly<Record<string, Fixed>>
  /** Its drift scaled to this share from now on (ONE when absent). */
  driftPercent?: Fixed
}

/** A country's meters and the stat bonuses its decisions gave for good. */
export interface FactionState {
  meters: Readonly<Record<string, MeterState>>
  bonuses: Readonly<Record<string, Fixed>>
  /** Whether the coalition has formed against this country (it forms once). */
  coalition: boolean
  /** This month's colony work, moved into its covering meter on the 1st: buildings finished, colonies settled. */
  tally?: { built: number; settled: number }
  /** The AI's character, rolled at the start for a country whose profile has temperaments. */
  temperament?: string
  /**
   * The AI stage it is in, and how many monthly thinks running each of the stage's exits has held; absent: its
   * profile's first stage.
   */
  stage?: { id: string; held: readonly number[] }
}

/** The regions `holds` has land in that `m` covers, in map order. */
export function coveredRegions(
  rules: GameRules,
  m: MeterRules,
  holds: (province: string) => boolean,
): string[] {
  const regions: string[] = []
  if (!m.regional) return regions
  for (const p of rules.provinces) {
    if (regions.includes(p.region) || m.regional.except.includes(p.region)) continue
    if (holds(p.key)) regions.push(p.region)
  }
  return regions
}

/**
 * `country` with no province left in `region` drops that region from its regional meters at once, so a region
 * retaken before the 1st starts again at the meter's `regained` value there.
 */
export function withoutLostRegion(
  state: GameState,
  rules: GameRules,
  country: string,
  region: string,
): GameState {
  const here = state.factions[country]
  if (!here) return state
  const holds = rules.provinces.some(
    (p) => p.region === region && state.provinces[p.key]?.owner === country,
  )
  if (holds) return state
  let meters = here.meters
  for (const m of metersOf(rules, country)) {
    const current = meters[m.id]
    if (!m.regional || current?.regions?.[region] === undefined) continue
    const regions = Object.fromEntries(
      Object.entries(current.regions).filter(([r]) => r !== region),
    )
    meters = { ...meters, [m.id]: regionalState(m, regions, current.lean) }
  }
  return meters === here.meters
    ? state
    : { ...state, factions: { ...state.factions, [country]: { ...here, meters } } }
}

/** A regional meter's state from its regions' values: its value the lowest, or its max with none. */
export function regionalState(
  m: MeterRules,
  regions: Readonly<Record<string, Fixed>>,
  lean: MeterState['lean'],
): MeterState {
  const values = Object.values(regions)
  return { value: values.length === 0 ? m.max : Math.min(...values), lean, regions }
}

/**
 * Every country's meters at their start: its own start where the scenario gives one, and a regional meter's
 * each region it starts holding land in.
 */
export function startingFactions(rules: GameRules): Record<string, FactionState> {
  const owners = rules.start.owners
  return Object.fromEntries(
    rules.countries.map((country) => [
      country,
      {
        meters: Object.fromEntries(
          metersOf(rules, country).map((m) => {
            const start = rules.factions.starts[country]?.[m.id] ?? m.start
            if (!m.regional) return [m.id, { value: start, lean: null }]
            const regions = coveredRegions(rules, m, (p) => owners[p] === country)
            const starts = m.regional.starts
            return [
              m.id,
              regionalState(
                m,
                Object.fromEntries(regions.map((r) => [r, starts[r] ?? start])),
                null,
              ),
            ]
          }),
        ),
        bonuses: {},
        coalition: false,
      },
    ]),
  )
}
