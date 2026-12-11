import type { Text } from '../data/localization'
import {
  efficiencyStat,
  RESEARCH_STATS,
  toNumber,
  type GameRules,
  type ResearchEffect,
  type ResearchUnlock,
} from '../sim'
import { researchNumeralKey, UI_TEXT } from './text-keys'

// Research as the player reads it: project names, what each effect does, the panel, the top bar's research.

/** The text of each stat besides building efficiency. */
const STAT_TEXT: Readonly<Record<string, string>> = {
  'shipyard.speed': UI_TEXT.researchStatShipyardSpeed,
}

/** The text of each unlock. */
const UNLOCK_TEXT: Readonly<Record<ResearchUnlock, string>> = {
  'heir.daughter': UI_TEXT.researchUnlockHeirDaughter,
}

/** A project's name: a line's level as "Crop Rotation II", a single project's own name. */
export function researchProjectName(text: Text, rules: GameRules, id: string): string {
  const project = rules.research.projects.find((p) => p.id === id)
  if (!project) return id
  if (project.line === null) return text.t(`research.${project.id}.name`)
  return text.t(UI_TEXT.researchLevel, {
    name: text.t(`research.${project.line}.name`),
    level: text.t(researchNumeralKey(project.level)),
  })
}

/** A stat's change as "Farm efficiency +20%". */
export function statText(text: Text, rules: GameRules, stat: string, amount: number): string {
  const kind = RESEARCH_STATS[stat] ?? 'percent'
  const value =
    kind === 'percent'
      ? text.t(UI_TEXT.percent, {
          value: text.number(toNumber(amount) * 100, { decimals: 0, signed: true }),
        })
      : text.number(toNumber(amount), { decimals: 0, signed: true })
  const building = rules.buildings.find((b) => efficiencyStat(b.id) === stat)
  if (building) {
    return text.t(UI_TEXT.researchStatEfficiency, {
      building: text.t(`building.${building.id}.name`),
      amount: value,
    })
  }
  return text.t(STAT_TEXT[stat] ?? stat, { amount: value })
}

/** What one effect does, as the player reads it. */
export function effectText(text: Text, rules: GameRules, effect: ResearchEffect): string {
  if (effect.kind === 'unlock') return text.t(UNLOCK_TEXT[effect.unlock])
  return statText(text, rules, effect.stat, effect.amount)
}

/** Everything a project does, joined: "Farm efficiency +10%". */
export function projectEffectsText(text: Text, rules: GameRules, id: string): string {
  const project = rules.research.projects.find((p) => p.id === id)
  return (project?.effects ?? [])
    .map((e) => effectText(text, rules, e))
    .join(text.t(UI_TEXT.listSeparator))
}
