import { nextFloat } from './dice'
import { withRelationChange } from './diplomacy'
import { conditionHolds } from './event-effects'
import { fireEvent } from './event-firing'
import { mulWide, ONE, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { civilWarProvinces } from './civil-war'
import { metersOf, type MeterInput, type MeterRules, type MeterTrigger } from './faction-rules'
import { startGreatRevolt } from './great-revolts'
import { isActive } from './trade'
import { atWar, sideOf } from './war'

// The meters' month and what their bands give. Only the player's country runs its meters: on each 1st they
// move by their drift, their inputs and any lean, held to their range. Every other country's stay at their
// start, and their bands give nothing.

/** Each input's change this month for `country`. */
export const METER_INPUTS: {
  [K in MeterInput['kind']]: (
    state: GameState,
    rules: GameRules,
    country: string,
    input: Extract<MeterInput, { kind: K }>,
  ) => Fixed
} = {
  perActiveTradeRoute: (state, rules, country, input) =>
    input.amount *
    state.trade.routes.filter((r) => r.owner === country && isActive(state, rules, r)).length,
  // While at war, once the decision is taken.
  warLean: (state, _rules, country, input) =>
    sideOf(state, country) !== null &&
    Object.hasOwn(state.countries[country]?.decisions ?? {}, input.decision)
      ? input.perMonth
      : 0,
  // Each of the country's raids that took anything this month.
  raids: (state, _rules, country, input) =>
    input.amount *
    Object.values(state.navy.operations).filter(
      (op) => op.country === country && op.kind === 'raid' && op.took.length > 0,
    ).length,
}

/** What each trigger does on the 1st with its meter's new value. */
export const METER_TRIGGERS: {
  [K in MeterTrigger['kind']]: (
    state: GameState,
    rules: GameRules,
    country: string,
    trigger: Extract<MeterTrigger, { kind: K }>,
    value: Fixed,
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

/** `country`'s value of `meter`, or null when it has no such meter. */
export function meterValue(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
): Fixed | null {
  if (!meterRules(rules, country, meter)) return null
  return state.factions[country]?.meters[meter]?.value ?? null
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

/** The player's meters' lines for `stat`, each with what its band gives now; none for anyone else. */
export function factionLines(
  state: GameState,
  rules: GameRules,
  country: string | null,
  stat: string,
): { meter: string; amount: Fixed }[] {
  if (country === null || country !== state.player) return []
  const war = sideOf(state, country) !== null
  const lines: { meter: string; amount: Fixed }[] = []
  for (const m of metersOf(rules, country)) {
    const value = state.factions[country]?.meters[m.id]?.value
    if (value === undefined) continue
    const amount = bandAmount(m, value, stat, war)
    if (amount !== 0) lines.push({ meter: m.id, amount })
  }
  return lines
}

/**
 * What `country`'s faction adds to `stat`: its meters' bands and its held bonuses, beside research's bonus
 * in each formula. Only the player's country gets any; 0 for every other and for none.
 */
export function factionBonus(
  state: GameState,
  rules: GameRules,
  country: string | null,
  stat: string,
): Fixed {
  if (country === null || country !== state.player) return 0
  const bands = factionLines(state, rules, country, stat).reduce((sum, l) => sum + l.amount, 0)
  return bands + (state.factions[country]?.bonuses[stat] ?? 0)
}

/** What moves `meter` this month: its drift, each input, and its lean while it runs; zeros left out. */
export function meterCauses(
  state: GameState,
  rules: GameRules,
  country: string,
  meter: string,
): { cause: string; amount: Fixed }[] {
  const m = meterRules(rules, country, meter)
  if (!m) return []
  const causes: { cause: string; amount: Fixed }[] = []
  if (m.drift !== 0) causes.push({ cause: 'drift', amount: m.drift })
  for (const input of m.inputs) {
    const formula = METER_INPUTS[input.kind] as (
      s: GameState,
      r: GameRules,
      c: string,
      i: MeterInput,
    ) => Fixed
    const amount = formula(state, rules, country, input)
    if (amount !== 0) causes.push({ cause: input.kind, amount })
  }
  const lean = state.factions[country]?.meters[meter]?.lean
  if (lean && state.day < lean.until && lean.perMonth !== 0) {
    causes.push({ cause: 'lean', amount: lean.perMonth })
  }
  return causes
}

/**
 * On the 1st: the player's meters move by their causes, held to their range; a lean past its day ends. Then
 * each meter's triggers act on its new value.
 */
export function metersMonth(state: GameState, rules: GameRules): GameState {
  const country = state.player
  if (country === null) return state
  const here = state.factions[country]
  const list = metersOf(rules, country)
  if (!here || list.length === 0) return state
  const meters = { ...here.meters }
  for (const m of list) {
    const current = meters[m.id]
    if (!current) continue
    const change = meterCauses(state, rules, country, m.id).reduce((sum, c) => sum + c.amount, 0)
    const value = Math.min(m.max, Math.max(m.min, current.value + change))
    const lean = current.lean && state.day < current.lean.until ? current.lean : null
    meters[m.id] = { value, lean }
  }
  let s: GameState = { ...state, factions: { ...state.factions, [country]: { ...here, meters } } }
  for (const m of list) {
    const value = meters[m.id]?.value
    if (value === undefined) continue
    for (const trigger of m.triggers) {
      const act = METER_TRIGGERS[trigger.kind] as (
        s: GameState,
        r: GameRules,
        c: string,
        t: MeterTrigger,
        v: Fixed,
      ) => GameState
      s = act(s, rules, country, trigger, value)
    }
  }
  return s
}

/**
 * On the 1st, after the meters: each raid's victims this month that it is at peace with lose the faction's
 * peace-raid relation with the raider, once per raid; then every raid's records clear.
 */
export function closeRaids(state: GameState, rules: GameRules): GameState {
  let s = state
  const operations = { ...state.navy.operations }
  let changed = false
  for (const op of Object.values(state.navy.operations)) {
    if (op.took.length === 0) continue
    for (const victim of op.took) {
      if (!atWar(s, op.country, victim)) {
        s = withRelationChange(s, op.country, victim, rules.factions.peaceRaidRelation)
      }
    }
    operations[op.id] = { ...op, took: [] }
    changed = true
  }
  return changed ? { ...s, navy: { ...s.navy, operations } } : s
}
