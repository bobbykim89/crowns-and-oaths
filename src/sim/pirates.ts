import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import {
  freeFleetNumber,
  inNavalBattle,
  maxFleetMorale,
  PIRATES,
  withFleets,
  type Fleet,
  type Ship,
} from './navy'
import { shipOf } from './navy-rules'
import { atWar } from './war'

// Pirates: a side of their own at sea, like the rebels on land. They have no country, fight only the
// player's fleets, never move, and leave after some months.

/** Whether fleets of `a` and `b` fight: pirates against the player's only; any others when at war. */
export function navalHostile(state: GameState, a: string, b: string): boolean {
  const pa = a === PIRATES
  const pb = b === PIRATES
  if (pa || pb) return pa !== pb && (pa ? b : a) === state.player
  return atWar(state, a, b)
}

/**
 * A pirate fleet of `count` ships in `zone`: the pirates' coastal or deep ship type by the zone's kind, at full
 * hull and morale, holding the zone, leaving after the pirates' months.
 */
export function addPirateFleet(
  state: GameState,
  rules: GameRules,
  zone: string,
  count: number,
): GameState {
  const { pirates } = rules.navy
  const kind = rules.seas.find((z) => z.key === zone)?.kind ?? 'coastal'
  const type = pirates.ships[kind]
  let nextId = state.navy.nextId
  const ships = Array.from({ length: count }, (): Ship => ({
    id: `ship-${nextId++}`,
    type,
    hull: shipOf(rules, type).hull,
    home: '',
  }))
  const base: Fleet = {
    id: `fleet-${nextId++}`,
    country: PIRATES,
    number: freeFleetNumber(state, PIRATES),
    place: zone,
    docked: false,
    ships,
    admiral: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
    daysAway: 0,
    station: zone,
  }
  const fleet = { ...base, morale: maxFleetMorale(rules, base) }
  const s = withFleets(state, { [fleet.id]: fleet })
  const leaves = state.day + monthsToDays(rules, pirates.months)
  return {
    ...s,
    navy: { ...s.navy, nextId, pirates: { ...s.navy.pirates, [fleet.id]: { leaves } } },
  }
}

/** Pirate fleets on or past their day, not in a battle, leave; the record of a sunk one goes too. */
export function piratesLeaveDay(state: GameState): GameState {
  const entries = Object.entries(state.navy.pirates)
  if (entries.length === 0) return state
  const pirates: Record<string, { leaves: number }> = {}
  const gone: Record<string, null> = {}
  for (const [id, record] of entries) {
    if (!state.navy.fleets[id]) continue
    if (state.day >= record.leaves && !inNavalBattle(state, id)) gone[id] = null
    else pirates[id] = record
  }
  const s = withFleets(state, gone)
  return { ...s, navy: { ...s.navy, pirates } }
}
