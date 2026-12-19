import type { CountryState } from './economy-state'
import { mul, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { addModifier, monthsToDays } from './modifiers'
import { warsOf } from './war'

// War fatigue: when a country's last war ends, its war support is back at full and what it had lost becomes
// fatigue, a penalty to its stability target and tax that fades each 1st.

const SOURCE = 'warFatigue'
const HUNDRED = 100_000_000

/** `country` with its War fatigue modifiers set from its fatigue: none at 0. */
export function withFatigueModifiers(
  country: CountryState,
  rules: GameRules,
  day: number,
): CountryState {
  const { fatigue } = country.support
  const rule = rules.military.war.support.fatigue
  const kept = {
    ...country,
    modifiers: country.modifiers.filter((m) => !(m.from === 'military' && m.source === SOURCE)),
  }
  if (fatigue <= 0) return kept
  // It lasts as long as the fading takes, so the tooltip's months left are right.
  const until = day + monthsToDays(rules, Math.ceil(fatigue / rule.fade))
  const modifier = (kind: 'stabilityTarget' | 'tax', per: Fixed) => ({
    from: 'military' as const,
    source: SOURCE,
    kind,
    amount: 0 - mul(fatigue, per),
    province: null,
    until,
  })
  return addModifier(
    addModifier(kept, modifier('stabilityTarget', rule.stability)),
    modifier('tax', rule.tax),
  )
}

/**
 * Each of `countries` with no war left back at full support, what it had lost added to its war fatigue (at most
 * 100); one still at war, or already full, unchanged.
 */
export function supportAtPeace(
  state: GameState,
  rules: GameRules,
  countries: readonly string[],
): GameState {
  const { start } = rules.military.war.support
  let countriesNow: Record<string, CountryState> | null = null
  for (const c of new Set(countries)) {
    const here = state.countries[c]
    if (!here || here.support.value >= start || warsOf(state, c).length > 0) continue
    const fatigue = Math.min(HUNDRED, here.support.fatigue + start - here.support.value)
    const support = { ...here.support, value: start, fatigue }
    countriesNow ??= { ...state.countries }
    countriesNow[c] = withFatigueModifiers({ ...here, support }, rules, state.day)
  }
  return countriesNow ? { ...state, countries: countriesNow } : state
}
