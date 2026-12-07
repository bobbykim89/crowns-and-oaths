import { fromDayNumber } from './calendar'
import { baselineOf, powerGain, type DiplomacyState } from './diplomacy'
import { pairKey } from './diplomacy-rules'
import type { CountryState } from './economy-state'
import type { GameRules, GameState } from './game'

// A day of diplomacy: every country's power refills, then on the 1st each relationship drifts back toward
// its baseline. Draws no dice.

/** The day's diplomacy for every country: the refill, then on the 1st the drift. */
export function diplomacyDay(state: GameState, rules: GameRules): GameState {
  let s = refill(state, rules)
  if (fromDayNumber(rules.calendar, s.day).day === 1) s = drift(s, rules)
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

/** Each pair with no improve or damage running either way moves `driftPerMonth` toward its baseline. */
function drift(state: GameState, rules: GameRules): GameState {
  const step = rules.diplomacy.driftPerMonth
  const busy = new Set(
    state.diplomacy.actions.flatMap((a) => [`${a.from}|${a.to}`, `${a.to}|${a.from}`]),
  )
  const relations: Record<string, number> = { ...state.diplomacy.relations }
  rules.countries.forEach((a, i) => {
    for (const b of rules.countries.slice(i + 1)) {
      if (busy.has(`${a}|${b}`)) continue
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
