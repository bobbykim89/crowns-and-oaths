import { cargoMoves } from './ai-cargo'
import { stageStep } from './ai-stages'
import { regimentStrength } from './ai-strength'
import { armyBudget, armyDue, armyOrder, recruitMoves, upkeepOf } from './ai-armies'
import { colonyMove, settleMove } from './ai-colonies'
import { integrationMove } from './ai-integration'
import { diplomacyMove } from './ai-diplomacy'
import { decisionMove, meterCrisisMove } from './ai-factions'
import { fleetMoves } from './ai-fleets'
import { advisorMove, buildMove, settingMoves, wageRoom, wagesOf } from './ai-economy'
import { admiralMove, navyCrisisMoves, navySettingMoves, portMove, shipMove } from './ai-navy'
import { equipmentRouteMove, foodRouteMove, importStops, isInvestment, routeMove } from './ai-trade'
import { investFee, withSavings } from './ai-savings'
import { peaceMoves, warMoves } from './ai-war'
import { profileOf } from './ai-rules'
import { fromDayNumber } from './calendar'
import { armyUpkeep } from './military'
import { commanderSalary } from './commanders'
import { applyCommand, commandRefusal, type Command } from './commands'
import { isDormant } from './faction-rules'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'

// The AI's turn: each AI country thinks once a month on its own day (crisis first, then its goals), issuing
// commands through `applyCommand` like the player; a refused command is skipped.

/** The countries the AI plays: those holding land, but the player and the sleeping. */
export function aiCountries(state: GameState, rules: GameRules): readonly string[] {
  return rules.countries.filter(
    (c) =>
      c !== state.player &&
      state.countries[c] !== undefined &&
      !isDormant(state, rules, c) &&
      ownedBy(state, rules, c).length > 0,
  )
}

/** Whether `country` thinks today: on the day of the month its place in the country list, mod 28, + 1. */
export function thinksToday(state: GameState, rules: GameRules, country: string): boolean {
  const index = rules.countries.indexOf(country)
  return index >= 0 && fromDayNumber(rules.calendar, state.day).day === (index % 28) + 1
}

/** `command` applied for `country` if allowed; otherwise `state` unchanged. */
function tryCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Command,
): { state: GameState; ok: boolean } {
  const result = applyCommand(state, rules, country, command)
  return result.ok ? { state: result.state, ok: true } : { state, ok: false }
}

/**
 * The crisis a think handles first. In debt, or paying its advisors more than it may (`wageRoom`) while the gold can't
 * carry `reserveMonths` of their pay, it fires the costliest (ties by type), one a think. In debt it dismisses every commander leading no army. Then spending
 * (regiments and commanders' salaries) over its army budget while the gold can't carry `reserveMonths` of it, in debt
 * included. It sheds down to the budget at once: commanders leading no army (the costliest first), then mercenary
 * regiments, then the weakest regiments, a commander whose army is gone dismissed with it. Only what can go counts: a
 * regiment fighting a battle stays, and the savings come from the next one.
 */
function crisisMoves(state: GameState, rules: GameRules, country: string): Command[] {
  const here = state.countries[country]!
  const gold = here.stock.gold
  const moves: Command[] = []
  const { reserveMonths, economy } = rules.ai
  const overpaid =
    gold < reserveMonths * wagesOf(rules, here) &&
    wageRoom(state, rules, country, economy.advisorShare) < 0
  if (gold < 0 || overpaid) {
    let costliest: { type: string; stat: number } | null = null
    for (const type of rules.advisors.types) {
      const advisor = here.advisors[type.id]
      if (advisor && (costliest === null || advisor.stat > costliest.stat))
        costliest = { type: type.id, stat: advisor.stat }
    }
    if (costliest !== null) moves.push({ type: 'fireAdvisor', advisorType: costliest.type })
  }
  const budget = armyBudget(state, rules, country)
  let spending = upkeepOf(state, rules, country)
  const short = () => spending > budget && gold < rules.ai.reserveMonths * spending
  const allowed = (command: Command) => commandRefusal(state, rules, country, command) === null
  const armies = Object.values(state.military.armies).filter((a) => a.country === country)
  const leading = new Set(armies.map((a) => a.commander))
  const salaryOf = new Map(
    (state.military.commanders[country] ?? []).map((c) => [c.id, commanderSalary(rules, c)]),
  )
  const idle = [...salaryOf].filter(([id]) => !leading.has(id)).sort((a, b) => b[1] - a[1])
  // In debt, a commander leading no army goes whatever the budget says; otherwise only while short.
  for (const [id, salary] of idle) {
    if (gold >= 0 && !short()) break
    const dismiss: Command = { type: 'dismissCommander', commander: id }
    if (!allowed(dismiss)) continue
    moves.push(dismiss)
    spending -= salary
  }
  if (!short()) return moves
  const regiments = armies
    .flatMap((a) => a.regiments.map((r) => ({ r, a })))
    .sort(
      (x, y) =>
        Number(y.r.mercenary !== null) - Number(x.r.mercenary !== null) ||
        regimentStrength(rules, x.r) - regimentStrength(rules, y.r),
    )
  const left = new Map(armies.map((a) => [a.id, a.regiments.length]))
  for (const { r, a } of regiments) {
    if (!short()) return moves
    const disband: Command = { type: 'disbandRegiment', regiment: r.id }
    if (!allowed(disband)) continue
    moves.push(disband)
    spending -= armyUpkeep(rules, { ...a, regiments: [r] })
    const remaining = left.get(a.id)! - 1
    left.set(a.id, remaining)
    if (remaining === 0 && a.commander !== null && short()) {
      moves.push({ type: 'dismissCommander', commander: a.commander })
      spending -= salaryOf.get(a.commander) ?? 0
    }
  }
  return moves
}

/**
 * The commands at `i` issued as one: a pact broken and war declared on the same target go together, so a pact
 * is never broken for a war that doesn't follow; so do a regiment sent home and the one recruited in its place,
 * so a swap never leaves an army weaker; anything else alone.
 */
function unitAt(commands: readonly Command[], i: number): readonly Command[] {
  const [first, next] = [commands[i]!, commands[i + 1]]
  const war =
    first.type === 'breakTreaty' && next?.type === 'declareWar' && next.target === first.target
  const swap = first.type === 'disbandRegiment' && next?.type === 'recruit'
  return next && (war || swap) ? [first, next] : [first]
}

/** `commands` applied for `country` in order if every one is allowed; otherwise `state` unchanged. */
function tryAll(
  state: GameState,
  rules: GameRules,
  country: string,
  commands: readonly Command[],
): { state: GameState; ok: boolean } {
  let s = state
  for (const command of commands) {
    const done = tryCommand(s, rules, country, command)
    if (!done.ok) return { state, ok: false }
    s = done.state
  }
  return { state: s, ok: true }
}

/** What a think may issue, in order: each step names its commands for the state as it stands. */
type Step = (state: GameState, rules: GameRules, country: string) => readonly Command[]

const STEPS: readonly Step[] = [peaceMoves, warMoves, recruitMoves]

/** A step that issues at most one command a think, outside `actionsPerMonth`. */
type OneStep = (state: GameState, rules: GameRules, country: string) => Command | null

/** One command each a think, in this order: the route it opens (`routeMove`) comes between the two lists. */
const BEFORE_TRADE: readonly OneStep[] = [
  diplomacyMove,
  decisionMove,
  colonyMove,
  settleMove,
  integrationMove,
]
const AFTER_TRADE: readonly OneStep[] = [portMove, buildMove, advisorMove, shipMove, admiralMove]

/**
 * One think of `country`: its savings brought up to date, then the crisis first, all of it (the army's, the navy's, then its meter's decision), then
 * its settings (tax level, research and the navy's targets), then its goals, at most `actionsPerMonth` commands
 * issued, then its fleets' jobs, then each one-a-think step once.
 */
export function think(state: GameState, rules: GameRules, country: string): GameState {
  let s = withSavings(stageStep(state, rules, country), rules, country)
  for (const command of crisisMoves(s, rules, country))
    s = tryCommand(s, rules, country, command).state
  for (const command of navyCrisisMoves(s, rules, country))
    s = tryCommand(s, rules, country, command).state
  const crisisDecision = meterCrisisMove(s, rules, country)
  if (crisisDecision !== null) s = tryCommand(s, rules, country, crisisDecision).state
  s = tryAll(s, rules, country, foodRouteMove(s, rules, country)).state
  s = tryAll(s, rules, country, equipmentRouteMove(s, rules, country)).state
  s = tryAll(s, rules, country, importStops(s, rules, country)).state
  for (const command of [
    ...settingMoves(s, rules, country),
    ...navySettingMoves(s, rules, country),
  ])
    s = tryCommand(s, rules, country, command).state
  let left = profileOf(state, rules, country).actionsPerMonth
  goals: for (const step of STEPS) {
    const commands = step(s, rules, country)
    for (let i = 0; i < commands.length;) {
      if (left <= 0) break goals
      const unit = unitAt(commands, i)
      i += unit.length
      if (unit.length > left) continue
      const done = tryAll(s, rules, country, unit)
      s = done.state
      if (done.ok) left -= unit.length
    }
  }
  for (const command of fleetMoves(s, rules, country))
    s = tryCommand(s, rules, country, command).state
  const oneEach = (steps: readonly OneStep[]) => {
    for (const step of steps) {
      const command = step(s, rules, country)
      if (command !== null) s = tryCommand(s, rules, country, command).state
    }
  }
  oneEach(BEFORE_TRADE)
  const routes = routeMove(s, rules, country)
  const feesBefore = s.countries[country]!.month.gold.routes
  s = tryAll(s, rules, country, routes).state
  if (routes.some(isInvestment))
    s = investFee(s, country, feesBefore - s.countries[country]!.month.gold.routes)
  for (const command of cargoMoves(s, rules, country))
    s = tryCommand(s, rules, country, command).state
  oneEach(AFTER_TRADE)
  return s
}

/** Each of `country`'s armies due today takes its order. */
function moveArmies(state: GameState, rules: GameRules, country: string): GameState {
  let s = state
  for (const id of Object.keys(state.military.armies)) {
    const army = s.military.armies[id]
    if (army?.country !== country || !armyDue(s, rules, army)) continue
    const order = armyOrder(s, rules, army)
    if (order !== null) s = tryCommand(s, rules, country, order).state
  }
  return s
}

/** The AI's day: nothing while it is off; each country whose day it is thinks, then its due armies move. */
export function aiDay(state: GameState, rules: GameRules): GameState {
  if (!state.ai) return state
  let s = state
  for (const country of aiCountries(state, rules)) {
    if (thinksToday(s, rules, country)) s = think(s, rules, country)
    s = moveArmies(s, rules, country)
  }
  return s
}
