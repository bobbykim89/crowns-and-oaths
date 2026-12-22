import { placementParams, placementProblem, slotsAt, type StockId } from './economy-rules'
import { findCandidate } from './advisors'
import { decisionProblems, NO_TARGETS } from './decisions'
import { fitMerchants } from './trade'
import {
  applyDiplomacyCommand,
  diplomacyRefusal,
  isDiplomacyCommand,
  type DiplomacyCommand,
} from './diplomacy-commands'
import { heirCost } from './dynasty'
import {
  applyTradeCommand,
  isTradeCommand,
  tradeRefusal,
  type TradeCommand,
} from './trade-commands'
import {
  applyMilitaryCommand,
  isMilitaryCommand,
  militaryCommandRefusal,
  type MilitaryCommand,
} from './military-commands'
import { applyEffects } from './event-effects'
import { withLog, withNews } from './world-log'
import { monthsToDays } from './modifiers'
import { isCapital } from './ownership'
import { eventOptionProblem, optionProblem, plotProblem, runPlot } from './plots'
import type { CountryState, ProvinceState } from './economy-state'
import { outsideEconomy } from './economy-state'
import { recordLargestArmy } from './records'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  applyNavyCommand,
  isNavyCommand,
  navyCommandRefusal,
  type NavyCommand,
} from './navy-commands'
import { hasUnlock } from './research'
import { applyWarCommand, isWarCommand, warCommandRefusal, type WarCommand } from './war-commands'
import {
  applyColonyCommand,
  colonyCommandRefusal,
  isColonyCommand,
  type ColonyCommand,
} from './colony-commands'
import {
  applyIntegrationCommand,
  integrationRefusal,
  isIntegrationCommand,
  type IntegrationCommand,
} from './integration'
import { applyDemolish, demolishRefusal, isDemolishCommand, type DemolishCommand } from './demolish'
import {
  applyResearchCommand,
  isResearchCommand,
  researchCommandRefusal,
  type ResearchCommand,
} from './research-commands'

// A player's action as data. It is checked and applied at once, between days and even while paused; a
// refusal comes back with its reason and leaves the state alone.

/** A command that starts a project in a province, paid for at once. */
export type BuildCommand =
  | { type: 'build'; province: string; building: string }
  | { type: 'raiseInfrastructure'; province: string }

export type Command =
  | BuildCommand
  | { type: 'setTaxLevel'; level: string }
  /** Hire a candidate, by its ID, into its type's empty post. */
  | { type: 'hireAdvisor'; advisor: string }
  /** Empty a post. */
  | { type: 'fireAdvisor'; advisorType: string }
  /** Answer a waiting event with one of its options. */
  | { type: 'answerEvent'; instance: string; option: string }
  /** Close a gamble's result once read. */
  | { type: 'dismissEvent'; instance: string }
  | { type: 'takeDecision'; decision: string }
  /** Name a child the heir, locking the choice while they live. */
  | { type: 'nameHeir'; person: string }
  /** Run a dark option against a child or the ruler. */
  | { type: 'plot'; plot: string; person: string }
  /** Play on past 1 January 500, once the year-500 question is asked. */
  | { type: 'keepPlaying' }
  | DiplomacyCommand
  | TradeCommand
  | MilitaryCommand
  | NavyCommand
  | WarCommand
  | ResearchCommand
  | ColonyCommand
  | IntegrationCommand
  | DemolishCommand

/** A localization key and the IDs its text names (a feature or terrain ID, never a number). */
export interface Refusal {
  reason: string
  params: Record<string, string>
}

export type CommandResult = { ok: true; state: GameState } | { ok: false; refusal: Refusal }

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** Gold, goods and base days of a command's project. */
export function commandCost(
  state: GameState,
  rules: GameRules,
  command: BuildCommand,
): { gold: Fixed; goods: Fixed; days: number } {
  if (command.type === 'build') {
    const building = rules.buildings.find((b) => b.id === command.building)
    if (!building) throw new Error(`no building "${command.building}"`)
    return { ...building.cost }
  }
  const { infrastructure } = rules
  const level = (state.provinces[command.province]?.infrastructure ?? 0) + 1
  return {
    gold: infrastructure.goldPerLevel * level,
    goods: infrastructure.goodsPerLevel * level,
    days: infrastructure.days,
  }
}

/** Why `country` can't give `command` now, or null when it can. */
export function commandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Command,
): Refusal | null {
  if (command.type === 'keepPlaying') {
    return state.campaign.yearEnd === 'asking' ? null : refuse('ui.campaign.refusal.notAsked')
  }
  if (command.type === 'answerEvent' || command.type === 'dismissEvent') {
    const here = state.countries[country]
    if (!here) return refuse('ui.build.notYours')
    const waiting = here.pending.find((p) => p.instance === command.instance)
    if (command.type === 'dismissEvent') {
      // A result or a notice is dismissed; an event or an ask is answered.
      return waiting && waiting.kind !== 'event' && waiting.kind !== 'ask'
        ? null
        : refuse('ui.event.gone')
    }
    if (waiting?.kind !== 'event') return refuse('ui.event.gone')
    const event = rules.events.events.find((e) => e.id === waiting.event)
    const option = event?.options.find((o) => o.id === command.option)
    if (!option) return refuse('ui.event.unknownOption')
    return eventOptionProblem(state, rules, country, waiting.targets, option)
  }
  if (isDiplomacyCommand(command)) {
    return diplomacyRefusal(state, rules, country, command)
  }
  if (isTradeCommand(command)) return tradeRefusal(state, rules, country, command)
  if (isMilitaryCommand(command)) return militaryCommandRefusal(state, rules, country, command)
  if (isNavyCommand(command)) return navyCommandRefusal(state, rules, country, command)
  if (isWarCommand(command)) return warCommandRefusal(state, rules, country, command)
  if (isResearchCommand(command)) return researchCommandRefusal(state, rules, country, command)
  if (isColonyCommand(command)) return colonyCommandRefusal(state, rules, country, command)
  if (isIntegrationCommand(command)) return integrationRefusal(state, rules, country, command)
  if (isDemolishCommand(command)) return demolishRefusal(state, rules, country, command)
  if (command.type === 'nameHeir') {
    if (!state.countries[country]) return refuse('ui.build.notYours')
    const dynasty = state.countries[country].dynasty
    if (!dynasty) return refuse('ui.family.noDynasty')
    if (!dynasty.children.some((c) => c.id === command.person)) return refuse('ui.family.notFound')
    const chosen = dynasty.children.find((c) => c.id === dynasty.chosenHeir)
    if (chosen) return refuse('ui.family.locked', { name: chosen.id })
    const cost = heirCost(rules, dynasty, command.person)
    if (cost.needsLaw && !hasUnlock(state, country, 'heir.daughter')) {
      return refuse('ui.family.needLaw')
    }
    return null
  }
  if (command.type === 'plot') {
    if (!state.countries[country]) return refuse('ui.build.notYours')
    const plot = rules.dynasty.plots.find((p) => p.id === command.plot)
    if (!plot) return refuse('ui.family.unknownPlot')
    // The lasting reason first: gold won't help a plot that can't run.
    const problem = plotProblem(state, rules, country, plot, command.person)
    if (problem !== null) return problem
    return optionProblem(state, rules, country, { ...NO_TARGETS, person: command.person }, [
      { kind: 'plot', plot: plot.id },
    ])
  }
  if (command.type === 'takeDecision') {
    const decision = rules.decisions.find((d) => d.id === command.decision)
    if (!decision) return refuse('ui.decision.unknown')
    return decisionProblems(state, rules, country, decision)[0] ?? null
  }
  if (command.type === 'hireAdvisor') {
    const here = state.countries[country]
    if (!here) return refuse('ui.build.notYours')
    const candidate = findCandidate(here, command.advisor)
    if (!candidate) return refuse('ui.advisor.gone')
    if (here.advisors[candidate.type]) return refuse('ui.advisor.postFilled')
    return null
  }
  if (command.type === 'fireAdvisor') {
    const here = state.countries[country]
    if (!here) return refuse('ui.build.notYours')
    if (!rules.advisors.types.some((t) => t.id === command.advisorType)) {
      return refuse('ui.advisor.unknownType')
    }
    if (!here.advisors[command.advisorType]) return refuse('ui.advisor.postEmpty')
    return null
  }
  if (command.type === 'setTaxLevel') {
    if (!state.countries[country]) return refuse('ui.build.notYours')
    if (!rules.government.taxLevels.some((l) => l.id === command.level)) {
      return refuse('ui.tax.unknown')
    }
    return null
  }
  const province = rules.provinces.find((p) => p.key === command.province)
  const here = state.provinces[command.province]
  const treasury = state.countries[country]
  if (!province || !here || !treasury || here.owner !== country) {
    return refuse('ui.build.notYours')
  }
  if (here.revolt) return refuse('ui.build.inRevolt')
  if (outsideEconomy(here)) return refuse('ui.build.occupied')

  if (command.type === 'build') {
    const building = rules.buildings.find((b) => b.id === command.building)
    if (!building) return refuse('ui.build.unknown')
    const capital = isCapital(state, province.key)
    const problem = placementProblem(building, province, capital)
    if (problem !== null) return refuse(problem, placementParams(building, province, capital))
    if (!building.stackable && here.buildings.includes(building.id)) {
      return refuse('ui.build.alreadyBuilt')
    }
    if (here.construction !== null) return refuse('ui.build.busy')
    if (here.buildings.length >= slotsAt(rules.infrastructure, here.infrastructure)) {
      return refuse('ui.build.noSlot')
    }
  } else {
    // The lasting reason first: at the highest level, finishing the current build won't help.
    if (here.infrastructure >= rules.infrastructure.maxLevel) {
      return refuse('ui.build.maxInfrastructure')
    }
    if (here.construction !== null) return refuse('ui.build.busy')
  }

  const cost = commandCost(state, rules, command)
  if (treasury.stock.gold < cost.gold) return refuse('ui.build.needGold')
  if (treasury.stock.goods < cost.goods) return refuse('ui.build.needGoods')
  return null
}

/** The game with `command` applied for `country`, or why it can't be. Never changes `state`. */
export function applyCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Command,
): CommandResult {
  const refusal = commandRefusal(state, rules, country, command)
  if (refusal !== null) return { ok: false, refusal }
  // An answer can burn a building (a merchant's guild or port): its merchants leave their routes at once.
  const result = applyChecked(state, rules, country, command)
  // A command can raise regiments at once (a mercenary hired): the largest army counts them today.
  return result.ok
    ? { ok: true, state: recordLargestArmy(fitMerchants(result.state, rules), country) }
    : result
}

/** `command` applied; `commandRefusal` has already passed it. */
function applyChecked(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Command,
): CommandResult {
  if (isDiplomacyCommand(command)) {
    return { ok: true, state: applyDiplomacyCommand(state, rules, country, command) }
  }
  if (isTradeCommand(command)) {
    return { ok: true, state: applyTradeCommand(state, rules, country, command) }
  }
  if (isMilitaryCommand(command)) {
    return { ok: true, state: applyMilitaryCommand(state, rules, country, command) }
  }
  if (isNavyCommand(command)) {
    return { ok: true, state: applyNavyCommand(state, rules, country, command) }
  }
  if (isWarCommand(command)) {
    return { ok: true, state: applyWarCommand(state, rules, country, command) }
  }
  if (isResearchCommand(command)) {
    return { ok: true, state: applyResearchCommand(state, rules, country, command) }
  }
  if (isColonyCommand(command)) {
    return { ok: true, state: applyColonyCommand(state, rules, country, command) }
  }
  if (isIntegrationCommand(command)) {
    return { ok: true, state: applyIntegrationCommand(state, rules, country, command) }
  }
  if (isDemolishCommand(command)) {
    return { ok: true, state: applyDemolish(state, rules, country, command) }
  }
  if (command.type === 'keepPlaying') {
    return { ok: true, state: { ...state, campaign: { ...state.campaign, yearEnd: 'kept' } } }
  }
  if (command.type === 'dismissEvent') {
    const here = state.countries[country]!
    const pending = here.pending.filter((p) => p.instance !== command.instance)
    return {
      ok: true,
      state: { ...state, countries: { ...state.countries, [country]: { ...here, pending } } },
    }
  }
  if (command.type === 'answerEvent') {
    const here = state.countries[country]!
    const at = here.pending.findIndex((p) => p.instance === command.instance)
    const waiting = here.pending[at]!
    // Checked by commandRefusal: an event, never a result or a notice.
    if (waiting.kind !== 'event') throw new Error(`"${command.instance}" is not an event`)
    const event = rules.events.events.find((e) => e.id === waiting.event)!
    const option = event.options.find((o) => o.id === command.option)!
    const removed = {
      ...state,
      countries: {
        ...state.countries,
        [country]: { ...here, pending: here.pending.filter((_, i) => i !== at) },
      },
    }
    const {
      state: after,
      outcome,
      targets: named,
    } = applyEffects(removed, rules, country, waiting.targets, option.effects, {
      from: 'event',
      id: event.id,
    })
    if (outcome === null) return { ok: true, state: after }
    // The result shows where the event was, before anything else waiting.
    const now = after.countries[country]!
    const pending = [...now.pending]
    pending.splice(at, 0, {
      kind: 'result',
      instance: `${waiting.instance}:result`,
      event: event.id,
      option: option.id,
      outcome,
      day: after.day,
      targets: named,
    })
    return {
      ok: true,
      state: { ...after, countries: { ...after.countries, [country]: { ...now, pending } } },
    }
  }
  if (command.type === 'takeDecision') {
    const decision = rules.decisions.find((d) => d.id === command.decision)!
    const { state: after } = applyEffects(state, rules, country, NO_TARGETS, decision.effects, {
      from: 'decision',
      id: decision.id,
    })
    const here = after.countries[country]!
    const decisions = {
      ...here.decisions,
      [decision.id]: after.day + monthsToDays(rules, decision.cooldownMonths),
    }
    const taken = { ...after, countries: { ...after.countries, [country]: { ...here, decisions } } }
    if (!decision.once) return { ok: true, state: taken }
    // A committing decision is world news; the player's own is only logged.
    const entry = { kind: 'decision' as const, country, decision: decision.id }
    return {
      ok: true,
      state:
        country === taken.player
          ? withLog(taken, rules, entry)
          : withNews(taken, rules, entry, [country]),
    }
  }
  if (command.type === 'nameHeir') {
    const here = state.countries[country]!
    const dynasty = here.dynasty!
    const cost = heirCost(rules, dynasty, command.person)
    const named: CountryState = {
      ...here,
      dynasty: { ...dynasty, chosenHeir: command.person },
      month: { ...here.month, stabilityEvents: here.month.stabilityEvents + cost.stability },
    }
    return { ok: true, state: { ...state, countries: { ...state.countries, [country]: named } } }
  }
  if (command.type === 'plot') {
    const plot = rules.dynasty.plots.find((p) => p.id === command.plot)!
    return { ok: true, state: runPlot(state, rules, country, plot, command.person) }
  }
  if (command.type === 'hireAdvisor' || command.type === 'fireAdvisor') {
    const here = state.countries[country]!
    let changed: CountryState
    if (command.type === 'hireAdvisor') {
      const hired = findCandidate(here, command.advisor)!
      changed = {
        ...here,
        advisors: { ...here.advisors, [hired.type]: hired },
        candidates: {
          ...here.candidates,
          [hired.type]: here.candidates[hired.type]!.filter((a) => a.id !== hired.id),
        },
      }
    } else {
      const advisors = { ...here.advisors }
      delete advisors[command.advisorType]
      changed = { ...here, advisors }
    }
    return { ok: true, state: { ...state, countries: { ...state.countries, [country]: changed } } }
  }
  if (command.type === 'setTaxLevel') {
    // Tax uses it from the next day; stability's target counts it by the days it is held.
    const taxed: CountryState = { ...state.countries[country]!, taxLevel: command.level }
    return { ok: true, state: { ...state, countries: { ...state.countries, [country]: taxed } } }
  }

  const cost = commandCost(state, rules, command)
  const treasury = state.countries[country]!
  const stock: Record<StockId, Fixed> = {
    ...treasury.stock,
    gold: treasury.stock.gold - cost.gold,
    goods: treasury.stock.goods - cost.goods,
  }
  const month = {
    ...treasury.month,
    gold: { ...treasury.month.gold, construction: treasury.month.gold.construction - cost.gold },
    goods: {
      ...treasury.month.goods,
      construction: treasury.month.goods.construction - cost.goods,
    },
  }
  const paid: CountryState = { ...treasury, stock, month }

  const here = state.provinces[command.province]!
  const started: ProvinceState = {
    ...here,
    construction:
      command.type === 'build'
        ? { kind: 'building', building: command.building, progress: 0 }
        : { kind: 'infrastructure', progress: 0 },
  }
  return {
    ok: true,
    state: {
      ...state,
      countries: { ...state.countries, [country]: paid },
      provinces: { ...state.provinces, [command.province]: started },
    },
  }
}
