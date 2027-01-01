import { temperamentOf } from './ai-factions'
import { isFriend, profileOf, rivalOf } from './ai-rules'
import { strengthOf } from './ai-strength'
import { rivalForWar } from './ai-targets'
import { landNeighbours, warTarget } from './ai-war'
import { commandRefusal, type Command } from './commands'
import { hasTreaty } from './diplomacy'
import { mulWide } from './fixed'
import type { GameRules, GameState } from './game'
import { ownedBy } from './ownership'
import { routeEnds } from './trade'
import type { ProposedTreaty } from './treaties'
import { atWar } from './war'

// The AI's diplomacy at its think, one command a month: the treaties its profile wants, proposed in order (an
// embassy first where one is needed), else an embargo on a rival.

export interface TreatyWant {
  partner: string
  treaty: ProposedTreaty
}

/**
 * The treaties `country` wants, in order: an alliance, else a defensive pact, with each friend that counts one
 * of its rivals a rival too; a non-aggression pact with each land neighbour it doesn't mean to fight and isn't
 * strong enough to and holds no old claim on (below its profile's ratio of the neighbour's strength; any it doesn't mean to fight, for a
 * temperament with `pactsWithNeighbours`); a customs union with each partner
 * of an international route it owns or that runs to it. Never with a rival or a country at war with it, and
 * never a treaty the pair already holds (an alliance stands in for the defensive pact).
 */
export function treatyWants(
  state: GameState,
  rules: GameRules,
  country: string,
  target: () => string | null = () => warTarget(state, rules, country),
): TreatyWant[] {
  const profile = profileOf(state, rules, country)
  const open = (c: string) =>
    c !== country &&
    state.countries[c] !== undefined &&
    ownedBy(state, rules, c).length > 0 &&
    !rivalOf(state, rules, country, c) &&
    !atWar(state, country, c)
  const held = (c: string, treaty: ProposedTreaty) => hasTreaty(state, rules, treaty, country, c)
  const wants: TreatyWant[] = []
  const rivals = rules.countries.filter((r) => rivalOf(state, rules, country, r))
  for (const c of rules.countries) {
    if (!open(c) || !isFriend(rules, profile, c)) continue
    if (!rivals.some((r) => rivalOf(state, rules, c, r))) continue
    if (held(c, 'alliance')) continue
    wants.push({ partner: c, treaty: 'alliance' })
    if (!held(c, 'defensivePact')) wants.push({ partner: c, treaty: 'defensivePact' })
  }
  const neighbours = landNeighbours(state, rules, country)
  const mine = strengthOf(state, rules, [country])
  // A temperament that wants peace with its neighbours wants a pact with each, however weak.
  const everyNeighbour = temperamentOf(state, rules, country)?.pactsWithNeighbours === true
  let fights: string | null | undefined
  for (const c of rules.countries) {
    if (!neighbours.has(c) || !open(c) || held(c, 'nonAggression')) continue
    // Its pact with a rival for war (an old claim's holder) would be broken to declare: none is asked for.
    if (rivalForWar(state, rules, country, c)) continue
    if (!everyNeighbour && mine >= mulWide(profile.ratio, strengthOf(state, rules, [c]))) continue
    // The war target is a search of the map: worked out only when a pact is in question.
    if (fights === undefined) fights = target()
    if (c !== fights) wants.push({ partner: c, treaty: 'nonAggression' })
  }
  const traders = new Set<string>()
  for (const r of state.trade.routes) {
    for (const end of routeEnds(r)) {
      if (r.owner === country) traders.add(end)
      else if (end === country) traders.add(r.owner)
    }
  }
  for (const c of rules.countries) {
    if (traders.has(c) && open(c) && !held(c, 'customsUnion'))
      wants.push({ partner: c, treaty: 'customsUnion' })
  }
  return wants
}

/**
 * What `country` does for its treaties at its think: the first want it may propose now, or the embassy a want
 * lacks in its place; with none, an embargo on a rival.
 */
export function diplomacyMove(state: GameState, rules: GameRules, country: string): Command | null {
  const propose = (target: string, treaty: ProposedTreaty): Command => ({
    type: 'propose',
    target,
    treaty,
  })
  for (const want of treatyWants(state, rules, country)) {
    const command = propose(want.partner, want.treaty)
    const problem = commandRefusal(state, rules, country, command)
    if (problem === null) return command
    if (problem.reason !== 'ui.diplomacy.noEmbassy') continue
    const embassy = propose(want.partner, 'embassy')
    if (commandRefusal(state, rules, country, embassy) === null) return embassy
  }
  return embargoMove(state, rules, country)
}

/** With a profile that embargoes its rivals, the first rival in the countries' order it may embargo now. */
export function embargoMove(state: GameState, rules: GameRules, country: string): Command | null {
  if (!profileOf(state, rules, country).embargoRivals) return null
  for (const c of rules.countries) {
    if (!rivalOf(state, rules, country, c)) continue
    const command: Command = { type: 'embargo', target: c, on: true }
    if (commandRefusal(state, rules, country, command) === null) return command
  }
  return null
}
