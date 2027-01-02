import { fixed, percent, type Fixed } from '../../sim/fixed'
import type {
  AiProfile,
  AiRules,
  AiStage,
  AiWeights,
  ByArea,
  MeterTarget,
  StageCondition,
  Temperament,
} from '../../sim/ai-rules'
import { checkConditions, toCondition, type KnownIds } from './event-content'
import type { WorldRules } from '../../sim/world-log'
import type { AiFile } from './ai-schemas'

/** The world's rules and the AI's: one file. */
export const AI_FILE = 'common/ai.json'

/** The profiles every game needs: for the Black Forest and its like, and for a woken dormant country. */
const GENERIC = ['defensive', 'rebel_state'] as const

export function toWorldRules(file: AiFile): WorldRules {
  return { logEntries: file.world.logEntries }
}

export function toAiRules(file: AiFile): AiRules {
  return {
    profiles: file.profiles.map((p) => ({
      id: p.id,
      friends: p.friends,
      rivals: p.rivals,
      attacks: p.attacks,
      ratio: fixed(p.ratio),
      withoutClaim: p.withoutClaim,
      priorities: toPriorities(p.priorities),
      armyShare: percent(p.armySharePercent),
      warArmyShare: percent(p.warArmySharePercent),
      actionsPerMonth: p.actionsPerMonth,
      prefers: p.prefers,
      tradeMinded: p.tradeMinded,
      research: p.research,
      advisors: p.advisors,
      embargoRivals: p.embargoRivals,
      navyShare: percent(p.navySharePercent),
      guardsColonialLanes: p.guardsColonialLanes,
      habits: toHabits(p.habits),
      weights: toWeights({ ...file.choices.weights, ...p.weights }),
      meter: p.meter ? toMeterTarget(p.meter) : null,
      stages: p.stages.map(toStage),
    })),
    countries: file.countries,
    armyEveryDays: file.armyEveryDays,
    retreatWithin: file.retreatWithin,
    gather: file.gather,
    attackRatio: fixed(file.attackRatio),
    reserveMonths: file.reserveMonths,
    minStability: fixed(file.minStability),
    warManpower: percent(file.warManpowerPercent),
    reachShare: fixed(file.reachShare),
    busyRatio: fixed(file.busyRatio),
    idleGold: { months: file.idleGold.months, drawdownMonths: file.idleGold.drawdownMonths },
    swapShare: percent(file.swapSharePercent),
    savings: {
      limits: byArea(file.savings.limits, fixed),
      war: percent(file.savings.warPercent),
      threatRatio: fixed(file.savings.threatRatio),
      threat: percent(file.savings.threatPercent),
      luxuriesBelow: percent(file.savings.luxuriesBelowPercent),
      unhappy: percent(file.savings.unhappyPercent),
    },
    peace: {
      demandAt: fixed(file.peace.demandAt),
      whiteAt: fixed(file.peace.whiteAt),
      whiteStability: fixed(file.peace.whiteStability),
    },
    economy: {
      tax: {
        high: file.economy.tax.high,
        moderate: file.economy.tax.moderate,
        low: file.economy.tax.low,
        highFrom: fixed(file.economy.tax.highFrom),
        lowBelow: fixed(file.economy.tax.lowBelow),
      },
      foodShortDays: file.economy.foodShortDays,
      foodShortWeight: fixed(file.economy.foodShortWeight),
      fortressGoldPerMonth: fixed(file.economy.fortressGoldPerMonth),
      proposeToPlayerMonths: file.economy.proposeToPlayerMonths,
      growthYears: file.economy.growthYears,
      equipmentShortWeight: fixed(file.economy.equipmentShortWeight),
      mineralsYears: file.economy.mineralsYears,
      equipmentDrawdownMonths: file.economy.equipmentDrawdownMonths,
      importBudget: percent(file.economy.importBudgetPercent),
      importBelow: percent(file.economy.importBelowPercent),
      routePaybackMonths: file.economy.routePaybackMonths,
      swap: percent(file.economy.swapPercent),
      goodsSurplusYears: file.economy.goodsSurplusYears,
      goodsFloor: fixed(file.economy.goodsFloor),
      shipMonths: file.economy.shipMonths,
      shipsAtOnce: file.economy.shipsAtOnce,
      luxuryBudget: percent(file.economy.luxuryBudgetPercent),
      middleman: percent(file.economy.middlemanPercent),
      middlemanChoices: file.economy.middlemanChoices,
    },
    navy: { ready: percent(file.navy.readyPercent), splitFrom: file.navy.splitFrom },
    choices: {
      localStabilityShare: fixed(file.choices.localStabilityShare),
      bonusPerPercent: fixed(file.choices.bonusPerPercent),
      treatyAsRelation: fixed(file.choices.treatyAsRelation),
      taskChance: percent(file.choices.taskChancePercent),
    },
  }
}

type ProfileFile = AiFile['profiles'][number]
type PrioritiesFile = ProfileFile['priorities']

const byArea = (p: PrioritiesFile, to: (n: number) => Fixed): ByArea => ({
  army: to(p.army),
  navy: to(p.navy),
  building: to(p.building),
  trade: to(p.trade),
})

const toPriorities = (p: PrioritiesFile): ByArea => byArea(p, percent)

function toWeights(w: AiFile['choices']['weights']): AiWeights {
  return {
    gold: fixed(w.gold),
    stability: fixed(w.stability),
    meter: fixed(w.meter),
    relations: fixed(w.relations),
    land: fixed(w.land),
    safety: fixed(w.safety),
  }
}

function toMeterTarget(m: NonNullable<ProfileFile['meter']>): MeterTarget {
  const band = (b: { min: number; max: number }) => ({ min: fixed(b.min), max: fixed(b.max) })
  const target: MeterTarget = { id: m.id, ...band(m) }
  return {
    ...target,
    ...(m.war && { war: band(m.war) }),
    ...(m.danger && {
      danger: {
        ...(m.danger.below !== undefined && { below: fixed(m.danger.below) }),
        ...(m.danger.above !== undefined && { above: fixed(m.danger.above) }),
      },
    }),
    ...(m.warFrom !== undefined && { warFrom: fixed(m.warFrom) }),
  }
}

function toTemperament(
  t: NonNullable<ProfileFile['habits']['temperament']>['kinds'][number],
): Temperament {
  return {
    id: t.id,
    chance: percent(t.chancePercent),
    ...(t.attacks && { attacks: t.attacks }),
    pactsWithNeighbours: t.pactsWithNeighbours,
    decisions: t.decisions.map((d) => ({
      id: d.id,
      ...(d.strengthRatio !== undefined && { strengthRatio: fixed(d.strengthRatio) }),
    })),
  }
}

type StageFile = ProfileFile['stages'][number]

function toStageCondition(c: StageFile['next'][number]['when'][number]): StageCondition {
  switch (c.kind) {
    case 'of':
      return {
        kind: 'of',
        country: c.country,
        conditions: c.conditions.map(toCondition),
        ifGone: c.ifGone,
      }
    case 'goldMonths':
    case 'lostWar':
      return { kind: c.kind, months: c.months }
    case 'federationAtWar':
      return { kind: 'federationAtWar', is: c.is }
    case 'ownsHomeRegion':
      return { kind: 'ownsHomeRegion' }
    default:
      return toCondition(c)
  }
}

function toStage(st: StageFile): AiStage {
  const w = st.weights
  return {
    id: st.id,
    ...(st.friends && { friends: st.friends }),
    ...(st.rivals && { rivals: st.rivals }),
    ...(st.attacks && { attacks: st.attacks }),
    ...(st.ratio !== undefined && { ratio: fixed(st.ratio) }),
    ...(w && {
      weights: Object.fromEntries(
        Object.entries(w).map(([k, v]) => [k, fixed(v)]),
      ) as Partial<AiWeights>,
    }),
    ...(st.priorities && { priorities: toPriorities(st.priorities) }),
    claims: st.claims,
    targets: {
      only: st.targets.only ?? null,
      busyOnly: st.targets.busyOnly,
      first: st.targets.first,
    },
    next: st.next.map((e) => ({ to: e.to, months: e.months, when: e.when.map(toStageCondition) })),
  }
}

function toHabits(h: ProfileFile['habits']): AiProfile['habits'] {
  return {
    ...(h.raids && { raids: { months: h.raids.months } }),
    ...(h.temperament && { temperament: { kinds: h.temperament.kinds.map(toTemperament) } }),
    ...(h.suppression && { suppression: { below: fixed(h.suppression.below) } }),
    ...(h.colonizes && { colonizes: { sites: h.colonizes.sites } }),
  }
}

/**
 * Every name ai.json gives is a known country, faction, profile, advisor type, tax level or decision, and a
 * profile's meter target is a meter of the faction it is named for; a profile's temperament chances add up to
 * 100; the generic profiles are there.
 */
export function checkAi(
  file: AiFile,
  known: {
    countries: ReadonlySet<string>
    factions: ReadonlySet<string>
    advisorTypes: ReadonlySet<string>
    taxLevels: ReadonlySet<string>
    /** How many months the calendar has. */
    months: number
    /** Each faction's meters. */
    meters: ReadonlyMap<string, ReadonlySet<string>>
    /** The decisions, or null when decisions.json didn't load. */
    decisions: ReadonlySet<string> | null
  },
  report: (file: string, field: string | null, message: string) => void,
): void {
  const { countries, factions } = known
  const profiles = new Set<string>()
  file.profiles.forEach((p, i) => {
    if (profiles.has(p.id)) report(AI_FILE, `profiles.${i}.id`, `duplicate profile "${p.id}"`)
    profiles.add(p.id)
    for (const key of ['friends', 'rivals'] as const) {
      for (const name of p[key]) {
        if (!countries.has(name) && !factions.has(name)) {
          report(AI_FILE, `profiles.${i}.${key}`, `unknown country or faction "${name}"`)
        }
      }
    }
    for (const month of p.habits.raids?.months ?? []) {
      if (month > known.months) {
        report(AI_FILE, `profiles.${i}.habits.raids.months`, `no month ${month} in the calendar`)
      }
    }
    for (const type of p.advisors) {
      if (!known.advisorTypes.has(type)) {
        report(AI_FILE, `profiles.${i}.advisors`, `unknown advisor type "${type}"`)
      }
    }
    const kinds = p.habits.temperament?.kinds ?? []
    const chances = kinds.reduce((sum, k) => sum + k.chancePercent, 0)
    if (kinds.length > 0 && chances !== 100) {
      report(AI_FILE, `profiles.${i}.habits.temperament`, `chances add up to ${chances}, not 100`)
    }
    kinds.forEach((k, j) => {
      for (const d of k.decisions) {
        if (known.decisions && !known.decisions.has(d.id)) {
          const field = `profiles.${i}.habits.temperament.kinds.${j}.decisions`
          report(AI_FILE, field, `unknown decision "${d.id}"`)
        }
      }
    })
    const sums: [path: string, priorities: PrioritiesFile | undefined][] = [
      [`profiles.${i}`, p.priorities],
      ...p.stages.map((st, j): [string, PrioritiesFile | undefined] => [
        `profiles.${i}.stages.${j}`,
        st.priorities,
      ]),
    ]
    for (const [path, shares] of sums) {
      if (!shares) continue
      const sum = shares.army + shares.navy + shares.building + shares.trade
      if (Math.abs(sum - 100) > 1e-6)
        report(AI_FILE, `${path}.priorities`, `adds up to ${sum}, not 100`)
    }
    const stageIds = new Set(p.stages.map((st) => st.id))
    p.stages.forEach((st, j) => {
      if (p.stages.findIndex((other) => other.id === st.id) !== j) {
        report(AI_FILE, `profiles.${i}.stages.${j}.id`, `duplicate stage "${st.id}"`)
      }
      const names = [
        ...(st.friends ?? []),
        ...(st.rivals ?? []),
        ...(st.targets.only ?? []),
        ...st.targets.first,
      ]
      for (const name of names) {
        if (!countries.has(name) && !factions.has(name)) {
          report(AI_FILE, `profiles.${i}.stages.${j}`, `unknown country or faction "${name}"`)
        }
      }
      st.next.forEach((e, k) => {
        if (!stageIds.has(e.to)) {
          report(AI_FILE, `profiles.${i}.stages.${j}.next.${k}.to`, `unknown stage "${e.to}"`)
        }
      })
    })
    if (p.meter && !known.meters.get(p.id)?.has(p.meter.id)) {
      const message = `"${p.id}" is no faction with the meter "${p.meter.id}"`
      report(AI_FILE, `profiles.${i}.meter.id`, message)
    }
  })
  for (const key of ['high', 'moderate', 'low'] as const) {
    const level = file.economy.tax[key]
    if (!known.taxLevels.has(level)) {
      report(AI_FILE, `economy.tax.${key}`, `unknown tax level "${level}"`)
    }
  }
  for (const generic of GENERIC) {
    if (!profiles.has(generic)) report(AI_FILE, 'profiles', `needs the profile "${generic}"`)
  }
  for (const [country, profile] of Object.entries(file.countries)) {
    if (!countries.has(country)) report(AI_FILE, `countries.${country}`, 'unknown country')
    else if (!profiles.has(profile)) {
      report(AI_FILE, `countries.${country}`, `unknown profile "${profile}"`)
    }
  }
}

/**
 * Every stage's claims are known regions, and its exits' conditions name known ids, as an event's do: an `of`
 * names a known country, and its conditions are checked like the rest.
 */
export function checkAiStages(
  file: AiFile,
  known: KnownIds,
  report: (file: string, field: string | null, message: string) => void,
): void {
  file.profiles.forEach((p, i) => {
    p.stages.forEach((st, j) => {
      for (const region of st.claims ?? []) {
        if (!known.regions.has(region)) {
          report(AI_FILE, `profiles.${i}.stages.${j}.claims`, `unknown region "${region}"`)
        }
      }
      st.next.forEach((e, k) => {
        const path = `profiles.${i}.stages.${j}.next.${k}.when`
        for (const c of e.when) {
          if (c.kind === 'of') {
            if (!known.countries.has(c.country))
              report(AI_FILE, path, `unknown country "${c.country}"`)
            checkConditions(c.conditions, known, AI_FILE, path, report)
          } else if (
            c.kind !== 'goldMonths' &&
            c.kind !== 'lostWar' &&
            c.kind !== 'federationAtWar' &&
            c.kind !== 'ownsHomeRegion'
          ) {
            checkConditions([c], known, AI_FILE, path, report)
          }
        }
      })
    })
  })
}
