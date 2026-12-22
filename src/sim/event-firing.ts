import { aiChoice } from './ai-choices'
import { daysInYear, fromDayNumber } from './calendar'
import { nextFloat } from './dice'
import type { CountryState, EventTargets } from './economy-state'
import { outsideEconomy } from './economy-state'
import { applyEffects, conditionHolds, mostRestless } from './event-effects'
import type { Effect, EventOption, GameEvent } from './event-rules'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { rollNewcomer, snapshot } from './succession'
import type { Person } from './dynasty'
import { eventOptionProblem } from './plots'
import { whoMatches } from './faction-rules'

// Events happening: each day every country may get one, drawn by weight from those that can happen. The
// player's wait for an answer; every other country takes the event's default at once.

/**
 * The option another country takes: the default, or the first it can take when it can't take the default
 * (unaffordable, or its conditions unmet).
 */
export function defaultChoice(
  state: GameState,
  rules: GameRules,
  country: string,
  event: GameEvent,
  targets: EventTargets,
): EventOption {
  const affordable = (o: EventOption) =>
    eventOptionProblem(state, rules, country, targets, o) === null
  const chosen = event.options.find((o) => o.id === event.defaultOption)!
  if (affordable(chosen)) return chosen
  return event.options.find(affordable) ?? chosen
}

const cooldownKey = (event: GameEvent, province: string | null) =>
  event.scope === 'province' ? `${event.id}@${province}` : event.id

/** Whether `event` can happen to `country` now (in `province`, for a province event). */
function canFire(
  state: GameState,
  rules: GameRules,
  country: string,
  event: GameEvent,
  province: string | null,
): boolean {
  if (!whoMatches(rules, event.who, country)) return false
  const here = state.countries[country]!
  if ((here.cooldowns[cooldownKey(event, province)] ?? 0) > state.day) return false
  if (event.scope === 'province') {
    if (province === null) return false
    const rule = rules.provinces.find((p) => p.key === province)
    if (
      !rule ||
      state.provinces[province]!.owner !== country ||
      outsideEconomy(state.provinces[province]!)
    )
      return false
  }
  return event.conditions.every((c) => conditionHolds(state, rules, country, province, c))
}

/** The provinces where a province event could happen to `country` now. */
function provincesFor(
  state: GameState,
  rules: GameRules,
  country: string,
  event: GameEvent,
): string[] {
  return rules.provinces
    .filter(
      (p) =>
        state.provinces[p.key]!.owner === country && canFire(state, rules, country, event, p.key),
    )
    .map((p) => p.key)
}

const everyEffect = (event: GameEvent): Effect[] =>
  event.options.flatMap((o) =>
    o.effects.flatMap((e): Effect[] =>
      e.kind === 'gamble'
        ? e.outcomes.flatMap((out) => out.effects)
        : e.kind === 'repel'
          ? [...e.repelled.effects, ...e.raided.effects]
          : e.kind === 'raiders' || e.kind === 'estrangement'
            ? [...e.success.effects, ...e.failure.effects]
            : [e],
    ),
  )

/** Picks one of `list` with the game's dice. */
function pick<T>(state: GameState, list: readonly T[]): [T, GameState] {
  const [roll, dice] = nextFloat(state.dice)
  return [list[Math.floor(roll * list.length)]!, { ...state, dice }]
}

/**
 * The province, building and advisor post an event names, chosen as it fires; the person it was fired for;
 * and for a marriage offer, its matches of the ruler's opposite sex (each: name, age, birthday, trait).
 */
function targetsFor(
  state: GameState,
  rules: GameRules,
  country: string,
  event: GameEvent,
  at: string | null,
  person: string | null,
): [EventTargets, GameState] {
  let s = state
  const province = event.scope === 'province' ? at : mostRestless(s, rules, country)
  const effects = everyEffect(event)
  let building: string | null = null
  const usesBuilding = effects.some(
    (e) => e.kind === 'loseBuilding' || (e.kind === 'gold' && 'buildingShare' in e),
  )
  if (usesBuilding && province !== null) {
    const listed = event.conditions.flatMap((c) =>
      c.kind === 'hasBuilding' && c.in !== null ? c.in : [],
    )
    const buildings = s.provinces[province]!.buildings.filter(
      (b) => listed.length === 0 || listed.includes(b),
    )
    if (buildings.length > 0) [building, s] = pick(s, buildings)
  }
  let advisorType: string | null = null
  let advisor: string | null = null
  if (effects.some((e) => e.kind === 'advisorLeaves')) {
    const advisors = s.countries[country]!.advisors
    const hired = rules.advisors.types.map((t) => t.id).filter((t) => advisors[t])
    if (hired.length > 0) {
      ;[advisorType, s] = pick(s, hired)
      advisor = advisors[advisorType]!.id
    }
  }
  const matches: Person[] = []
  const dynasty = s.countries[country]!.dynasty
  const culture = rules.dynasty.realms[country]?.culture
  if (effects.some((e) => e.kind === 'marry') && dynasty && culture) {
    const sex = dynasty.ruler.sex === 'male' ? 'female' : 'male'
    let { dice } = s
    let { nextId } = dynasty
    for (let i = 0; i < rules.dynasty.marriage.matches; i++) {
      let match: Person
      ;[match, dice] = rollNewcomer(
        s,
        rules,
        culture,
        rules.dynasty.marriage.age,
        `${country}-${nextId++}`,
        sex,
        dice,
      )
      matches.push(match)
    }
    const here = s.countries[country]!
    s = {
      ...s,
      dice,
      countries: { ...s.countries, [country]: { ...here, dynasty: { ...dynasty, nextId } } },
    }
  }
  const family = s.countries[country]!.dynasty
  const found =
    family && person !== null
      ? [family.ruler, ...(family.spouse ? [family.spouse] : []), ...family.children].find(
          (p) => p.id === person,
        )
      : undefined
  const subject = family && found ? snapshot(rules, family, found, s.day) : null
  return [{ province, building, advisorType, advisor, person, subject, matches }, s]
}

/**
 * Fires `eventId` for `country` now, in `province` for a province event, about `person` for a family event:
 * the player's waits; others' resolve at once, with the AI's choice when it is on, else the default. Sets
 * the cooldown. Doesn't check whether it could fire.
 */
export function fireEvent(
  state: GameState,
  rules: GameRules,
  country: string,
  eventId: string,
  province: string | null,
  person: string | null = null,
): GameState {
  const event = rules.events.events.find((e) => e.id === eventId)
  if (!event) throw new Error(`no event "${eventId}"`)
  const [targets, fired] = targetsFor(state, rules, country, event, province, person)
  let s = fired
  const cooldown = s.day + monthsToDays(rules, event.cooldownMonths)
  const key = cooldownKey(event, targets.province)
  const edit = (c: CountryState): CountryState => ({
    ...c,
    cooldowns: { ...c.cooldowns, [key]: cooldown },
  })
  s = { ...s, countries: { ...s.countries, [country]: edit(s.countries[country]!) } }
  if (country === s.player) {
    const here = s.countries[country]!
    const waiting = {
      kind: 'event' as const,
      instance: `${event.id}-${s.day}-${here.pending.length}`,
      event: event.id,
      day: s.day,
      targets,
    }
    return {
      ...s,
      countries: { ...s.countries, [country]: { ...here, pending: [...here.pending, waiting] } },
    }
  }
  const option = s.ai
    ? aiChoice(s, rules, country, event, targets)
    : defaultChoice(s, rules, country, event, targets)
  return applyEffects(s, rules, country, targets, option.effects, { from: 'event', id: event.id })
    .state
}

/**
 * One roll for `country`: 1 in `oneInDays`, an event of weight above 0 among those `among` keeps that can happen now
 * fires, drawn by weight (a province event in one of its eligible provinces).
 */
function rollOne(
  state: GameState,
  rules: GameRules,
  id: string,
  oneInDays: number,
  among: (e: GameEvent) => boolean,
): GameState {
  const [roll, dice] = nextFloat(state.dice)
  let s = { ...state, dice }
  if (roll * oneInDays >= 1) return s
  // Weight 0: only the rules that own the event fire it.
  const possible = rules.events.events.filter(
    (e) =>
      e.weight > 0 &&
      among(e) &&
      (e.scope === 'country'
        ? canFire(s, rules, id, e, null)
        : provincesFor(s, rules, id, e).length > 0),
  )
  if (possible.length === 0) return s
  const [draw, afterDraw] = nextFloat(s.dice)
  s = { ...s, dice: afterDraw }
  const total = possible.reduce((sum, e) => sum + e.weight, 0)
  let running = 0
  let chosen = possible[possible.length - 1]!
  for (const e of possible) {
    running += e.weight
    if (draw * total < running) {
      chosen = e
      break
    }
  }
  let province: string | null = null
  if (chosen.scope === 'province') [province, s] = pick(s, provincesFor(s, rules, id, chosen))
  return fireEvent(s, rules, id, chosen.id, province)
}

/** The day's due spreads, then each country's shared roll and its named rolls, in country order. */
export function rollEvents(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const id of rules.countries) {
    const due = s.countries[id]!.spreads.filter((sp) => sp.day <= s.day)
    if (due.length > 0) {
      const here = s.countries[id]!
      s = {
        ...s,
        countries: {
          ...s.countries,
          [id]: { ...here, spreads: here.spreads.filter((sp) => sp.day > s.day) },
        },
      }
      for (const sp of due) {
        const event = rules.events.events.find((e) => e.id === sp.event)
        if (event && canFire(s, rules, id, event, sp.province)) {
          s = fireEvent(s, rules, id, event.id, sp.province)
        }
      }
    }

    // The shared roll, among the events that roll on no roll of their own; then each named roll its events name it
    // for.
    s = rollOne(s, rules, id, rules.events.oneInDays, (e) => e.roll === undefined)
    for (const [name, roll] of Object.entries(rules.events.rolls)) {
      const named = (e: GameEvent) => e.roll === name
      if (!rules.events.events.some((e) => named(e) && whoMatches(rules, e.who, id))) continue
      s = rollOne(s, rules, id, roll.oneInDays, named)
    }
  }
  return s
}

/**
 * For every country with land, in list order, each yearly event its `who` names scheduled on a day rolled
 * from `from` to the end of `from`'s year. Called at the start (from tomorrow) and each 1 January (from that
 * day).
 */
export function scheduleYearly(state: GameState, rules: GameRules, from: number): GameState {
  const yearlies = rules.events.events.filter((e) => e.yearly)
  if (yearlies.length === 0) return state
  const held = new Set<string>()
  for (const p of Object.values(state.provinces)) if (p.owner) held.add(p.owner)
  let s = state
  for (const country of rules.countries) {
    if (!held.has(country)) continue
    const events = yearlies.filter((e) => whoMatches(rules, e.who, country))
    if (events.length > 0) s = scheduleFor(s, rules, country, events, from)
  }
  return s
}

function scheduleFor(
  state: GameState,
  rules: GameRules,
  country: string,
  events: readonly GameEvent[],
  from: number,
): GameState {
  const here = state.countries[country]
  if (!here) return state
  const yearLength = daysInYear(rules.calendar)
  const end = fromDayNumber(rules.calendar, from).year * yearLength - 1
  let s = state
  const yearly: Record<string, number> = {}
  for (const e of events) {
    const [roll, dice] = nextFloat(s.dice)
    s = { ...s, dice }
    yearly[e.id] = from + Math.floor(roll * (end - from + 1))
  }
  return { ...s, countries: { ...s.countries, [country]: { ...here, yearly } } }
}

/** Every country's yearly events due today, in list order, each fired when it could happen now. */
export function yearlyDay(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const country of rules.countries) {
    for (const [id, day] of Object.entries(state.countries[country]?.yearly ?? {})) {
      if (day !== s.day) continue
      const event = rules.events.events.find((e) => e.id === id)
      if (event && canFire(s, rules, country, event, null))
        s = fireEvent(s, rules, country, id, null)
    }
  }
  return s
}
