import { nextFloat } from './dice'
import { relationOf, withRelationChange } from './diplomacy'
import { conditionHolds } from './event-effects'
import { fireEvent } from './event-firing'
import { mul, mulWide, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { civilWarProvinces } from './civil-war'
import { dominanceOf } from './dominance'
import {
  coloniesOf,
  coveredRegions,
  coveringMeter,
  isColony,
  metersOf,
  regionalState,
  type MeterInput,
  type MeterRules,
  type MeterState,
  type MeterTrigger,
} from './faction-rules'
import { leaveFederation } from './federation'
import { startGreatRevolt } from './great-revolts'
import { suppressionCost, suppressors } from './legitimacy'
import { notify } from './succession'
import { isActive } from './trade'
import { withLog, withNews } from './world-log'
import { atWar, inAnyWar } from './war'

// The meters' month and what their bands give. Only the player's country runs its meters: on each 1st they
// move by their drift, their inputs and any lean, held to their range. Every other country's stay at their
// start, and their bands give nothing. A regional meter holds one value for each region it covers: each
// moves by its own causes, its bands reach that region's provinces, and its value is the lowest.

/** The share of slaves among the people of `country`'s provinces in `region`; 0 with none. */
function regionSlaveShare(
  state: GameState,
  rules: GameRules,
  country: string,
  region: string,
): Fixed {
  let people = 0
  let slaves = 0
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (p.region !== region || here?.owner !== country) continue
    people += here.population
    slaves += here.slaves
  }
  return people === 0 ? 0 : ratio(slaves, people)
}

/** Each input's change this month for `country`; a regional meter's in `region`, a country meter's with null. */
export const METER_INPUTS: {
  [K in MeterInput['kind']]: (
    state: GameState,
    rules: GameRules,
    country: string,
    input: Extract<MeterInput, { kind: K }>,
    region: string | null,
  ) => Fixed
} = {
  perActiveTradeRoute: (state, rules, country, input) =>
    input.amount *
    state.trade.routes.filter((r) => r.owner === country && isActive(state, rules, r)).length,
  // While at war, once the decision is taken.
  warLean: (state, _rules, country, input) =>
    inAnyWar(state, country) &&
    Object.hasOwn(state.countries[country]?.decisions ?? {}, input.decision)
      ? input.perMonth
      : 0,
  // Each of the country's raids that took anything this month, ended or not.
  raids: (state, _rules, country, input) =>
    input.amount *
    Object.values(state.navy.raided).filter((r) => r.country === country && r.took.length > 0)
      .length,
  // While the region's slaves stand above the share.
  slaveShare: (state, rules, country, input, region) =>
    region !== null && regionSlaveShare(state, rules, country, region) > input.above
      ? input.amount
      : 0,
  // Once, however many armies hold the region down.
  suppression: (state, rules, country, input, region) =>
    region !== null && suppressors(state, rules, country, region).length > 0 ? input.amount : 0,
  // Each building or level finished in a colony so far this month.
  colonyBuildings: (state, _rules, country, input) =>
    input.amount * (state.factions[country]?.tally?.built ?? 0),
  // Each colony settled so far this month.
  coloniesSettled: (state, _rules, country, input) =>
    input.amount * (state.factions[country]?.tally?.settled ?? 0),
  // While the lanes the scenario names are held below the edge; nothing with none named.
  colonialLink: (state, rules, country, input) =>
    rules.start.colonialLanes.length > 0 && laneDominance(state, rules, country) < input.below
      ? input.amount
      : 0,
}

/** `country`'s dominance over the colonial lanes, averaged, in points; 0 with none named. */
export function laneDominance(state: GameState, rules: GameRules, country: string): Fixed {
  const lanes = rules.start.colonialLanes
  if (lanes.length === 0) return 0
  const total = lanes.reduce((sum, z) => sum + dominanceOf(state, country, z), 0)
  return roundDiv(total, lanes.length)
}

/** A country's tally of colony work this month, one more `kind`: a building finished, or a colony settled. */
export function countColonyWork(
  state: GameState,
  rules: GameRules,
  country: string,
  kind: 'built' | 'settled',
): GameState {
  const here = state.factions[country]
  if (!here || !coveringMeter(rules, country)) return state
  const tally = here.tally ?? { built: 0, settled: 0 }
  return {
    ...state,
    factions: {
      ...state.factions,
      [country]: { ...here, tally: { ...tally, [kind]: tally[kind] + 1 } },
    },
  }
}

/**
 * What an input costs after the month's step, in the region it moved (a country meter's with null): run on
 * the state before the step's armies or people change, once for each region.
 */
export const METER_INPUT_COSTS: {
  [K in MeterInput['kind']]?: (
    state: GameState,
    rules: GameRules,
    country: string,
    input: Extract<MeterInput, { kind: K }>,
    region: string | null,
  ) => GameState
} = {
  suppression: (state, rules, country, input, region) =>
    region === null ? state : suppressionCost(state, rules, country, region, input.losses),
}

/** What each trigger does on the 1st with its meter's new value: a regional meter's, once for each region. */
export const METER_TRIGGERS: {
  [K in MeterTrigger['kind']]: (
    state: GameState,
    rules: GameRules,
    country: string,
    trigger: Extract<MeterTrigger, { kind: K }>,
    value: Fixed,
    region: string | null,
  ) => GameState
} = {
  // Past its edge, its cause rises in the provinces furthest from the capital; a cause already risen waits.
  civilWar: (state, rules, country, trigger, value) => {
    const above = trigger.above !== undefined && value > trigger.above
    const below = trigger.below !== undefined && value < trigger.below
    if (!above && !below) return state
    return startGreatRevolt(
      state,
      rules,
      country,
      trigger.cause,
      civilWarProvinces(state, rules, country),
    )
  },
  // At or below its edge, the region's cause rises in every province the country holds there.
  slaveRebellion: (state, rules, country, trigger, value, region) => {
    const cause = region === null ? undefined : trigger.causes[region]
    if (cause === undefined || value > trigger.atMost) return state
    const provinces = rules.provinces
      .filter((p) => p.region === region && state.provinces[p.key]?.owner === country)
      .map((p) => p.key)
    return startGreatRevolt(state, rules, country, cause, provinces)
  },
  // At or below its edge, every colony the country holds rises together; with none, nothing does.
  coloniesRise: (state, rules, country, trigger, value) => {
    if (value > trigger.atMost) return state
    const colonies = coloniesOf(state, rules, country)
    if (colonies.length === 0) return state
    return startGreatRevolt(state, rules, country, trigger.cause, colonies)
  },
  // Each of the country's provinces above its cap frees the rest; a rising value enslaves nobody.
  slaveCap: (state, rules, country, trigger, value) => {
    const cap = Math.min(ONE, mul(value, trigger.perPoint))
    let s = state
    for (const p of rules.provinces) {
      const here = s.provinces[p.key]
      if (here?.owner !== country || here.slaves === 0) continue
      const most = roundDiv(here.population * cap, ONE)
      // Freed, they stay as free people: the population is unchanged.
      if (here.slaves > most) {
        s = { ...s, provinces: { ...s.provinces, [p.key]: { ...here, slaves: most } } }
      }
    }
    return s
  },
  // Below its edge, on its monthly chance, the member lowest with the country leaves (the first on a tie).
  memberLeaves: (state, rules, country, trigger, value) => {
    const members = state.diplomacy.federation
    if (value >= trigger.below || !members.includes(country)) return state
    const others = members.filter((c) => c !== country)
    if (others.length === 0) return state
    const [roll, dice] = nextFloat(state.dice)
    const s = { ...state, dice }
    if (roll * ONE >= trigger.chance) return s
    let leaving = others[0]!
    for (const c of others) {
      if (relationOf(s, country, c) < relationOf(s, country, leaving)) leaving = c
    }
    const gone = leaveFederation(s, rules, leaving)
    const entry = { kind: 'leftFederation', member: leaving } as const
    // The player who leads the federation hears it as its own notice; anyone else as news.
    if (gone.player !== country) return withNews(gone, rules, entry, [leaving, country])
    return notify(withLog(gone, rules, entry), { notice: 'memberLeft', country, member: leaving })
  },
  // Read when the country calls its allies to war (war-sides.ts): nothing happens on the 1st.
  membersRefuse: (state) => state,
  // While its conditions hold, its event on its monthly chance; never while that event already waits.
  event: (state, rules, country, trigger) => {
    if (!trigger.conditions.every((c) => conditionHolds(state, rules, country, null, c))) {
      return state
    }
    const waiting = state.countries[country]?.pending.some(
      (p) => p.kind === 'event' && p.event === trigger.event,
    )
    if (waiting) return state
    const [roll, dice] = nextFloat(state.dice)
    const s = { ...state, dice }
    return roll * ONE < trigger.chance ? fireEvent(s, rules, country, trigger.event, null) : s
  },
}

function meterRules(rules: GameRules, country: string, meter: string): MeterRules | undefined {
  return metersOf(rules, country).find((m) => m.id === meter)
}

/** The index of the band `value` falls in: the last whose lower edge it has reached (the first for any lower). */
function bandIndex(m: MeterRules | undefined, value: Fixed): number {
  let index = 0
  m?.bands.forEach((b, i) => {
    if (value >= b.from) index = i
  })
  return index
}

/**
 * `country`'s value of `meter`, or null when it has no such meter. A regional meter's in `region`, null where
 * it has no value there (yet); without a region, its lowest. A country meter ignores the region.
 */
export function meterValue(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
  region: string | null = null,
): Fixed | null {
  const m = meterRules(rules, country, meter)
  if (!m) return null
  const current = state.factions[country]?.meters[meter]
  if (!current) return null
  if (!m.regional || region === null) return current.value
  return current.regions?.[region] ?? null
}

/** `country`'s `meter`: its lowest region's value for a regional meter; null when it has none. */
export function lowestMeterValue(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
): Fixed | null {
  const regions = meterRegions(state, rules, country, meter)
  if (regions.length === 0) return meterValue(state, rules, country, meter)
  return Math.min(...regions.map((r) => meterValue(state, rules, country, meter, r)!))
}

/** The regions a regional meter has a value in, in map order; none for a country meter. */
export function meterRegions(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
): string[] {
  if (!meterRules(rules, country, meter)?.regional) return []
  return Object.keys(state.factions[country]?.meters[meter]?.regions ?? {})
}

/** Whether `meter` of `country` is a regional one. */
export function isRegional(rules: GameRules, country: string, meter: string): boolean {
  return meterRules(rules, country, meter)?.regional !== undefined
}

/** The band `value` falls in, by its lower edge and its place in the meter's bands. */
export function bandOf(
  rules: GameRules,
  country: string,
  meter: string,
  value: Fixed,
): { from: Fixed; index: number } {
  const m = meterRules(rules, country, meter)
  const index = bandIndex(m, value)
  return { from: m?.bands[index]?.from ?? 0, index }
}

/** What a meter's band gives `stat` at `value`: a sliding effect runs from its amount to `to` at the next edge. */
function bandAmount(m: MeterRules, value: Fixed, stat: string, war: boolean): Fixed {
  const index = bandIndex(m, value)
  const band = m.bands[index]
  if (!band) return 0
  const next = m.bands[index + 1]?.from ?? m.max
  let total = 0
  for (const e of band.effects) {
    if (e.stat !== stat || (e.atWar && !war)) continue
    if (e.to === undefined || next <= band.from) total += e.amount
    else total += e.amount + mulWide(e.to - e.amount, ratio(value - band.from, next - band.from))
  }
  return total
}

/** What `meter`'s band at `value` gives `stat` for `country`, as at today's war or peace. */
export function meterBandAmount(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
  value: Fixed,
  stat: string,
): Fixed {
  const m = meterRules(rules, country, meter)
  return m ? bandAmount(m, value, stat, inAnyWar(state, country)) : 0
}

/** A country's meters' lines for `stat`, each with what its band gives now; none for no country. */
export function factionLines(
  state: GameState,
  rules: GameRules,
  country: string | null,
  stat: string,
): { meter: string; amount: Fixed }[] {
  if (country === null) return []
  const war = inAnyWar(state, country)
  const lines: { meter: string; amount: Fixed }[] = []
  for (const m of metersOf(rules, country)) {
    // A regional or covering meter's bands reach provinces, never the country.
    if (m.regional || m.covers) continue
    const value = state.factions[country]?.meters[m.id]?.value
    if (value === undefined) continue
    const amount = bandAmount(m, value, stat, war)
    if (amount !== 0) lines.push({ meter: m.id, amount })
  }
  return lines
}

/**
 * What `country`'s faction adds to `stat`: its meters' bands and its held bonuses, beside research's bonus
 * in each formula; 0 for no country.
 */
export function factionBonus(
  state: GameState,
  rules: GameRules,
  country: string | null,
  stat: string,
): Fixed {
  if (country === null) return 0
  const bands = factionLines(state, rules, country, stat).reduce((sum, l) => sum + l.amount, 0)
  return bands + (state.factions[country]?.bonuses[stat] ?? 0)
}

/**
 * The owner's regional and covering meters' lines for `stat` at `province`: what each regional one's band in
 * the province's region gives now, and each covering one's band where the province is a colony; none for an
 * unowned province, or in a region a meter has no value in.
 */
export function provinceFactionLines(
  state: GameState,
  rules: GameRules,
  province: string,
  stat: string,
): { meter: string; amount: Fixed }[] {
  const owner = state.provinces[province]?.owner
  if (!owner) return []
  // Most factions have no meter reaching provinces: answer before looking the province up.
  const reaching = metersOf(rules, owner).filter((m) => m.regional || m.covers)
  if (reaching.length === 0) return []
  const region = rules.provinces.find((p) => p.key === province)?.region
  if (region === undefined) return []
  const war = inAnyWar(state, owner)
  const lines: { meter: string; amount: Fixed }[] = []
  for (const m of reaching) {
    if (m.covers && !isColony(state, rules, province)) continue
    const current = state.factions[owner]?.meters[m.id]
    const value = m.regional ? current?.regions?.[region] : current?.value
    if (value === undefined) continue
    const amount = bandAmount(m, value, stat, war)
    if (amount !== 0) lines.push({ meter: m.id, amount })
  }
  return lines
}

/** What the owner's regional and covering meters add to `stat` at `province`; 0 for an unowned one. */
export function provinceFactionBonus(
  state: GameState,
  rules: GameRules,
  province: string,
  stat: string,
): Fixed {
  return provinceFactionLines(state, rules, province, stat).reduce((sum, l) => sum + l.amount, 0)
}

/**
 * What moves `meter` this month: its drift, each input, and its lean while it runs; zeros left out. A
 * regional meter's in `region`.
 */
export function meterCauses(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
  region: string | null = null,
): { cause: string; amount: Fixed }[] {
  const m = meterRules(rules, country, meter)
  if (!m) return []
  const causes: { cause: string; amount: Fixed }[] = []
  const scale = state.factions[country]?.meters[meter]?.driftPercent ?? ONE
  const drift = mul(m.drift, scale)
  if (drift !== 0) causes.push({ cause: 'drift', amount: drift })
  for (const input of m.inputs) {
    const formula = METER_INPUTS[input.kind] as (
      s: GameState,
      r: GameRules,
      c: string,
      i: MeterInput,
      region: string | null,
    ) => Fixed
    const amount = formula(state, rules, country, input, region)
    if (amount !== 0) causes.push({ cause: input.kind, amount })
  }
  const lean = state.factions[country]?.meters[meter]?.lean
  if (lean && state.day < lean.until && lean.perMonth !== 0) {
    causes.push({ cause: 'lean', amount: lean.perMonth })
  }
  return causes
}

/**
 * On the 1st: every country's meters move by their causes, held to their range, in list order (a country
 * holding no land is skipped); a lean past its day ends. A
 * regional meter first follows the land: a region no longer held is dropped, and one newly held starts at its
 * regained value, moving from the next 1st; then each region moves by its own causes. Then each meter's
 * triggers act on its new value, a regional meter's once for each region.
 */
export function metersMonth(state: GameState, rules: GameRules): GameState {
  let s = state
  const held = new Set<string>()
  for (const p of Object.values(state.provinces)) if (p.owner) held.add(p.owner)
  for (const country of rules.countries) {
    if (held.has(country)) s = countryMetersMonth(s, rules, country)
  }
  return s
}

/** `country`'s meters on the 1st, as `metersMonth` says. */
function countryMetersMonth(state: GameState, rules: GameRules, country: string): GameState {
  const here = state.factions[country]
  const list = metersOf(rules, country)
  if (!here || list.length === 0) return state
  const meters = { ...here.meters }
  const step = (m: MeterRules, from: Fixed, region: string | null): Fixed => {
    const change = meterCauses(state, rules, country, m.id, region).reduce(
      (sum, c) => sum + c.amount,
      0,
    )
    return Math.min(m.max, Math.max(m.min, from + change))
  }
  for (const m of list) {
    const current = meters[m.id]
    if (!current) continue
    const lean = current.lean && state.day < current.lean.until ? current.lean : null
    if (!m.regional) {
      meters[m.id] = { ...current, value: step(m, current.value, null), lean }
      continue
    }
    const held = coveredRegions(rules, m, (p) => state.provinces[p]?.owner === country)
    const regions: Record<string, Fixed> = {}
    for (const region of held) {
      const before = current.regions?.[region]
      regions[region] = before === undefined ? m.regional.regained : step(m, before, region)
    }
    const moved = regionalState(m, regions, lean)
    meters[m.id] =
      current.driftPercent === undefined ? moved : { ...moved, driftPercent: current.driftPercent }
  }
  let s: GameState = { ...state, factions: { ...state.factions, [country]: { ...here, meters } } }
  for (const m of list) {
    const current = meters[m.id]
    if (!current) continue
    const values: [Fixed, string | null][] = m.regional
      ? Object.entries(current.regions ?? {}).map(([r, v]) => [v, r])
      : [[current.value, null]]
    // Each input's cost where it moved the meter this month: a region new today moved nothing.
    for (const input of m.inputs) {
      const cost = METER_INPUT_COSTS[input.kind] as
        | ((
            s: GameState,
            r: GameRules,
            c: string,
            i: MeterInput,
            region: string | null,
          ) => GameState)
        | undefined
      if (!cost) continue
      for (const [, region] of values) {
        if (region !== null && here.meters[m.id]?.regions?.[region] === undefined) continue
        s = cost(s, rules, country, input, region)
      }
    }
    for (const trigger of m.triggers) {
      const act = METER_TRIGGERS[trigger.kind] as (
        s: GameState,
        r: GameRules,
        c: string,
        t: MeterTrigger,
        v: Fixed,
        region: string | null,
      ) => GameState
      for (const [value, region] of values) s = act(s, rules, country, trigger, value, region)
    }
  }
  // This month's colony work is spent: the tally starts again.
  const after = s.factions[country]
  if (after?.tally) {
    s = {
      ...s,
      factions: { ...s.factions, [country]: { ...after, tally: { built: 0, settled: 0 } } },
    }
  }
  return s
}

/**
 * The game with `country`'s `meter` moved by `amount`, held to its range; a regional meter's in `region`
 * only, its value following the lowest. Nothing for a region the meter has no value in.
 */
export function moveMeter(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
  amount: Fixed,
  region: string | null,
): GameState {
  const m = meterRules(rules, country, meter)
  const here = state.factions[country]
  const current = here?.meters[meter]
  if (!m || !here || !current) return state
  const clamp = (v: Fixed) => Math.min(m.max, Math.max(m.min, v + amount))
  let next: MeterState
  if (m.regional) {
    const before = region === null ? undefined : current.regions?.[region]
    if (before === undefined || region === null) return state
    next = regionalState(m, { ...current.regions, [region]: clamp(before) }, current.lean)
  } else {
    next = { ...current, value: clamp(current.value) }
  }
  let s: GameState = {
    ...state,
    factions: {
      ...state.factions,
      [country]: { ...here, meters: { ...here.meters, [meter]: next } },
    },
  }
  // A cap on slaves holds at once, not on the next 1st.
  for (const trigger of m.triggers) {
    if (trigger.kind === 'slaveCap') {
      s = METER_TRIGGERS.slaveCap(s, rules, country, trigger, next.value, region)
    }
  }
  return s
}

/**
 * On the 1st, after the meters: each raid's victims this month that it is at peace with lose the faction's
 * peace-raid relation with the raider, once per raid; then every raid's records clear.
 */
export function closeRaids(state: GameState, rules: GameRules): GameState {
  const records = Object.values(state.navy.raided)
  if (records.length === 0) return state
  let s = state
  for (const raid of records) {
    for (const victim of raid.took) {
      if (!atWar(s, raid.country, victim)) {
        s = withRelationChange(s, raid.country, victim, rules.factions.peaceRaidRelation)
      }
    }
  }
  return { ...s, navy: { ...s.navy, raided: {} } }
}
