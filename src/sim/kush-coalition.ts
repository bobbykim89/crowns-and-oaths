import { withRelationChange } from './diplomacy'
import { borders } from './event-effects'
import { factionOf } from './faction-rules'
import { mul, ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { notify } from './succession'
import { withTreaty } from './treaties'
import { touchesPlayer, withLog } from './world-log'

// The coalition against a runaway (Kush): once against each country, when a kingdom of the faction grows past
// its share of the land it started with or claims the throne, or an outsider takes enough of the faction's
// land, the kingdoms of the faction turn on it and pact among themselves.

/**
 * The coalition formed against `country`: every other country of the coalition's faction moves its relation
 * with it by the rule's amount, and each two of them that border each other sign a defensive pact (no
 * cost); logged, with the coalition notice for the player it turns on, or news of the world for a player it
 * touches (a member, or a neighbour or partner of its target); then never again.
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
  const entry = { kind: 'coalition', against: country } as const
  s = withLog(s, rules, entry)
  const player = s.player
  if (player === country) return notify(s, { notice: 'coalition', country, faction: rule.faction })
  if (player === null || !(others.includes(player) || touchesPlayer(s, rules, [country]))) return s
  return notify(s, { notice: 'world', country: player, entry: s.log.at(-1)! })
}

/**
 * On the 1st: the coalition forms against each country holding land that it hasn't yet turned on, in list
 * order: a country of its faction holding more than `growth` × the provinces it started with, any other
 * holding `outsiderProvinces` or more of the provinces of the faction's starting regions that it did not
 * start with.
 */
export function coalitionDay(state: GameState, rules: GameRules): GameState {
  const rule = rules.factions.coalition
  if (rule === null) return state
  const starts = rules.start.owners
  const regions = new Set(
    rules.provinces
      .filter((p) => {
        const owner = starts[p.key]
        return owner !== undefined && factionOf(rules, owner) === rule.faction
      })
      .map((p) => p.region),
  )
  const started = new Map<string, number>()
  for (const owner of Object.values(starts)) started.set(owner, (started.get(owner) ?? 0) + 1)
  const holds = new Map<string, number>()
  const taken = new Map<string, number>()
  for (const p of rules.provinces) {
    const owner = state.provinces[p.key]?.owner
    if (!owner) continue
    holds.set(owner, (holds.get(owner) ?? 0) + 1)
    if (regions.has(p.region) && starts[p.key] !== owner)
      taken.set(owner, (taken.get(owner) ?? 0) + 1)
  }
  let s = state
  for (const country of rules.countries) {
    if (s.factions[country]?.coalition !== false || !holds.has(country)) continue
    const runaway =
      factionOf(rules, country) === rule.faction
        ? // More than growth × started, in whole provinces against fixed point.
          holds.get(country)! * ONE > mul((started.get(country) ?? 0) * ONE, rule.growth)
        : (taken.get(country) ?? 0) >= rule.outsiderProvinces
    if (runaway) s = formCoalition(s, rules, country)
  }
  return s
}
