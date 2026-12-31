import type { Text } from '../data/localization'
import {
  commandRefusal,
  controllerOf,
  efficiencyStat,
  hasFortress,
  onSameSide,
  firstNeed,
  merchantsStat,
  mul,
  projectState,
  RESEARCH_CATEGORIES,
  researchPoints,
  SHIP_TYPES,
  shipAttackStat,
  siegeCutStat,
  statKind,
  toNumber,
  visibleProject,
  type BuildingEffects,
  type Command,
  type Fixed,
  type GameRules,
  type GameState,
  type Refusal,
  type ResearchCategory,
  type ResearchEffect,
  type ResearchProject,
  type ResearchUnlock,
} from '../sim'
import type { Breakdown, StatView } from './economy-view'
import { factionLineName } from './faction-text'
import {
  provinceNameKey,
  RESEARCH_DAYS,
  researchNumeralKey,
  shipNameKey,
  UI_TEXT,
} from './text-keys'

// Research as the player reads it: project names, what each effect does, the panel, the top bar's research.

/** The text of each stat besides building efficiency. */
const STAT_TEXT: Readonly<Record<string, string>> = {
  'shipyard.speed': UI_TEXT.researchStatShipyardSpeed,
  'army.attack': UI_TEXT.researchStatArmyAttack,
  'army.defense': UI_TEXT.researchStatArmyDefense,
  'army.trainingTime': UI_TEXT.researchStatTrainingTime,
  'army.supplyLimit': UI_TEXT.researchStatSupplyLimit,
  'militaryPort.capacity': UI_TEXT.researchStatPortCapacity,
  'warship.upkeep': UI_TEXT.researchStatWarshipUpkeep,
  'refit.equipment': UI_TEXT.researchStatRefitEquipment,
  'trade.capacity': UI_TEXT.researchStatTradeCapacity,
  'trade.domesticCapacity': UI_TEXT.researchStatDomesticCapacity,
  'trade.tariffs': UI_TEXT.researchStatTariffs,
  'seaTrade.tariffs': UI_TEXT.researchStatSeaTariffs,
  'seaTrade.growth': UI_TEXT.researchStatSeaGrowth,
}

/** The text of each unlock. */
const UNLOCK_TEXT: Readonly<Record<ResearchUnlock, string>> = {
  'heir.daughter': UI_TEXT.researchUnlockHeirDaughter,
  'ship.galleon': UI_TEXT.researchUnlockShipGalleon,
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
  const units = rules.military.units.map((u) => u.id)
  const kind = statKind(stat, { buildings: rules.buildings, units }) ?? 'percent'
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
  const merchants = rules.buildings.find((b) => merchantsStat(b.id) === stat)
  if (merchants) {
    return text.t(UI_TEXT.researchStatMerchants, {
      building: text.t(`building.${merchants.id}.name`),
      amount: value,
    })
  }
  const ship = SHIP_TYPES.find((type) => shipAttackStat(type) === stat)
  if (ship) {
    return text.t(UI_TEXT.researchStatShipAttack, {
      ship: text.t(shipNameKey(ship)),
      amount: value,
    })
  }
  const unit = units.find((u) => siegeCutStat(u) === stat)
  if (unit) {
    return text.t(UI_TEXT.researchStatSiegeCut, {
      unit: text.t(`unit.${unit}.name`),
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

/** A number with one decimal only when it has one: "2", "27.7". */
function short(text: Text, value: number, signed = false): string {
  const rounded = Math.round(value * 10) / 10
  return text.number(rounded, { decimals: Number.isInteger(rounded) ? 0 : 1, signed })
}

/** A research refusal as the player reads it: the project it needs by name. */
export function researchRefusalText(text: Text, rules: GameRules, refusal: Refusal): string {
  const params: Record<string, string> = { ...refusal.params }
  if (params.needs !== undefined) params.needs = researchProjectName(text, rules, params.needs)
  return text.t(refusal.reason, params)
}

/**
 * One note per line of `country`'s finished projects that change any of `stats` (a single project is its own
 * line), named for its highest finished level, with that line's total: "Crop Rotation II: Farm efficiency
 * +20%". A last note for each stat whose cap cut its total.
 */
export function researchNotes(
  game: GameState,
  rules: GameRules,
  country: string,
  stats: readonly string[],
  text: Text,
): string[] {
  const here = game.research[country]
  if (!here) return []
  const lines = new Map<string, { top: ResearchProject; totals: Map<string, Fixed> }>()
  for (const project of rules.research.projects) {
    if (!here.finished.includes(project.id)) continue
    const effects = project.effects.filter((e) => e.kind === 'stat' && stats.includes(e.stat))
    if (effects.length === 0) continue
    const key = project.line ?? project.id
    const line = lines.get(key) ?? { top: project, totals: new Map<string, Fixed>() }
    if (project.level > line.top.level) line.top = project
    for (const e of effects) {
      if (e.kind === 'stat') line.totals.set(e.stat, (line.totals.get(e.stat) ?? 0) + e.amount)
    }
    lines.set(key, line)
  }
  const notes = [...lines.values()].map(({ top, totals }) =>
    text.t(UI_TEXT.researchNote, {
      project: researchProjectName(text, rules, top.id),
      effect: [...totals]
        .map(([stat, amount]) => statText(text, rules, stat, amount))
        .join(text.t(UI_TEXT.listSeparator)),
    }),
  )
  for (const stat of stats) {
    const cap = rules.research.caps[stat]
    if (cap !== undefined && (here.bonuses[stat] ?? 0) > cap) {
      notes.push(text.t(UI_TEXT.researchCapped, { stat: statText(text, rules, stat, cap) }))
    }
  }
  return notes
}

/**
 * The research behind a fortress siege's days in `province`: the fortress controller's Fortification, then each
 * besieging country's siege cuts for the units it has there. None without a siege or a fortress.
 */
export function siegeResearchNotes(
  game: GameState,
  rules: GameRules,
  province: string,
  text: Text,
): string[] {
  const siege = game.provinces[province]?.siege
  if (!siege || !hasFortress(game, rules, province)) return []
  const fortresses = rules.buildings
    .filter((b) => [b.effects, ...Object.values(b.inTerrain)].some((e) => e.fortress))
    .map((b) => efficiencyStat(b.id))
  const controller = controllerOf(game, province)
  const notes = controller ? researchNotes(game, rules, controller, fortresses, text) : []
  const besieger = siege.country
  const besiegers = new Map<string, Set<string>>()
  for (const army of Object.values(game.military.armies)) {
    if (army.province !== province) continue
    if (army.country !== besieger && !onSameSide(game, army.country, besieger)) {
      continue
    }
    const units = besiegers.get(army.country) ?? new Set<string>()
    for (const r of army.regiments) units.add(siegeCutStat(r.unit))
    besiegers.set(army.country, units)
  }
  for (const [country, stats] of besiegers) {
    notes.push(...researchNotes(game, rules, country, [...stats], text))
  }
  return notes
}

/** The research notes for a province's buildings that make any of `kinds`, from its owner's research. */
export function provinceResearchNotes(
  game: GameState,
  rules: GameRules,
  key: string,
  kinds: readonly (keyof BuildingEffects)[],
  text: Text,
): string[] {
  const here = game.provinces[key]
  const province = rules.provinces.find((p) => p.key === key)
  if (!here?.owner || !province) return []
  const stats: string[] = []
  for (const id of here.buildings) {
    const building = rules.buildings.find((b) => b.id === id)
    if (!building) continue
    const effects = { ...building.effects, ...building.inTerrain[province.terrain] }
    const makes = kinds.some((kind) => {
      const value = effects[kind]
      return typeof value === 'number' ? value !== 0 : value !== null && value !== false
    })
    if (makes && !stats.includes(efficiencyStat(id))) stats.push(efficiencyStat(id))
  }
  return stats.length === 0 ? [] : researchNotes(game, rules, here.owner, stats, text)
}

/** Where the player's research a day comes from: the palace, each university, the ruler, the boost. */
function perDayBreakdown(game: GameState, rules: GameRules, player: string, text: Text): Breakdown {
  const { t } = text
  const points = researchPoints(game, rules, player)
  const rows = []
  if (points.palace !== 0) {
    rows.push({ label: t(UI_TEXT.researchPalace), value: short(text, toNumber(points.palace)) })
  }
  for (const u of points.universities) {
    const building = game.provinces[u.province]!.buildings.find((id) => {
      const b = rules.buildings.find((x) => x.id === id)
      return b !== undefined && !b.where.capital && b.effects.researchPerDay > 0
    })
    rows.push({
      label: t(UI_TEXT.researchUniversity, {
        building: t(`building.${building ?? 'university'}.name`),
        province: t(provinceNameKey(u.province)),
      }),
      value: short(text, toNumber(u.amount)),
    })
  }
  const trait = game.countries[player]?.dynasty?.ruler?.trait
  if (points.trait !== 0 && trait) {
    rows.push({
      label: t(`trait.${trait}.name`),
      value: t(UI_TEXT.percent, { value: short(text, toNumber(points.trait) * 100, true) }),
    })
  }
  if (points.boost !== 0) {
    rows.push({
      label: t(UI_TEXT.researchBoostRow),
      value: short(text, toNumber(points.boost), true),
    })
  }
  if (points.faction !== 0) {
    rows.push({
      label: factionLineName(rules, player, 'research', text),
      value: short(text, toNumber(points.faction), true),
    })
  }
  const stats = rules.buildings
    .filter((b) => b.effects.researchPerDay > 0)
    .map((b) => efficiencyStat(b.id))
  return {
    title: t(UI_TEXT.researchPerDayTitle),
    rows,
    notes: researchNotes(game, rules, player, stats, text),
    article: 'university',
  }
}

/** The top bar's research: "Research 27.7 a day", amber while it goes into the pool with no project. */
export function researchStat(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): StatView {
  const total = researchPoints(game, rules, player).total
  const active = game.research[player]?.active ?? {}
  return {
    id: 'research',
    text: text.t(UI_TEXT.researchTopBar, { value: short(text, toNumber(total)) }),
    change: null,
    direction: 'none',
    greyed: false,
    warning: Object.keys(active).length === 0,
    breakdown: perDayBreakdown(game, rules, player, text),
  }
}

export type ResearchCellState = 'done' | 'active' | 'open' | 'locked'

export interface ResearchCell {
  project: string
  /** The level's numeral; empty for a single project. */
  label: string
  state: ResearchCellState
  /** How far the active project is, or one set aside with research kept, 0 to 100; null for the others. */
  percent: number | null
  /** Its name, cost, effects and what it needs. */
  tooltip: string[]
  /** The pick an open cell sends; null for the others. */
  command: Command | null
}

export interface ResearchTab {
  category: ResearchCategory
  title: string
  /** Its wiki article; null while it has no projects. */
  article: string | null
  /** Why the tab has nothing yet, or null. */
  greyed: string | null
  active: { name: string; progress: string; percent: number; days: string; stop: Command } | null
  /** One per line of projects, in data order; a single project is its own line. */
  lines: { name: string; cells: ResearchCell[]; needs: string | null }[]
}

export interface ResearchPanelView {
  perDay: { text: string; breakdown: Breakdown }
  pool: string
  boost: { on: boolean; text: string; command: Command; refusal: string | null }
  tabs: ResearchTab[]
}

/** The Research panel (R): research a day, the boost and the pool, and a tab per category. */
export function researchPanelView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): ResearchPanelView {
  const { t } = text
  const here = game.research[player]
  if (!here) throw new Error(`no research for "${player}"`)
  const whole = (n: Fixed) => text.number(Math.floor(toNumber(n)), { decimals: 0 })
  const points = researchPoints(game, rules, player)
  const activeCount = Object.keys(here.active).length
  // Today's split: each active project's share, as the day's step gives it.
  const share = activeCount === 0 ? 0 : Math.floor(points.total / activeCount)
  const percentOf = (project: ResearchProject) =>
    Math.floor(((here.progress[project.id] ?? 0) * 100) / project.cost)
  const refusal = (command: Command) => {
    const r = commandRefusal(game, rules, player, command)
    return r === null ? null : researchRefusalText(text, rules, r)
  }

  const cell = (project: ResearchProject): ResearchCell => {
    const where = projectState(game, rules, player, project.id) as ResearchCellState
    const need = where === 'locked' ? firstNeed(game, project, player) : null
    const kept = here.progress[project.id] ?? 0
    const shown = where === 'active' || (where === 'open' && kept > 0)
    return {
      project: project.id,
      label: project.line === null ? '' : t(researchNumeralKey(project.level)),
      state: where,
      percent: shown ? percentOf(project) : null,
      tooltip: [
        researchProjectName(text, rules, project.id),
        t(UI_TEXT.researchCost, { cost: whole(project.cost) }),
        projectEffectsText(text, rules, project.id),
        ...(kept > 0
          ? [t(UI_TEXT.researchProgress, { done: whole(kept), cost: whole(project.cost) })]
          : []),
        ...(need
          ? [t(UI_TEXT.researchNeedsTip, { project: researchProjectName(text, rules, need) })]
          : []),
      ],
      command: where === 'open' ? { type: 'pickResearch', project: project.id } : null,
    }
  }

  const tabs = RESEARCH_CATEGORIES.map((category): ResearchTab => {
    const projects = rules.research.projects.filter(
      (p) => p.category === category && visibleProject(rules, player, p.id) !== null,
    )
    const grouped = new Map<string, ResearchProject[]>()
    for (const p of projects) {
      const key = p.line ?? p.id
      grouped.set(key, [...(grouped.get(key) ?? []), p])
    }
    const lines = [...grouped].map(([key, group]) => {
      const cells = group.map(cell)
      // The first need outside the line: a line's own earlier levels go without saying.
      const finished = here.finished
      const need =
        group
          .filter((p) => projectState(game, rules, player, p.id) === 'locked')
          .flatMap((p) => p.requires)
          .find((r) => !finished.includes(r) && !group.some((p) => p.id === r)) ?? null
      return {
        name: t(`research.${key}.name`),
        cells,
        needs: need
          ? t(UI_TEXT.researchNeedsLine, { project: researchProjectName(text, rules, need) })
          : null,
      }
    })
    const activeId = here.active[category]
    const project = activeId ? rules.research.projects.find((p) => p.id === activeId) : undefined
    let active: ResearchTab['active'] = null
    if (project) {
      const progress = here.progress[project.id] ?? 0
      const left = project.cost - progress
      const days = share > 0 ? Math.ceil(left / share) : null
      active = {
        name: researchProjectName(text, rules, project.id),
        progress: t(UI_TEXT.researchProgress, { done: whole(progress), cost: whole(project.cost) }),
        percent: percentOf(project),
        days:
          days === null
            ? t(UI_TEXT.researchNoDays)
            : text.plural(RESEARCH_DAYS, days, { days: text.number(days, { decimals: 0 }) }),
        stop: { type: 'stopResearch', category },
      }
    }
    return {
      category,
      title: t(`research.category.${category}`),
      article: projects.length === 0 ? null : `${category}-research`,
      greyed: projects.length === 0 ? t(UI_TEXT.researchEmpty) : null,
      active,
      lines,
    }
  })

  // The boost: what it adds (or would add) and what that costs a day.
  const extra = here.boost ? points.boost : mul(points.total, rules.research.boost)
  const boostCommand: Command = { type: 'setResearchBoost', on: !here.boost }
  return {
    perDay: {
      text: t(UI_TEXT.researchPerDay, { value: short(text, toNumber(points.total)) }),
      breakdown: perDayBreakdown(game, rules, player, text),
    },
    pool: t(UI_TEXT.researchPool, { value: whole(here.pool) }),
    boost: {
      on: here.boost,
      text: t(UI_TEXT.researchBoostLine, {
        extra: short(text, toNumber(extra), true),
        gold: short(text, toNumber(mul(extra, rules.research.goldPerBoostedPoint))),
      }),
      command: boostCommand,
      refusal: refusal(boostCommand),
    },
    tabs,
  }
}
