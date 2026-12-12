import {
  fixed,
  percent,
  type Condition,
  type Decision,
  type Effect,
  type EventRules,
  type GameEvent,
  type PlainEffect,
} from '../../sim'
import type {
  ConditionFile,
  DecisionsFile,
  EffectFile,
  EventFile,
  EventsConfigFile,
  PlainEffectFile,
} from './event-schemas'

// Events and decisions, turned into the rules' millionths, and the checks that span them and other files.

type Report = (file: string, field: string | null, message: string) => void

export const EVENT_FILES = {
  config: 'common/events.json',
  folder: 'common/events/',
  decisions: 'common/decisions.json',
} as const

export function toCondition(c: ConditionFile): Condition {
  switch (c.kind) {
    case 'stabilityBelow':
    case 'stabilityAtLeast':
    case 'localStabilityBelow':
      return { kind: c.kind, points: fixed(c.points) }
    case 'corruptionAtLeast':
      return { kind: c.kind, share: percent(c.percent) }
    case 'hasBuilding':
      return { kind: c.kind, in: c.in ?? null }
    case 'anyOf':
      return { kind: c.kind, conditions: c.conditions.map(toCondition) }
    default:
      return c
  }
}

/** Points kinds take Fixed points; tax and farming take a ratio; corruption is points of the rate. */
const POINTS_MODIFIERS = new Set(['stabilityTarget', 'localStability'])

function toPlainEffect(e: PlainEffectFile): PlainEffect {
  switch (e.kind) {
    case 'gold':
      return e.months !== undefined
        ? { kind: 'gold', months: fixed(e.months) }
        : { kind: 'gold', buildingShare: percent(e.buildingPercent!) }
    case 'stability':
      return { kind: e.kind, points: fixed(e.points) }
    case 'population':
      return { kind: e.kind, share: percent(e.percent) }
    case 'modifier':
      return {
        ...e,
        amount: POINTS_MODIFIERS.has(e.modifier) ? fixed(e.amount) : percent(e.amount),
      }
    case 'spread':
      return {
        kind: e.kind,
        chance: percent(e.percent),
        perInfrastructure: percent(e.percentPerInfrastructure ?? 0),
        halvedBy: e.halvedBy ?? null,
        min: percent(e.minPercent ?? 0),
      }
    default:
      return e
  }
}

export function toEffect(e: EffectFile): Effect {
  if (e.kind === 'plot') return e
  if (e.kind === 'repel') {
    const outcome = (o: typeof e.repelled) => ({ id: o.id, effects: o.effects.map(toPlainEffect) })
    return {
      kind: 'repel',
      perProtection: percent(e.percentPerProtection),
      dominance: fixed(e.dominanceAtLeast),
      repelled: outcome(e.repelled),
      raided: outcome(e.raided),
    }
  }
  if (e.kind === 'gamble') {
    return {
      kind: 'gamble',
      outcomes: e.outcomes.map((o) => ({
        id: o.id,
        chance: percent(o.chance),
        effects: o.effects.map(toPlainEffect),
      })),
    }
  }
  return toPlainEffect(e)
}

function toEvent(e: EventFile): GameEvent {
  return {
    id: e.id,
    scope: e.scope,
    who: e.who ?? null,
    conditions: e.conditions.map(toCondition),
    weight: e.weight,
    cooldownMonths: e.cooldownMonths,
    options: e.options.map((o) => ({ id: o.id, effects: o.effects.map(toEffect) })),
    defaultOption: e.default,
  }
}

export function toEventRules(config: EventsConfigFile, events: readonly EventFile[]): EventRules {
  return {
    oneInDays: config.oneInDays,
    minMonthOfTax: fixed(config.minMonthOfTaxGold),
    revolt: {
      localStability: fixed(config.revolt.localStability),
      months: config.revolt.months,
    },
    spreadDelayDays: config.spreadDelayDays,
    events: events.map(toEvent),
  }
}

export function toDecisions(file: DecisionsFile): Decision[] {
  return file.decisions.map((d) => ({
    id: d.id,
    who: d.who ?? null,
    conditions: d.conditions.map(toCondition),
    effects: d.effects.map(toEffect),
    cooldownMonths: d.cooldownMonths,
  }))
}

/** The IDs events and decisions may name. */
export interface KnownIds {
  countries: ReadonlySet<string>
  taxLevels: ReadonlySet<string>
  harvests: ReadonlySet<string>
  buildings: ReadonlySet<string>
  plots: ReadonlySet<string>
  /** How many matches a marriage offer names. */
  matches: number
}

function checkConditions(
  conditions: readonly ConditionFile[],
  known: KnownIds,
  file: string,
  path: string,
  report: Report,
): void {
  for (const c of conditions) {
    if (c.kind === 'anyOf') checkConditions(c.conditions, known, file, path, report)
    if (
      (c.kind === 'taxLevelAtLeast' || c.kind === 'taxLevelAtMost') &&
      !known.taxLevels.has(c.level)
    ) {
      report(file, path, `unknown tax level "${c.level}"`)
    }
    if (c.kind === 'harvest') {
      for (const id of c.in)
        if (!known.harvests.has(id)) report(file, path, `unknown harvest "${id}"`)
    }
    if (c.kind === 'hasBuilding') {
      for (const id of c.in ?? []) {
        if (!known.buildings.has(id)) report(file, path, `unknown building "${id}"`)
      }
    }
  }
}

function checkEffects(
  effects: readonly EffectFile[],
  known: KnownIds,
  file: string,
  path: string,
  report: Report,
): void {
  for (const e of effects) {
    if (e.kind === 'gamble') {
      for (const o of e.outcomes) checkEffects(o.effects, known, file, path, report)
    }
    if (e.kind === 'repel') {
      for (const o of [e.repelled, e.raided]) checkEffects(o.effects, known, file, path, report)
    }
    if (e.kind === 'spread' && e.halvedBy !== undefined && !known.buildings.has(e.halvedBy)) {
      report(file, path, `unknown building "${e.halvedBy}"`)
    }
    if (e.kind === 'plot' && !known.plots.has(e.plot)) {
      report(file, path, `unknown plot "${e.plot}"`)
    }
    if (e.kind === 'marry' && e.match >= known.matches) {
      report(file, path, `match ${e.match} is not one of the ${known.matches} matches`)
    }
  }
}

function checkWho(
  who: readonly string[] | undefined,
  known: KnownIds,
  file: string,
  path: string,
  report: Report,
) {
  for (const id of who ?? [])
    if (!known.countries.has(id)) report(file, path, `unknown country "${id}"`)
}

/** Every name an event uses must exist in the other files. */
export function checkEvents(
  file: string,
  events: readonly EventFile[],
  known: KnownIds,
  report: Report,
): void {
  events.forEach((e, i) => {
    checkWho(e.who, known, file, `events.${i}.who`, report)
    checkConditions(e.conditions, known, file, `events.${i}.conditions`, report)
    e.options.forEach((o, j) =>
      checkEffects(o.effects, known, file, `events.${i}.options.${j}.effects`, report),
    )
  })
}

export function checkDecisions(file: DecisionsFile, known: KnownIds, report: Report): void {
  file.decisions.forEach((d, i) => {
    checkWho(d.who, known, EVENT_FILES.decisions, `decisions.${i}.who`, report)
    checkConditions(d.conditions, known, EVENT_FILES.decisions, `decisions.${i}.conditions`, report)
    checkEffects(d.effects, known, EVENT_FILES.decisions, `decisions.${i}.effects`, report)
  })
}

/** The English keys events and decisions need. */
export function eventTextKeys(
  events: readonly EventFile[],
  decisions: DecisionsFile | undefined,
): string[] {
  return [
    ...events.flatMap((e) => [
      `event.${e.id}.title`,
      `event.${e.id}.text`,
      ...e.options.map((o) => `event.${e.id}.option.${o.id}`),
      ...e.options.flatMap((o) =>
        o.effects.flatMap((eff) =>
          (eff.kind === 'gamble'
            ? eff.outcomes
            : eff.kind === 'repel'
              ? [eff.repelled, eff.raided]
              : []
          ).map((out) => `event.${e.id}.outcome.${out.id}`),
        ),
      ),
    ]),
    ...(decisions?.decisions.flatMap((d) => [`decision.${d.id}.name`, `decision.${d.id}.text`]) ??
      []),
  ]
}
