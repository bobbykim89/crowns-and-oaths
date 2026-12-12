import {
  fixed,
  mulWide,
  ONE,
  percent,
  RESEARCH_CATEGORIES,
  RESEARCH_UNLOCKS,
  statKind,
  type StatContext,
  type ResearchEffect,
  type ResearchProject,
  type ResearchRules,
  type ResearchUnlock,
} from '../../sim'
import { z } from '../zod'

// Research from common/research.json (the tree, its costs and caps) and scenarios/149/research.json (each
// country's finished projects at the start), turned into the rules' millionths.

export const RESEARCH_FILES = {
  research: 'common/research.json',
  start: 'scenarios/149/research.json',
} as const

type Report = (file: string, field: string | null, message: string) => void

const id = z.string().regex(/^[a-z][a-z0-9_]*$/)
const share = z.number().min(0).max(1000)
const category = z.enum(RESEARCH_CATEGORIES)
const effectSchema = z.union([
  z.strictObject({ stat: z.string(), percent: z.number() }),
  z.strictObject({ stat: z.string(), add: z.number() }),
  z.strictObject({ unlock: z.string() }),
])
type EffectFile = z.infer<typeof effectSchema>

export const researchSchema = z.strictObject({
  points: z.strictObject({
    boostPercent: share,
    goldPerBoostedPoint: z.number().min(0),
    furtherUniversityPercent: z.number().min(0).max(100),
  }),
  levels: z.strictObject({ firstCost: z.number().positive(), costGrowthPercent: share }),
  caps: z.record(z.string(), z.number()),
  lines: z.array(
    z.strictObject({
      id,
      category,
      levels: z.number().int().min(1).max(9),
      /** Each level's effects; or `effectsPerLevel`, one list per level. */
      effects: z.array(effectSchema).min(1).optional(),
      effectsPerLevel: z.array(z.array(effectSchema).min(1)).optional(),
      requires: z.array(z.string()).optional(),
      /** A line whose level N each level N here needs too. */
      sameLevelOf: id.optional(),
      countries: z.array(z.string()).optional(),
    }),
  ),
  projects: z.array(
    z.strictObject({
      id,
      category,
      cost: z.number().positive(),
      effects: z.array(effectSchema).min(1),
      requires: z.array(z.string()).optional(),
      countries: z.array(z.string()).optional(),
    }),
  ),
})
export type ResearchFile = z.infer<typeof researchSchema>

export const researchStartSchema = z.strictObject({
  /** Each country's finished projects at the start; a country absent has none. */
  finished: z.record(z.string(), z.array(z.string())),
})
export type ResearchStartFile = z.infer<typeof researchStartSchema>

function toEffect(e: EffectFile): ResearchEffect {
  if ('unlock' in e) return { kind: 'unlock', unlock: e.unlock as ResearchUnlock }
  if ('percent' in e) return { kind: 'stat', stat: e.stat, amount: percent(e.percent) }
  return { kind: 'stat', stat: e.stat, amount: fixed(e.add) }
}

/** Every project, each line's levels expanded to `<line>_<n>` with the level cost rule. */
function projectsOf(file: ResearchFile): ResearchProject[] {
  const growth = ONE + percent(file.levels.costGrowthPercent)
  const projects: ResearchProject[] = []
  for (const line of file.lines) {
    let cost = fixed(file.levels.firstCost)
    for (let level = 1; level <= line.levels; level++) {
      const requires = [
        ...(level === 1 ? (line.requires ?? []) : [`${line.id}_${level - 1}`]),
        ...(line.sameLevelOf ? [`${line.sameLevelOf}_${level}`] : []),
      ]
      projects.push({
        id: `${line.id}_${level}`,
        category: line.category,
        line: line.id,
        level,
        cost,
        effects: (line.effectsPerLevel?.[level - 1] ?? line.effects ?? []).map(toEffect),
        requires,
        countries: line.countries ?? null,
      })
      cost = mulWide(cost, growth)
    }
  }
  for (const p of file.projects) {
    projects.push({
      id: p.id,
      category: p.category,
      line: null,
      level: 1,
      cost: fixed(p.cost),
      effects: p.effects.map(toEffect),
      requires: p.requires ?? [],
      countries: p.countries ?? null,
    })
  }
  return projects
}

/** Research's rules; each cap converts by its stat's kind (an add stat's cap is an amount). */
export function toResearchRules(file: ResearchFile, known: StatContext): ResearchRules {
  return {
    projects: projectsOf(file),
    caps: Object.fromEntries(
      Object.entries(file.caps).map(([stat, cap]) => [
        stat,
        statKind(stat, known) === 'add' ? fixed(cap) : percent(cap),
      ]),
    ),
    boost: percent(file.points.boostPercent),
    goldPerBoostedPoint: fixed(file.points.goldPerBoostedPoint),
    furtherUniversity: percent(file.points.furtherUniversityPercent),
  }
}

export function toStartResearch(file: ResearchStartFile): Record<string, readonly string[]> {
  return file.finished
}

/**
 * Every stat, unlock, requirement, country and start project names something real; no requirement loops; a
 * country sees every project it starts with, and every requirement of a project it sees.
 */
export function checkResearch(
  file: ResearchFile,
  start: ResearchStartFile,
  known: StatContext & { countries: ReadonlySet<string> },
  report: Report,
): void {
  const FILE = RESEARCH_FILES.research
  const projects = projectsOf(file)
  const byId = new Map(projects.map((p) => [p.id, p]))
  const ids = new Set<string>()
  for (const p of projects) {
    if (ids.has(p.id)) report(FILE, p.id, `"${p.id}" is listed twice`)
    ids.add(p.id)
  }
  const checkEffects = (where: string, effects: readonly EffectFile[]) => {
    effects.forEach((e, i) => {
      const field = `${where}.effects.${i}`
      if ('unlock' in e) {
        if (!(RESEARCH_UNLOCKS as readonly string[]).includes(e.unlock)) {
          report(FILE, field, `unknown unlock "${e.unlock}"`)
        }
        return
      }
      const kind = statKind(e.stat, known)
      if (kind === null) report(FILE, field, `unknown stat "${e.stat}"`)
      else if (('percent' in e ? 'percent' : 'add') !== kind) {
        report(FILE, field, `${e.stat} takes ${kind}`)
      }
    })
  }
  const checkCountries = (where: string, countries: readonly string[] | undefined) => {
    for (const c of countries ?? []) {
      if (!known.countries.has(c)) report(FILE, `${where}.countries`, `unknown country "${c}"`)
    }
  }
  file.lines.forEach((line, i) => {
    if (line.effects && line.effectsPerLevel) {
      report(FILE, `lines.${i}`, `${line.id} gives both effects and effectsPerLevel`)
    } else if (!line.effects && !line.effectsPerLevel) {
      report(FILE, `lines.${i}`, `${line.id} gives no effects`)
    }
    if (line.effectsPerLevel && line.effectsPerLevel.length !== line.levels) {
      report(
        FILE,
        `lines.${i}.effectsPerLevel`,
        `${line.id} has ${line.levels} levels but effects for ${line.effectsPerLevel.length}`,
      )
    }
    checkEffects(`lines.${i}`, line.effects ?? [])
    ;(line.effectsPerLevel ?? []).forEach((effects, level) =>
      checkEffects(`lines.${i}.effectsPerLevel.${level}`, effects),
    )
    checkCountries(`lines.${i}`, line.countries)
  })
  file.projects.forEach((p, i) => {
    checkEffects(`projects.${i}`, p.effects)
    checkCountries(`projects.${i}`, p.countries)
  })
  const sees = (country: string, project: ResearchProject) =>
    project.countries === null || project.countries.includes(country)
  for (const p of projects) {
    for (const r of p.requires) {
      const required = byId.get(r)
      if (!required) {
        report(FILE, p.id, `unknown project "${r}"`)
        continue
      }
      // Reported for the first country that sees the project but not its requirement.
      const blind = [...(p.countries ?? known.countries)].find(
        (c) => known.countries.has(c) && !sees(c, required),
      )
      if (blind) report(FILE, p.id, `${p.id} needs ${r}, which ${blind} can't see`)
    }
  }
  // Requirement loops, each reported once from its first project in data order.
  const done = new Set<string>()
  const visit = (pid: string, path: readonly string[]): void => {
    if (path.includes(pid)) {
      const loop = [...path.slice(path.indexOf(pid)), pid]
      report(FILE, pid, `requirements loop: ${loop.join(' → ')}`)
      return
    }
    if (done.has(pid)) return
    for (const r of byId.get(pid)?.requires ?? []) visit(r, [...path, pid])
    done.add(pid)
  }
  for (const p of projects) visit(p.id, [])
  for (const stat of Object.keys(file.caps)) {
    if (statKind(stat, known) === null) report(FILE, `caps.${stat}`, `unknown stat "${stat}"`)
  }

  const START = RESEARCH_FILES.start
  for (const [country, finished] of Object.entries(start.finished)) {
    if (!known.countries.has(country)) {
      report(START, `finished.${country}`, `unknown country "${country}"`)
      continue
    }
    const have = new Set(finished)
    for (const pid of finished) {
      const project = byId.get(pid)
      if (!project) {
        report(START, `finished.${country}`, `unknown project "${pid}"`)
        continue
      }
      if (!sees(country, project)) {
        report(START, `finished.${country}`, `${country} starts with ${pid}, which it can't see`)
      }
      for (const r of project.requires) {
        if (!have.has(r)) {
          report(START, `finished.${country}`, `${country} starts with ${pid} but not ${r}`)
        }
      }
    }
  }
}

/** The text every project and category needs: a line's or single's name, each category's name. */
export function researchTextKeys(file: ResearchFile | undefined): string[] {
  if (!file) return []
  return [
    ...file.lines.map((l) => `research.${l.id}.name`),
    ...file.projects.map((p) => `research.${p.id}.name`),
    ...RESEARCH_CATEGORIES.map((c) => `research.category.${c}`),
  ]
}
