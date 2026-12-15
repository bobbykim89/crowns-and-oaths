import { withRelationChange } from './diplomacy'
import { borders } from './event-effects'
import { factionOf } from './faction-rules'
import { mul, ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { notify } from './succession'
import { withTreaty } from './treaties'
import { withLog } from './world-log'

// The coalition against a rising kingdom (Kush): once per player, when it grows past its share of the land it
// started with or claims the throne, the other kingdoms of its faction turn on it and pact among themselves.

/**
 * The coalition formed against `country`: every other country of the coalition's faction moves its relation
 * with it by the rule's amount, and each two of them that border each other sign a defensive pact (no
 * cost); a notice for the player; then never again.
 */
export function formCoalition(state: GameState, rules: GameRules, country: string): GameState {
  const rule = rules.factions.coalition
  const here = state.factions[country]
  if (rule === null || !here || here.coalition) return state
  const others = rules.countries.filter(
    (c) =>
      c !== country &&
      factionOf(rules, c) === rule.faction &&
      state.countries[c] !== undefined &&
      Object.values(state.provinces).some((p) => p.owner === c),
  )
  let s: GameState = {
    ...state,
    factions: { ...state.factions, [country]: { ...here, coalition: true } },
  }
  for (const c of others) s = withRelationChange(s, c, country, rule.relation)
  for (let i = 0; i < others.length; i++) {
    for (let j = i + 1; j < others.length; j++) {
      const [a, b] = [others[i]!, others[j]!]
      if (borders(s, rules, a, b)) s = withTreaty(s, rules, 'defensivePact', a, b)
    }
  }
  s = withLog(s, rules, { kind: 'coalition', against: country })
  return notify(s, { notice: 'coalition', country, faction: rule.faction })
}

/** On the 1st: the coalition forms against the player of its faction once it holds more than its growth allows. */
export function coalitionDay(state: GameState, rules: GameRules): GameState {
  const rule = rules.factions.coalition
  const player = state.player
  if (rule === null || player === null || factionOf(rules, player) !== rule.faction) return state
  if (state.factions[player]?.coalition !== false) return state
  const started = Object.values(rules.start.owners).filter((o) => o === player).length
  const holds = Object.values(state.provinces).filter((p) => p.owner === player).length
  // More than growth × started, in whole provinces against fixed point.
  return holds * ONE > mul(started * ONE, rule.growth) ? formCoalition(state, rules, player) : state
}
