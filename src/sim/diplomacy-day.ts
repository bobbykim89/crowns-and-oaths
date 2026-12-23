import { fromDayNumber } from './calendar'
import {
  baselineOf,
  powerGain,
  relationOf,
  withRelationChange,
  wholePoints,
  type DiplomacyState,
  type RelationAction,
  type Treaty,
} from './diplomacy'
import { pairKey } from './diplomacy-rules'
import type { CountryState } from './economy-state'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { notify } from './succession'
import { atWar } from './war'

// A day of diplomacy: every country's power refills, the improve and damage actions run, and royal marriages
// whose rulers no longer both reign end. On the 1st, non-aggression pacts run out and customs unions that
// fell too low break, and then each relationship drifts back toward its baseline. Draws no dice.

/** The day's diplomacy for every country: the refill, the actions, the endings, and on the 1st the drift. */
export function diplomacyDay(state: GameState, rules: GameRules): GameState {
  let s = runActions(refill(state, rules), rules)
  s = endBrokenMarriages(s)
  if (fromDayNumber(rules.calendar, s.day).day === 1) {
    const day = s.day
    s = endTreaties(s, (t) => t.kind === 'nonAggression' && t.until !== null && t.until <= day)
    const below = rules.diplomacy.customsUnionBreaksBelow
    s = endTreaties(
      s,
      (t) => t.kind === 'customsUnion' && wholePoints(relationOf(s, t.from, t.to)) < below,
    )
    s = drift(s, rules)
    s = withOldInsultsDropped(s, rules)
  }
  return s
}

/** The insults whose insulter may insult again dropped: they block and bar nothing any more. */
function withOldInsultsDropped(state: GameState, rules: GameRules): GameState {
  const wait = monthsToDays(rules, rules.diplomacy.insult.againMonths)
  const insults = state.diplomacy.insults.filter((i) => state.day < i.day + wait)
  if (insults.length === state.diplomacy.insults.length) return state
  return { ...state, diplomacy: { ...state.diplomacy, insults } }
}

/** The royal marriages whose rulers no longer both reign, ended with their notices. */
export function endBrokenMarriages(state: GameState): GameState {
  return endTreaties(state, (t) => t.kind === 'royalMarriage' && !stillWed(state, t))
}

/** Both rulers who married still reign. */
function stillWed(state: GameState, marriage: Treaty): boolean {
  const [a, b] = marriage.rulers ?? ['', '']
  return (
    state.countries[marriage.from]?.dynasty?.ruler.id === a &&
    state.countries[marriage.to]?.dynasty?.ruler.id === b
  )
}

/** The treaties that `ends` picks gone, each telling the player when they were a side. */
function endTreaties(state: GameState, ends: (t: Treaty) => boolean): GameState {
  const ending = state.diplomacy.treaties.filter(ends)
  if (ending.length === 0) return state
  let s: GameState = {
    ...state,
    diplomacy: { ...state.diplomacy, treaties: state.diplomacy.treaties.filter((t) => !ends(t)) },
  }
  for (const t of ending) {
    const other = t.from === s.player ? t.to : t.to === s.player ? t.from : null
    if (other === null) continue
    const treaty = t.kind as 'nonAggression' | 'customsUnion' | 'royalMarriage'
    s = notify(s, { notice: 'treatyEnded', country: s.player!, treaty, with: other })
  }
  return s
}

function refill(state: GameState, rules: GameRules): GameState {
  const { cap } = rules.diplomacy.power
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    const here = countries[id]
    if (!here) continue
    const gained = here.diplomaticPower + powerGain(state, rules, id).total
    countries[id] = { ...here, diplomaticPower: Math.max(0, Math.min(cap, gained)) }
  }
  return { ...state, countries }
}

/**
 * Each running action, in list order, pays its day of power and moves its relationship; one that can't pay,
 * or that reached 100 (improve) or 0 (damage), stops.
 */
function runActions(state: GameState, rules: GameRules): GameState {
  const { powerPerDay, pointsPerDay } = rules.diplomacy.action
  let s = state
  const kept: RelationAction[] = []
  for (const action of state.diplomacy.actions) {
    const here = s.countries[action.from]
    if (!here || here.diplomaticPower < powerPerDay) continue
    s = {
      ...s,
      countries: {
        ...s.countries,
        [action.from]: { ...here, diplomaticPower: here.diplomaticPower - powerPerDay },
      },
    }
    const change = action.kind === 'improve' ? pointsPerDay : -pointsPerDay
    s = withRelationChange(s, action.from, action.to, change)
    const now = relationOf(s, action.from, action.to)
    const done = action.kind === 'improve' ? now >= 100_000_000 : now <= 0
    if (!done) kept.push(action)
  }
  return { ...s, diplomacy: { ...s.diplomacy, actions: kept } }
}

/**
 * Each pair with no improve or damage running either way, and not at war with each other, moves
 * `driftPerMonth` toward its baseline.
 */
function drift(state: GameState, rules: GameRules): GameState {
  const step = rules.diplomacy.driftPerMonth
  const busy = new Set(
    state.diplomacy.actions.flatMap((a) => [`${a.from}|${a.to}`, `${a.to}|${a.from}`]),
  )
  const relations: Record<string, number> = { ...state.diplomacy.relations }
  rules.countries.forEach((a, i) => {
    for (const b of rules.countries.slice(i + 1)) {
      if (busy.has(`${a}|${b}`) || atWar(state, a, b)) continue
      const key = pairKey(a, b)
      const now = relations[key] ?? 0
      const baseline = baselineOf(state, rules, a, b)
      relations[key] =
        now > baseline ? Math.max(baseline, now - step) : Math.min(baseline, now + step)
    }
  })
  const diplomacy: DiplomacyState = { ...state.diplomacy, relations }
  return { ...state, diplomacy }
}
