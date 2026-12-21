import type { Text } from '../data/localization'
import { NO_TARGETS, toNumber, type GameRules, type GameState, type OpenTask } from '../sim'
import { siteMonthsLeft } from './colony-view'
import { countryName } from './country-name'
import { effectLines, textProvinceName } from './event-view'
import { ONGOING_LEFT, UI_TEXT } from './text-keys'

// What the player has under way, for the Decisions panel: each open task with what it needs, and each colony
// site being explored or settled, with the months left.

export interface OngoingRow {
  id: string
  /** "Patrol Sarga's shores", "Build up the colony in Costa Serena to infrastructure 2", "Exploring Yarunai" */
  title: string
  /** "To do: an army in White Mountain's land", "At its end: Gold +40", or null when the title says it all. */
  need: string | null
  /** "7 months left" */
  leftText: string
}

/** The player's open tasks and colony sites under way, soonest done first. */
export function ongoingView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): OngoingRow[] {
  const left = (until: number) => text.plural(ONGOING_LEFT, siteMonthsLeft(game, rules, until))
  const province = textProvinceName(text)
  const rows: (OngoingRow & { until: number })[] = []
  ;(game.countries[player]?.tasks ?? []).forEach((task, i) => {
    rows.push({
      id: `task-${i}-${task.task}`,
      title: taskTitle(task, text),
      need: taskNeed(game, rules, player, task, text),
      leftText: left(task.until),
      until: task.until,
    })
  })
  for (const [key, site] of Object.entries(game.colonization)) {
    if (site.country !== player || site.stage === 'explored' || site.until === null) continue
    rows.push({
      id: `site-${key}`,
      title: text.t(
        site.stage === 'exploring' ? UI_TEXT.ongoingExploring : UI_TEXT.ongoingSettling,
        { province: province(key) },
      ),
      need: null,
      leftText: left(site.until),
      until: site.until,
    })
  }
  // Array.prototype.sort is stable: tasks before sites, each in order, on a tie.
  return rows
    .sort((a, b) => a.until - b.until)
    .map((row) => ({ id: row.id, title: row.title, need: row.need, leftText: row.leftText }))
}

/** "Patrol Sarga's shores", or set in a province: "Build up the colony in Costa Serena (to infrastructure 2)". */
function taskTitle(task: OpenTask, text: Text): string {
  const { t } = text
  const name = t(`task.${task.task}.name`)
  if (task.province === undefined) return name
  return t(task.level === undefined ? UI_TEXT.factionTaskIn : UI_TEXT.factionTaskInLevel, {
    task: name,
    province: textProvinceName(text)(task.province),
    // The level to reach: one above the level it started at.
    level: text.number((task.level ?? 0) + 1, { decimals: 0 }),
  })
}

/** What the task needs done, what a waiting task brings at its end, or null when its title says it. */
function taskNeed(
  game: GameState,
  rules: GameRules,
  player: string,
  task: OpenTask,
  text: Text,
): string | null {
  const rule = rules.events.tasks.find((x) => x.id === task.task)
  if (!rule) return null
  const c = rule.condition
  switch (c.kind) {
    case 'dominance':
      return text.t(UI_TEXT.effectTaskDominance, {
        percent: Math.round(toNumber(c.atLeast)),
        country: countryName(game, text, c.touching),
      })
    case 'armyIn':
      return text.t(UI_TEXT.effectTaskArmy, { country: countryName(game, text, c.country) })
    case 'infrastructure':
      return null
    case 'wait': {
      const parts = effectLines(
        game,
        rules,
        player,
        NO_TARGETS,
        rule.success,
        text,
        textProvinceName(text),
      ).map((l) => l.text)
      return parts.length === 0
        ? null
        : text.t(UI_TEXT.ongoingAtEnd, { effects: parts.join(text.t(UI_TEXT.listSeparator)) })
    }
  }
}
