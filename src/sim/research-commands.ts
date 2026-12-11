import type { Refusal } from './commands'
import type { GameRules, GameState } from './game'
import type { CountryResearch } from './research'
import type { ResearchCategory, ResearchProject } from './research-rules'

// The player's research orders: pick a project for its category, set a category's project aside, switch the
// gold boost on or off. Each applies at once.

export type ResearchCommand =
  /** Make an open project its category's active one, putting the pool into it. */
  | { type: 'pickResearch'; project: string }
  /** Set a category's active project aside, its progress kept. */
  | { type: 'stopResearch'; category: ResearchCategory }
  | { type: 'setResearchBoost'; on: boolean }

const RESEARCH_COMMANDS = ['pickResearch', 'stopResearch', 'setResearchBoost'] as const

export function isResearchCommand(command: { type: string }): command is ResearchCommand {
  return (RESEARCH_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** A project `country` may see: known, and either for everyone or for it. */
export function visibleProject(
  rules: GameRules,
  country: string,
  id: string,
): ResearchProject | null {
  const project = rules.research.projects.find((p) => p.id === id)
  if (!project) return null
  return project.countries === null || project.countries.includes(country) ? project : null
}

/** Where a project stands for `country`: hidden (unknown or another faction's), done, active, open or locked. */
export function projectState(
  state: GameState,
  rules: GameRules,
  country: string,
  id: string,
): 'done' | 'active' | 'open' | 'locked' | 'hidden' {
  const project = visibleProject(rules, country, id)
  const here = state.research[country]
  if (!project || !here) return 'hidden'
  if (here.finished.includes(id)) return 'done'
  if (Object.values(here.active).includes(id)) return 'active'
  return project.requires.every((r) => here.finished.includes(r)) ? 'open' : 'locked'
}

/** The first of a project's requirements `country` hasn't finished, or null. */
export function firstNeed(
  state: GameState,
  project: ResearchProject,
  country: string,
): string | null {
  const finished = state.research[country]?.finished ?? []
  return project.requires.find((r) => !finished.includes(r)) ?? null
}

export function researchCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: ResearchCommand,
): Refusal | null {
  const here = state.research[country]
  if (!here || !state.countries[country]) return refuse('ui.build.notYours')
  if (command.type === 'pickResearch') {
    const project = visibleProject(rules, country, command.project)
    if (!project) return refuse('ui.research.unknown')
    const where = projectState(state, rules, country, command.project)
    if (where === 'done') return refuse('ui.research.done')
    if (where === 'active') return refuse('ui.research.alreadyActive')
    if (where === 'locked')
      return refuse('ui.research.locked', { needs: firstNeed(state, project, country)! })
    return null
  }
  if (command.type === 'stopResearch') {
    return here.active[command.category] ? null : refuse('ui.research.noneActive')
  }
  if (command.on && state.countries[country].stock.gold <= 0) return refuse('ui.research.noGold')
  return null
}

/** `country`'s research changed by `edit`. */
export function withCountryResearch(
  state: GameState,
  country: string,
  edit: (here: CountryResearch) => CountryResearch,
): GameState {
  return { ...state, research: { ...state.research, [country]: edit(state.research[country]!) } }
}

/** `command` applied; `researchCommandRefusal` has already passed it. */
export function applyResearchCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: ResearchCommand,
): GameState {
  return withCountryResearch(state, country, (here) => {
    if (command.type === 'setResearchBoost') return { ...here, boost: command.on }
    if (command.type === 'stopResearch') {
      const active = { ...here.active }
      delete active[command.category]
      return { ...here, active }
    }
    const project = rules.research.projects.find((p) => p.id === command.project)!
    const done = here.progress[project.id] ?? 0
    const taken = Math.min(here.pool, project.cost - done)
    return {
      ...here,
      active: { ...here.active, [project.category]: project.id },
      progress: { ...here.progress, [project.id]: done + taken },
      pool: here.pool - taken,
    }
  })
}
