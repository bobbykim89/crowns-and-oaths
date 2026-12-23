import {
  FACTION_STATS,
  PROVINCE_STATS,
  fixed,
  percent,
  type Condition,
  type Decision,
  type Effect,
  type EventRules,
  type GameEvent,
  type PlainEffect,
  type TaskRules,
} from '../../sim'
import type {
  ConditionFile,
  DecisionsFile,
  EffectFile,
  EventFile,
  EventsConfigFile,
  PlainEffectFile,
  TasksFile,
} from './event-schemas'

// Events and decisions, turned into the rules' millionths, and the checks that span them and other files.

type Report = (file: string, field: string | null, message: string) => void

export const EVENT_FILES = {
  config: 'common/events.json',
  folder: 'common/events/',
  decisions: 'common/decisions.json',
  tasks: 'common/tasks.json',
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
    case 'meter':
      return {
        kind: c.kind,
        meter: c.meter,
        ...(c.atLeast === undefined ? {} : { atLeast: fixed(c.atLeast) }),
        ...(c.below === undefined ? {} : { below: fixed(c.below) }),
        ...(c.region === undefined ? {} : { region: c.region }),
      }
    case 'slaveShare':
      return {
        kind: c.kind,
        ...(c.atLeastPercent === undefined ? {} : { atLeast: percent(c.atLeastPercent) }),
        ...(c.belowPercent === undefined ? {} : { below: percent(c.belowPercent) }),
      }
    case 'hasRoute':
      return { kind: c.kind, partner: c.partner ?? null }
    case 'federation':
      return { kind: c.kind, country: c.country ?? null, is: c.is ?? true }
    case 'flag':
      return { kind: c.kind, id: c.id, is: c.is ?? true }
    case 'ownsRegions':
      return { kind: c.kind, regions: c.regions, every: c.every }
    default:
      return c
  }
}

/** Points kinds take Fixed points; tax and farming take a ratio; corruption is points of the rate. */
const POINTS_MODIFIERS = new Set(['stabilityTarget', 'localStability'])

function toPlainEffect(e: PlainEffectFile): PlainEffect {
  switch (e.kind) {
    case 'gold':
      if (e.months !== undefined) return { kind: 'gold', months: fixed(e.months) }
      if (e.amount !== undefined) return { kind: 'gold', amount: fixed(e.amount) }
      return { kind: 'gold', buildingShare: percent(e.buildingPercent!) }
    case 'meter':
      return {
        kind: e.kind,
        meter: e.meter,
        amount: fixed(e.amount),
        ...(e.lean ? { lean: { perMonth: fixed(e.lean.perMonth), months: e.lean.months } } : {}),
        ...(e.region === undefined ? {} : { region: e.region }),
      }
    case 'relation':
      return e.with === undefined
        ? { kind: e.kind, among: 'federation', amount: fixed(e.amount) }
        : { kind: e.kind, with: e.with, amount: fixed(e.amount) }
    case 'treaty':
      return { kind: e.kind, treaty: e.treaty, among: e.among }
    case 'goods':
    case 'equipment':
      return { kind: e.kind, amount: fixed(e.amount) }
    case 'regionModifier':
      return {
        kind: e.kind,
        country: e.country,
        region: e.region,
        modifier: e.modifier,
        amount: POINTS_MODIFIERS.has(e.modifier) ? fixed(e.amount) : percent(e.amount),
        months: e.months,
      }
    case 'meterDrift':
      return { kind: e.kind, meter: e.meter, percent: percent(e.percent) }
    case 'bonus':
      return {
        kind: e.kind,
        stat: e.stat,
        amount: e.percent !== undefined ? percent(e.percent) : fixed(e.add!),
      }
    case 'routeRelationship':
      return { kind: e.kind, partner: e.partner ?? null, amount: fixed(e.amount) }
    case 'stability':
      return { kind: e.kind, points: fixed(e.points) }
    case 'population':
    case 'slaves':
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
  if (e.kind === 'plot' || e.kind === 'declareWar' || e.kind === 'forcedPeace') return e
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
  if (e.kind === 'raiders') {
    const outcome = (o: typeof e.success) => ({ id: o.id, effects: o.effects.map(toPlainEffect) })
    return {
      kind: 'raiders',
      targets: e.targets,
      chance: percent(e.chancePercent),
      taxMonths: e.taxMonths,
      relation: fixed(e.relation),
      success: outcome(e.success),
      failure: outcome(e.failure),
      claimBelow: fixed(e.claimBelow),
    }
  }
  if (e.kind === 'estrangement') {
    const outcome = (o: typeof e.success) => ({ id: o.id, effects: o.effects.map(toPlainEffect) })
    return {
      kind: 'estrangement',
      targets: e.targets,
      chance: percent(e.chancePercent),
      convoyChance: percent(e.convoyChancePercent),
      relation: fixed(e.relation),
      exposed: fixed(e.exposed),
      claimBelow: fixed(e.claimBelow),
      success: outcome(e.success),
      failure: outcome(e.failure),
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
    options: e.options.map((o) => ({
      id: o.id,
      effects: o.effects.map(toEffect),
      ...(o.conditions ? { conditions: o.conditions.map(toCondition), blocked: o.blocked! } : {}),
    })),
    defaultOption: e.default,
    ...(e.yearly ? { yearly: true as const } : {}),
    ...(e.records ? { records: e.records } : {}),
    ...(e.roll ? { roll: e.roll } : {}),
  }
}

export function toTasks(file: TasksFile): TaskRules[] {
  return file.tasks.map((t) => ({
    id: t.id,
    months: t.months,
    condition:
      t.condition.kind === 'dominance'
        ? { ...t.condition, atLeast: fixed(t.condition.atLeast) }
        : t.condition,
    success: t.success.map(toEffect),
    failure: t.failure.map(toEffect),
  }))
}

export function toEventRules(
  config: EventsConfigFile,
  events: readonly EventFile[],
  tasks: readonly TaskRules[] = [],
): EventRules {
  return {
    oneInDays: config.oneInDays,
    rolls: config.rolls ?? {},
    minMonthOfTax: fixed(config.minMonthOfTaxGold),
    revolt: {
      localStability: fixed(config.revolt.localStability),
      months: config.revolt.months,
    },
    spreadDelayDays: config.spreadDelayDays,
    events: events.map(toEvent),
    tasks,
  }
}

export function toDecisions(file: DecisionsFile): Decision[] {
  return file.decisions.map((d) => ({
    id: d.id,
    who: d.who ?? null,
    conditions: d.conditions.map(toCondition),
    effects: d.effects.map(toEffect),
    cooldownMonths: d.cooldownMonths,
    ...(d.once ? { once: true as const } : {}),
  }))
}

/** The IDs events and decisions may name. */
export interface KnownIds {
  countries: ReadonlySet<string>
  factions: ReadonlySet<string>
  /** Every faction's meters. */
  meters: ReadonlySet<string>
  /** The meters that are regional. */
  regionalMeters: ReadonlySet<string>
  regions: ReadonlySet<string>
  decisions: ReadonlySet<string>
  tasks: ReadonlySet<string>
  /** The events config's named rolls. */
  rolls: ReadonlySet<string>
  taxLevels: ReadonlySet<string>
  harvests: ReadonlySet<string>
  buildings: ReadonlySet<string>
  plots: ReadonlySet<string>
  /** How many matches a marriage offer names. */
  matches: number
}

export function checkConditions(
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
    if (c.kind === 'meter' && !known.meters.has(c.meter)) {
      report(file, path, `unknown meter "${c.meter}"`)
    }
    if (c.kind === 'holdsIn' && !known.countries.has(c.country)) {
      report(file, path, `unknown country "${c.country}"`)
    }
    const regions =
      c.kind === 'inRegion'
        ? c.in
        : c.kind === 'meter' && c.region
          ? [c.region]
          : c.kind === 'ownsRegions'
            ? c.regions
            : c.kind === 'holdsIn'
              ? [c.region]
              : []
    for (const region of regions) {
      if (!known.regions.has(region)) report(file, path, `unknown region "${region}"`)
    }
    if (c.kind === 'hasDecision' && !known.decisions.has(c.decision)) {
      report(file, path, `unknown decision "${c.decision}"`)
    }
    if (c.kind === 'hasRoute' && c.partner !== undefined) {
      checkCountryOrFaction(c.partner, known, file, path, report)
    }
    if (c.kind === 'federation' && c.country !== undefined && !known.countries.has(c.country)) {
      report(file, path, `unknown country "${c.country}"`)
    }
  }
}

function checkCountryOrFaction(
  id: string,
  known: KnownIds,
  file: string,
  path: string,
  report: Report,
): void {
  if (!known.countries.has(id) && !known.factions.has(id)) {
    report(file, path, `unknown country or faction "${id}"`)
  }
}

function checkEffects(
  effects: readonly EffectFile[],
  known: KnownIds,
  file: string,
  path: string,
  report: Report,
  /** A country event or decision has no province to take a region from. */
  scope: 'country' | 'province',
): void {
  for (const e of effects) {
    if (e.kind === 'gamble') {
      for (const o of e.outcomes) checkEffects(o.effects, known, file, path, report, scope)
    }
    if (e.kind === 'repel') {
      for (const o of [e.repelled, e.raided])
        checkEffects(o.effects, known, file, path, report, scope)
    }
    if (e.kind === 'raiders' || e.kind === 'estrangement') {
      for (const o of [e.success, e.failure])
        checkEffects(o.effects, known, file, path, report, scope)
      e.targets.forEach((id, i) => {
        if (!known.countries.has(id) && !known.factions.has(id)) {
          report(file, `${path}.targets.${i}`, `unknown country or faction "${id}"`)
        }
      })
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
    if (e.kind === 'meter' && !known.meters.has(e.meter)) {
      report(file, path, `unknown meter "${e.meter}"`)
    }
    if (e.kind === 'meter' && e.region !== undefined && !known.regions.has(e.region)) {
      report(file, path, `unknown region "${e.region}"`)
    }
    if (
      e.kind === 'meter' &&
      e.region === undefined &&
      scope === 'country' &&
      known.regionalMeters.has(e.meter)
    ) {
      report(file, path, `${e.meter} is regional: a country event must name its region`)
    }
    if (e.kind === 'relation' && e.with !== undefined) {
      checkCountryOrFaction(e.with, known, file, path, report)
    }
    if (e.kind === 'routeRelationship' && e.partner !== undefined) {
      checkCountryOrFaction(e.partner, known, file, path, report)
    }
    if (e.kind === 'claim') checkCountryOrFaction(e.on, known, file, path, report)
    if (e.kind === 'regionModifier' && !known.countries.has(e.country)) {
      report(file, path, `unknown country "${e.country}"`)
    }
    if (
      (e.kind === 'regionModifier' || e.kind === 'coreTime' || e.kind === 'cores') &&
      !known.regions.has(e.region)
    ) {
      report(file, path, `unknown region "${e.region}"`)
    }
    if (e.kind === 'meterDrift' && !known.meters.has(e.meter)) {
      report(file, path, `unknown meter "${e.meter}"`)
    }
    if (e.kind === 'task' && !known.tasks.has(e.task)) {
      report(file, path, `unknown task "${e.task}"`)
    }
    if ((e.kind === 'declareWar' || e.kind === 'embargo') && !known.countries.has(e.on)) {
      report(file, path, `unknown country "${e.on}"`)
    }
    if (e.kind === 'bonus') {
      const kind = FACTION_STATS[e.stat]
      if (kind === undefined || PROVINCE_STATS.has(e.stat)) {
        report(file, path, `"${e.stat}" is not a stat a faction can change`)
      } else if ((e.percent !== undefined) !== (kind === 'percent')) {
        report(file, path, `"${e.stat}" takes ${kind === 'percent' ? 'percent' : 'add'}`)
      }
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
  for (const id of who ?? []) checkCountryOrFaction(id, known, file, path, report)
}

/** Every name an event uses must exist in the other files. */
export function checkEvents(
  file: string,
  events: readonly EventFile[],
  known: KnownIds,
  report: Report,
): void {
  events.forEach((e, i) => {
    if (e.roll !== undefined && !known.rolls.has(e.roll)) {
      report(file, `events.${i}`, `unknown roll "${e.roll}"`)
    }
    checkWho(e.who, known, file, `events.${i}.who`, report)
    checkConditions(e.conditions, known, file, `events.${i}.conditions`, report)
    e.options.forEach((o, j) => {
      checkEffects(o.effects, known, file, `events.${i}.options.${j}.effects`, report, e.scope)
      checkConditions(
        o.conditions ?? [],
        known,
        file,
        `events.${i}.options.${j}.conditions`,
        report,
      )
    })
  })
}

export function checkDecisions(file: DecisionsFile, known: KnownIds, report: Report): void {
  file.decisions.forEach((d, i) => {
    checkWho(d.who, known, EVENT_FILES.decisions, `decisions.${i}.who`, report)
    checkConditions(d.conditions, known, EVENT_FILES.decisions, `decisions.${i}.conditions`, report)
    checkEffects(
      d.effects,
      known,
      EVENT_FILES.decisions,
      `decisions.${i}.effects`,
      report,
      'country',
    )
  })
}

/** Every name a task uses must exist in the other files. */
export function checkTasks(file: TasksFile, known: KnownIds, report: Report): void {
  file.tasks.forEach((t, i) => {
    const c = t.condition
    const country = c.kind === 'dominance' ? c.touching : c.kind === 'armyIn' ? c.country : null
    if (country !== null && !known.countries.has(country)) {
      report(EVENT_FILES.tasks, `tasks.${i}.condition`, `unknown country "${country}"`)
    }
    checkEffects(t.success, known, EVENT_FILES.tasks, `tasks.${i}.success`, report, 'country')
    checkEffects(t.failure, known, EVENT_FILES.tasks, `tasks.${i}.failure`, report, 'country')
  })
}

/** The English keys events and decisions need. */
/** The texts `effects` name, nested ones included: each notice's title and text, each style's name. */
function noticeKeys(effects: readonly EffectFile[]): string[] {
  return effects.flatMap((e) =>
    e.kind === 'notice'
      ? [`notice.${e.id}.title`, `notice.${e.id}.text`]
      : e.kind === 'style'
        ? [
            `country.${e.name}.name`,
            ...['ruler', 'spouse', 'child'].flatMap((role) =>
              ['male', 'female'].map((sex) => `ui.title.${e.titles}.${role}.${sex}`),
            ),
          ]
        : e.kind === 'gamble'
          ? e.outcomes.flatMap((o) => noticeKeys(o.effects))
          : e.kind === 'repel'
            ? [...noticeKeys(e.repelled.effects), ...noticeKeys(e.raided.effects)]
            : e.kind === 'raiders' || e.kind === 'estrangement'
              ? [...noticeKeys(e.success.effects), ...noticeKeys(e.failure.effects)]
              : [],
  )
}

export function eventTextKeys(
  events: readonly EventFile[],
  decisions: DecisionsFile | undefined,
  tasks?: TasksFile | undefined,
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
              : eff.kind === 'raiders' || eff.kind === 'estrangement'
                ? [eff.success, eff.failure]
                : eff.kind === 'declareWar'
                  ? [{ id: 'atWar' }, { id: 'truce' }]
                  : eff.kind === 'forcedPeace'
                    ? [{ id: 'noWar' }]
                    : []
          ).map((out) => `event.${e.id}.outcome.${out.id}`),
        ),
      ),
      // A blocked option's reason.
      ...e.options.flatMap((o) => (o.blocked === undefined ? [] : [o.blocked])),
      ...e.options.flatMap((o) => noticeKeys(o.effects)),
    ]),
    ...(decisions?.decisions.flatMap((d) => [
      `decision.${d.id}.name`,
      `decision.${d.id}.text`,
      ...noticeKeys(d.effects),
    ]) ?? []),
    ...(tasks?.tasks.flatMap((t) => [
      `task.${t.id}.name`,
      // A gamble's outcomes, told in the task's notice.
      ...[...t.success, ...t.failure].flatMap((eff) =>
        eff.kind === 'gamble' ? eff.outcomes.map((out) => `task.${t.id}.outcome.${out.id}`) : [],
      ),
      ...noticeKeys(t.success),
      ...noticeKeys(t.failure),
    ]) ?? []),
  ]
}
