import {
  FACTION_STATS,
  fixed,
  percent,
  PROVINCE_STATS,
  type BandEffect,
  type ColonizationRules,
  type FactionGoal,
  type FactionRules,
  type GoalCondition,
  type MeterInput,
  type MeterRules,
  type MeterTrigger,
} from '../../sim'
import { z } from '../zod'
import { toCondition } from './event-content'
import { conditionSchema } from './event-schemas'

// Factions from common/factions.json: each faction's meters, their bands, inputs and triggers, the great
// revolts' kinds, and who raids at peace. Countries name their faction in countries.json; a scenario may give
// a country its own meter starts (scenario.json's `meters`).

export const FACTION_FILE = 'common/factions.json'

type Report = (file: string, field: string | null, message: string) => void

const id = z.string().regex(/^[a-z][a-zA-Z0-9_]*$/)
const points = z.number()

const effectSchema = z.union([
  z.strictObject({
    stat: z.string(),
    percent: z.number(),
    to: z.number().optional(),
    atWar: z.literal(true).optional(),
  }),
  z.strictObject({
    stat: z.string(),
    add: z.number(),
    to: z.number().optional(),
    atWar: z.literal(true).optional(),
  }),
])
type EffectFile = z.infer<typeof effectSchema>

const inputSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('warLean'), decision: id, perMonth: points }),
  z.strictObject({ kind: z.literal('perActiveTradeRoute'), amount: points }),
  z.strictObject({ kind: z.literal('raids'), amount: points }),
  /** A regional meter's: `amount` a month while the region's slave share is above `abovePercent`. */
  z.strictObject({
    kind: z.literal('slaveShare'),
    abovePercent: z.number().min(0).max(100),
    amount: points,
  }),
  /** A regional meter's: `amount` while an idle, slave-free army holds the region; `lossesPercent` its cost. */
  z.strictObject({
    kind: z.literal('suppression'),
    amount: points,
    lossesPercent: z.number().min(0).max(100),
  }),
  /** A covering meter's: `amount` for each building finished in a colony this month. */
  z.strictObject({ kind: z.literal('colonyBuildings'), amount: points }),
  /** A covering meter's: `amount` for each colony settled this month. */
  z.strictObject({ kind: z.literal('coloniesSettled'), amount: points }),
  /** `amount` a month while the player's dominance over the colonial lanes averages below `below` points. */
  z.strictObject({ kind: z.literal('colonialLink'), below: points, amount: points }),
])

const triggerSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('civilWar'),
    above: points.optional(),
    below: points.optional(),
    cause: id,
  }),
  z.strictObject({
    kind: z.literal('event'),
    event: id,
    chancePercent: z.number().min(0).max(100),
    conditions: z.array(conditionSchema).default([]),
  }),
  /** At or below `atMost`, `cause` rises in every colony the country holds. */
  z.strictObject({ kind: z.literal('coloniesRise'), atMost: points, cause: id }),
  /** Each of the country's provinces holds at most value × `percentPerPoint` slaves; the rest go free. */
  z.strictObject({ kind: z.literal('slaveCap'), percentPerPoint: z.number().min(0).max(100) }),
  /** Below `below`, on a monthly chance, the member lowest in relation with the country leaves the federation. */
  z.strictObject({
    kind: z.literal('memberLeaves'),
    below: points,
    chancePercent: z.number().min(0).max(100),
  }),
  /** An allied member refuses the country's call below `belowRelation`, or while the meter is below `below`. */
  z.strictObject({
    kind: z.literal('membersRefuse'),
    belowRelation: points,
    below: points,
    change: points,
    /** While the country holds `flag`, its allied members join its war on `against` whatever they'd say. */
    pledge: z.strictObject({ flag: id, against: id }).optional(),
  }),
  /** A regional meter's: a region at or below `atMost` rises as the cause named for it. */
  z.strictObject({
    kind: z.literal('slaveRebellion'),
    atMost: points,
    causes: z.record(id, id),
  }),
])

const meterSchema = z.strictObject({
  id,
  min: points,
  max: points,
  start: points,
  drift: points.default(0),
  inputs: z.array(inputSchema).default([]),
  bands: z
    .array(
      z.strictObject({
        from: points,
        effects: z.array(effectSchema),
        /** A text, `meter.<id>.note.<place>`, names what the band does beyond its stats. */
        note: z.literal(true).optional(),
      }),
    )
    .min(1),
  triggers: z.array(triggerSchema).default([]),
  /** One value for each region its country holds land in, but `except`; a region gained later starts at `regained`. */
  regional: z
    .strictObject({
      except: z.array(id).default([]),
      starts: z.record(id, points).default({}),
      regained: points,
    })
    .optional(),
  /** Its bands reach only the country's colonies: its provinces in `regions`, or settled; `manpower` scales theirs. */
  covers: z
    .strictObject({ regions: z.array(id).min(1), manpower: z.boolean().default(false) })
    .optional(),
})

const share = z.number().min(0).max(100)

const slavesSchema = z.strictObject({
  /** The factions whose provinces keep slaves. */
  factions: z.array(id),
  /** The share of a free person's tax each slave's masters pay. */
  mastersTaxPercent: share,
  /** Production gained per share of slaves, in percent (50: +1% per 2%). */
  laborPercent: z.number().min(0),
  conquest: z.array(
    z.union([
      z.strictObject({ faction: id, percent: share }),
      z.strictObject({ faction: id, meter: id, percentPerPoint: z.number().min(0) }),
    ]),
  ),
  stability: z.array(
    z.strictObject({
      faction: id,
      abovePercent: share,
      stepPercent: z.number().gt(0),
      points: z.number(),
    }),
  ),
})

const coalSchema = z.strictObject({
  /** The factions whose player burns coal. */
  burners: z.array(id),
  /** Coal a regiment burns a day. */
  perRegiment: z.number().min(0),
  /** A unit's own burn a regiment a day. */
  perUnit: z.record(id, z.number().min(0)),
  /** Production and mobility gained at a fully met month, in percent. */
  productionPercent: z.number(),
  mobilityPercent: z.number(),
  /** A share met below this, in percent, is a shortage. */
  shortBelowPercent: share,
  /** Production in a shortage, in percent. */
  shortProductionPercent: z.number().max(0),
  /** The units that fight at half attack in a shortage. */
  weakUnits: z.array(id),
})

/** A faction's goal: its stars and its conditions, all of which must hold when the campaign ends. */
const goalSchema = z.strictObject({
  stars: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  conditions: z
    .array(
      z.discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('ownsRegion'), region: id }),
        z.strictObject({ kind: z.literal('holdsStart') }),
        z.strictObject({ kind: z.literal('meterAtLeast'), meter: id, value: points }),
        z.strictObject({ kind: z.literal('noColonyBrokeAway') }),
        z.strictObject({ kind: z.literal('laneDominance'), atLeast: points }),
        z.strictObject({ kind: z.literal('ownsStartOf'), country: id }),
        z.strictObject({ kind: z.literal('tookDecision'), decision: id }),
      ]),
    )
    .min(1),
})

export const factionsSchema = z.strictObject({
  factions: z.array(
    z.strictObject({ id, meters: z.array(meterSchema), goal: goalSchema.optional() }),
  ),
  raidsAtPeace: z.array(id).default([]),
  /** Relation lost a month per raid at peace that took from a country (a positive number). */
  peaceRaidRelation: z.number().min(0),
  causes: z.array(
    z.strictObject({
      id,
      to: id.nullable(),
      waitMonths: z.number().int().min(0),
      /** The wait instead when an army of the country stands in its regions as `waitMonths` ends. */
      garrisonWaitMonths: z.number().int().min(0).optional(),
      defectOneIn: z.number().int().min(0),
      /** A regional meter's reset names its region. */
      reset: z.strictObject({ meter: id, value: points, region: id.optional() }).nullable(),
    }),
  ),
  slaves: slavesSchema,
  coal: coalSchema,
  /**
   * The coalition against a runaway: a country of `faction` past `growth` × its starting provinces, or any
   * other holding `outsiderProvinces` of the faction's starting regions' provinces it did not start with;
   * every other country of the faction moves its relation by `relation` points and the bordering ones pact.
   * None when absent.
   */
  coalition: z
    .strictObject({
      faction: id,
      growth: z.number().min(1).max(100),
      relation: z.number().min(-100).max(0),
      outsiderProvinces: z.number().int().min(1),
    })
    .optional(),
  /**
   * Each 1 January the player of `faction` loses `percent` of its mainland's people to its colonies, `times`
   * as many while its stability is below `belowStability`. None when absent.
   */
  emigration: z
    .strictObject({
      faction: id,
      percent: z.number().min(0).max(100),
      belowStability: points,
      times: z.number().int().min(1),
    })
    .optional(),
  /**
   * Exploring and settling native land of `regions` next to a colony, for the player of one of `factions`:
   * gold and food at each stage's order, manpower (soldiers, who become settlers) to settle, months each.
   * Land of a `harder` terrain costs and takes `percent` more. The natives' `responses` roll by their
   * percents (adding up to 100): welcome scales the settling time by `settleTimePercent`, trade pays `gold`,
   * resist raises a regiment of natives per `natives.peoplePerRegiment` people. None when absent.
   */
  colonization: z
    .strictObject({
      factions: z.array(id).min(1),
      regions: z.array(id).min(1),
      explore: z.strictObject({
        gold: z.number().min(0),
        food: z.number().min(0),
        months: z.number().int().min(1),
      }),
      settle: z.strictObject({
        gold: z.number().min(0),
        food: z.number().min(0),
        months: z.number().int().min(1),
        manpower: z.number().int().min(0),
      }),
      harder: z.strictObject({ terrains: z.array(id), percent: z.number().min(0) }),
      responses: z
        .array(
          z.discriminatedUnion('id', [
            z.strictObject({
              id: z.literal('welcome'),
              percent: z.number().min(0).max(100),
              settleTimePercent: z.number().min(0).max(100).optional(),
            }),
            z.strictObject({
              id: z.literal('trade'),
              percent: z.number().min(0).max(100),
              gold: z.number().min(0).optional(),
            }),
            z.strictObject({ id: z.literal('resist'), percent: z.number().min(0).max(100) }),
          ]),
        )
        .min(1),
      natives: z.strictObject({ peoplePerRegiment: z.number().int().min(1) }),
    })
    .optional(),
})
export type FactionsFile = z.infer<typeof factionsSchema>

/** A band effect in millionths: a percent stat's amounts as ratios, an add stat's as points. */
function toEffect(e: EffectFile): BandEffect {
  const convert = 'percent' in e ? percent : fixed
  const amount = 'percent' in e ? e.percent : e.add
  return {
    stat: e.stat,
    amount: convert(amount),
    ...(e.to === undefined ? {} : { to: convert(e.to) }),
    ...(e.atWar ? { atWar: true as const } : {}),
  }
}

function toInput(i: z.infer<typeof inputSchema>): MeterInput {
  switch (i.kind) {
    case 'warLean':
      return { kind: 'warLean', decision: i.decision, perMonth: fixed(i.perMonth) }
    case 'perActiveTradeRoute':
    case 'raids':
    case 'colonyBuildings':
    case 'coloniesSettled':
      return { kind: i.kind, amount: fixed(i.amount) }
    case 'colonialLink':
      return { kind: i.kind, below: fixed(i.below), amount: fixed(i.amount) }
    case 'slaveShare':
      return { kind: i.kind, above: percent(i.abovePercent), amount: fixed(i.amount) }
    case 'suppression':
      return { kind: i.kind, amount: fixed(i.amount), losses: percent(i.lossesPercent) }
  }
}

function toTrigger(t: z.infer<typeof triggerSchema>): MeterTrigger {
  if (t.kind === 'coloniesRise') return { kind: t.kind, atMost: fixed(t.atMost), cause: t.cause }
  if (t.kind === 'slaveCap') return { kind: t.kind, perPoint: percent(t.percentPerPoint) }
  if (t.kind === 'memberLeaves') {
    return { kind: t.kind, below: fixed(t.below), chance: percent(t.chancePercent) }
  }
  if (t.kind === 'membersRefuse') {
    return {
      kind: t.kind,
      belowRelation: fixed(t.belowRelation),
      below: fixed(t.below),
      change: fixed(t.change),
      ...(t.pledge === undefined ? {} : { pledge: t.pledge }),
    }
  }
  if (t.kind === 'slaveRebellion') {
    return { kind: t.kind, atMost: fixed(t.atMost), causes: t.causes }
  }
  if (t.kind === 'event') {
    return {
      kind: 'event',
      event: t.event,
      chance: percent(t.chancePercent),
      conditions: t.conditions.map(toCondition),
    }
  }
  return {
    kind: 'civilWar',
    cause: t.cause,
    ...(t.above === undefined ? {} : { above: fixed(t.above) }),
    ...(t.below === undefined ? {} : { below: fixed(t.below) }),
  }
}

function toMeter(m: z.infer<typeof meterSchema>): MeterRules {
  return {
    id: m.id,
    min: fixed(m.min),
    max: fixed(m.max),
    start: fixed(m.start),
    drift: fixed(m.drift),
    inputs: m.inputs.map(toInput),
    bands: m.bands.map((b) => ({
      from: fixed(b.from),
      effects: b.effects.map(toEffect),
      ...(b.note ? { note: true as const } : {}),
    })),
    triggers: m.triggers.map(toTrigger),
    ...(m.regional
      ? {
          regional: {
            except: m.regional.except,
            starts: Object.fromEntries(
              Object.entries(m.regional.starts).map(([r, v]) => [r, fixed(v)]),
            ),
            regained: fixed(m.regional.regained),
          },
        }
      : {}),
    ...(m.covers ? { covers: { regions: m.covers.regions, manpower: m.covers.manpower } } : {}),
  }
}

export interface FactionCountry {
  id: string
  faction?: string | undefined
  dormant?: boolean | undefined
}

export function toFactionRules(
  file: FactionsFile,
  countries: readonly FactionCountry[],
  starts: Readonly<Record<string, Readonly<Record<string, number>>>>,
): FactionRules {
  return {
    of: Object.fromEntries(
      countries.filter((c) => c.faction !== undefined).map((c) => [c.id, c.faction!]),
    ),
    meters: Object.fromEntries(file.factions.map((f) => [f.id, f.meters.map(toMeter)])),
    starts: Object.fromEntries(
      Object.entries(starts).map(([country, meters]) => [
        country,
        Object.fromEntries(Object.entries(meters).map(([m, v]) => [m, fixed(v)])),
      ]),
    ),
    raidsAtPeace: file.raidsAtPeace,
    peaceRaidRelation: -fixed(file.peaceRaidRelation),
    causes: file.causes.map((c) => ({
      id: c.id,
      to: c.to,
      waitMonths: c.waitMonths,
      garrisonWaitMonths: c.garrisonWaitMonths ?? null,
      defectOneIn: c.defectOneIn,
      reset:
        c.reset === null
          ? null
          : {
              meter: c.reset.meter,
              value: fixed(c.reset.value),
              ...(c.reset.region === undefined ? {} : { region: c.reset.region }),
            },
    })),
    dormant: countries.filter((c) => c.dormant).map((c) => c.id),
    slaves: {
      factions: file.slaves.factions,
      mastersTax: percent(file.slaves.mastersTaxPercent),
      labor: percent(file.slaves.laborPercent),
      conquest: file.slaves.conquest.map((c) =>
        'percent' in c
          ? { faction: c.faction, share: percent(c.percent) }
          : { faction: c.faction, meter: c.meter, perPoint: percent(c.percentPerPoint) },
      ),
      stability: file.slaves.stability.map((r) => ({
        faction: r.faction,
        above: percent(r.abovePercent),
        step: percent(r.stepPercent),
        points: fixed(r.points),
      })),
    },
    coal: {
      burners: file.coal.burners,
      perRegiment: fixed(file.coal.perRegiment),
      perUnit: Object.fromEntries(
        Object.entries(file.coal.perUnit).map(([unit, burn]) => [unit, fixed(burn)]),
      ),
      production: percent(file.coal.productionPercent),
      mobility: percent(file.coal.mobilityPercent),
      shortBelow: percent(file.coal.shortBelowPercent),
      shortProduction: percent(file.coal.shortProductionPercent),
      weakUnits: file.coal.weakUnits,
    },
    coalition:
      file.coalition === undefined
        ? null
        : {
            faction: file.coalition.faction,
            growth: fixed(file.coalition.growth),
            relation: fixed(file.coalition.relation),
            outsiderProvinces: file.coalition.outsiderProvinces,
          },
    emigration:
      file.emigration === undefined
        ? null
        : {
            faction: file.emigration.faction,
            share: percent(file.emigration.percent),
            belowStability: fixed(file.emigration.belowStability),
            times: file.emigration.times,
          },
    colonization: file.colonization ? toColonization(file.colonization) : null,
    goals: Object.fromEntries(
      file.factions.flatMap((f) => (f.goal ? [[f.id, toGoal(f.goal)]] : [])),
    ),
  }
}

type GoalFile = NonNullable<FactionsFile['factions'][number]['goal']>

function toGoal(goal: GoalFile): FactionGoal {
  return {
    stars: goal.stars,
    conditions: goal.conditions.map((c): GoalCondition => {
      if (c.kind === 'meterAtLeast') return { ...c, value: fixed(c.value) }
      if (c.kind === 'laneDominance') return { ...c, atLeast: fixed(c.atLeast) }
      return c
    }),
  }
}

/** Every region, country, meter and decision a goal names must exist (a set is null while its file is broken). */
export function checkGoals(
  file: FactionsFile,
  known: {
    regions: ReadonlySet<string> | null
    countries: ReadonlySet<string>
    decisions: ReadonlySet<string> | null
  },
  report: Report,
): void {
  file.factions.forEach((f, fi) => {
    const meters = new Set(f.meters.map((m) => m.id))
    f.goal?.conditions.forEach((c, ci) => {
      const at = `factions.${fi}.goal.conditions.${ci}`
      if (c.kind === 'ownsRegion' && known.regions && !known.regions.has(c.region)) {
        report(FACTION_FILE, at, `${f.id}: unknown region "${c.region}"`)
      }
      if (c.kind === 'ownsStartOf' && !known.countries.has(c.country)) {
        report(FACTION_FILE, at, `${f.id}: unknown country "${c.country}"`)
      }
      if (c.kind === 'meterAtLeast' && !meters.has(c.meter)) {
        report(FACTION_FILE, at, `${f.id}: unknown meter "${c.meter}"`)
      }
      if (c.kind === 'tookDecision' && known.decisions && !known.decisions.has(c.decision)) {
        report(FACTION_FILE, at, `${f.id}: unknown decision "${c.decision}"`)
      }
    })
  })
}

function toColonization(c: NonNullable<FactionsFile['colonization']>): ColonizationRules {
  return {
    factions: c.factions,
    regions: c.regions,
    explore: { gold: fixed(c.explore.gold), food: fixed(c.explore.food), months: c.explore.months },
    settle: {
      gold: fixed(c.settle.gold),
      food: fixed(c.settle.food),
      months: c.settle.months,
      manpower: c.settle.manpower,
    },
    harder: { terrains: c.harder.terrains, percent: percent(c.harder.percent) },
    responses: c.responses.map((r) => ({
      id: r.id,
      chance: percent(r.percent),
      ...('settleTimePercent' in r && r.settleTimePercent !== undefined
        ? { settleTime: percent(r.settleTimePercent) }
        : {}),
      ...('gold' in r && r.gold !== undefined ? { gold: fixed(r.gold) } : {}),
    })),
    natives: { peoplePerRegiment: c.natives.peoplePerRegiment },
  }
}

/** Each region's starting slave share, as a ratio. */
export function toSlaveShares(shares: Readonly<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(Object.entries(shares).map(([region, p]) => [region, percent(p)]))
}

/** A scenario's slave shares must name known regions. */
export function checkSlaveShares(
  shares: Readonly<Record<string, number>>,
  regions: ReadonlySet<string>,
  report: Report,
): void {
  for (const region of Object.keys(shares)) {
    if (!regions.has(region)) {
      report('scenarios/149/scenario.json', 'slaves', `unknown region "${region}"`)
    }
  }
}

/** The mistakes Zod can't see: names that must match, bands that must rise, starts in range. */
export function checkFactions(
  file: FactionsFile,
  countries: readonly FactionCountry[],
  starts: Readonly<Record<string, Readonly<Record<string, number>>>>,
  /** Every event's ID, or null while an event file is broken (it would hide its events). */
  events: ReadonlySet<string> | null,
  /** Every region's ID, or null while the regions file is broken. */
  regions: ReadonlySet<string> | null,
  report: Report,
): void {
  const factions = new Set(file.factions.map((f) => f.id))
  for (const c of countries) {
    if (c.faction !== undefined && !factions.has(c.faction)) {
      report('common/countries.json', 'countries', `${c.id}: unknown faction "${c.faction}"`)
    }
  }
  const causes = new Set(file.causes.map((c) => c.id))
  const known = new Set(countries.map((c) => c.id))
  file.factions.forEach((f, fi) => {
    f.meters.forEach((m, mi) => {
      const at = `factions.${fi}.meters.${mi}`
      if (m.min >= m.max) report(FACTION_FILE, at, `${m.id}: min must be below max`)
      if (m.start < m.min || m.start > m.max) {
        report(FACTION_FILE, at, `${m.id}: start ${m.start} is outside ${m.min}-${m.max}`)
      }
      if (m.bands[0]!.from !== m.min) {
        report(FACTION_FILE, at, `${m.id}: the first band must start at its min, ${m.min}`)
      }
      for (let i = 1; i < m.bands.length; i++) {
        if (m.bands[i]!.from <= m.bands[i - 1]!.from) {
          report(FACTION_FILE, `${at}.bands`, `${m.id}: bands must rise`)
          break
        }
      }
      if (m.covers && regions !== null) {
        for (const r of m.covers.regions) {
          if (!regions.has(r)) report(FACTION_FILE, `${at}.covers`, `unknown region "${r}"`)
        }
      }
      if (m.regional && regions !== null) {
        for (const r of [...m.regional.except, ...Object.keys(m.regional.starts)]) {
          if (!regions.has(r)) report(FACTION_FILE, `${at}.regional`, `unknown region "${r}"`)
        }
      }
      for (const band of m.bands) {
        for (const e of band.effects) {
          if (PROVINCE_STATS.has(e.stat) && !m.regional && !m.covers) {
            report(
              FACTION_FILE,
              `${at}.bands`,
              `${m.id}: "${e.stat}" is only for a regional or covering meter`,
            )
          }
          const kind = FACTION_STATS[e.stat]
          if (kind === undefined) {
            report(FACTION_FILE, `${at}.bands`, `"${e.stat}" is not a stat a faction can change`)
          } else if ('percent' in e !== (kind === 'percent')) {
            report(
              FACTION_FILE,
              `${at}.bands`,
              `"${e.stat}" takes ${kind === 'percent' ? 'percent' : 'add'}`,
            )
          }
        }
      }
      for (const t of m.triggers) {
        if ((t.kind === 'civilWar' || t.kind === 'coloniesRise') && !causes.has(t.cause)) {
          report(FACTION_FILE, `${at}.triggers`, `unknown cause "${t.cause}"`)
        }
        if (t.kind === 'membersRefuse' && t.pledge && !known.has(t.pledge.against)) {
          report(FACTION_FILE, `${at}.triggers`, `unknown country "${t.pledge.against}"`)
        }
        if (t.kind === 'event' && events !== null && !events.has(t.event)) {
          report(FACTION_FILE, `${at}.triggers`, `unknown event "${t.event}"`)
        }
        if (t.kind === 'slaveRebellion') {
          for (const [region, cause] of Object.entries(t.causes)) {
            if (!causes.has(cause))
              report(FACTION_FILE, `${at}.triggers`, `unknown cause "${cause}"`)
            if (regions !== null && !regions.has(region)) {
              report(FACTION_FILE, `${at}.triggers`, `unknown region "${region}"`)
            }
          }
        }
      }
    })
  })
  // A cause wakes a dormant country, or hands its provinces to one that exists (Eccitia's Free Tribes).
  file.causes.forEach((c, i) => {
    if (c.to !== null && !known.has(c.to)) {
      report(FACTION_FILE, `causes.${i}`, `unknown country "${c.to}"`)
    }
  })
  for (const r of file.raidsAtPeace) {
    if (!factions.has(r)) report(FACTION_FILE, 'raidsAtPeace', `unknown faction "${r}"`)
  }
  if (file.emigration && !factions.has(file.emigration.faction)) {
    report(FACTION_FILE, 'emigration', `unknown faction "${file.emigration.faction}"`)
  }
  if (file.colonization) {
    for (const f of file.colonization.factions) {
      if (!factions.has(f)) report(FACTION_FILE, 'colonization', `unknown faction "${f}"`)
    }
    for (const r of file.colonization.regions) {
      if (regions !== null && !regions.has(r)) {
        report(FACTION_FILE, 'colonization', `unknown region "${r}"`)
      }
    }
    const chances = file.colonization.responses.reduce((sum, r) => sum + r.percent, 0)
    if (chances !== 100) {
      report(
        FACTION_FILE,
        'colonization.responses',
        `the responses' chances must add up to 100, not ${chances}`,
      )
    }
  }
  if (file.coalition && !factions.has(file.coalition.faction)) {
    report(FACTION_FILE, 'coalition', `unknown faction "${file.coalition.faction}"`)
  }
  for (const f of file.coal.burners) {
    if (!factions.has(f)) report(FACTION_FILE, 'coal.burners', `unknown faction "${f}"`)
  }
  const slaveFactions = [
    ...file.slaves.factions,
    ...file.slaves.conquest.map((c) => c.faction),
    ...file.slaves.stability.map((r) => r.faction),
  ]
  for (const f of new Set(slaveFactions)) {
    if (!factions.has(f)) report(FACTION_FILE, 'slaves', `unknown faction "${f}"`)
  }
  for (const c of file.slaves.conquest) {
    if (!('meter' in c)) continue
    const meters = file.factions.find((f) => f.id === c.faction)?.meters ?? []
    if (factions.has(c.faction) && !meters.some((m) => m.id === c.meter)) {
      report(FACTION_FILE, 'slaves.conquest', `${c.faction} has no meter "${c.meter}"`)
    }
  }
  const byFaction = new Map(
    file.factions.map((f) => [f.id, new Map(f.meters.map((m) => [m.id, m]))]),
  )
  const factionOf = new Map(countries.map((c) => [c.id, c.faction]))
  for (const [country, meters] of Object.entries(starts)) {
    const faction = factionOf.get(country)
    const known = faction === undefined ? undefined : byFaction.get(faction)
    for (const [meter, value] of Object.entries(meters)) {
      const m = known?.get(meter)
      if (!m) {
        report('scenarios/149/scenario.json', 'meters', `${country} has no meter "${meter}"`)
      } else if (value < m.min || value > m.max) {
        report(
          'scenarios/149/scenario.json',
          'meters',
          `${country}: ${meter} starts at ${value}, outside ${m.min}-${m.max}`,
        )
      }
    }
  }
}

/** Coal's units, its own burns' and its weak ones, must exist. */
export function checkCoalUnits(
  file: FactionsFile,
  units: ReadonlySet<string>,
  report: Report,
): void {
  for (const unit of [...Object.keys(file.coal.perUnit), ...file.coal.weakUnits]) {
    if (!units.has(unit)) report(FACTION_FILE, 'coal', `unknown unit "${unit}"`)
  }
}

/** The text keys factions name: each faction's, meter's, band's (by place) and great revolt's name. */
export function factionTextKeys(file: FactionsFile | undefined): string[] {
  if (!file) return []
  return [
    ...file.factions.flatMap((f) => [
      `faction.${f.id}.name`,
      ...(f.goal ? [`faction.${f.id}.goal`] : []),
      ...f.meters.flatMap((m) => [
        `meter.${m.id}.name`,
        ...m.bands.map((_, i) => `meter.${m.id}.band.${i}`),
        ...m.bands.flatMap((b, i) => (b.note ? [`meter.${m.id}.note.${i}`] : [])),
      ]),
    ]),
    ...file.causes.map((c) => `greatRevolt.${c.id}.name`),
  ]
}
