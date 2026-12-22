import { demolition } from './classes'
import type { Refusal } from './commands'
import { outsideEconomy } from './economy-state'
import type { GameRules, GameState } from './game'
import { cancelOrder } from './navy-commands'
import type { ShipOrder } from './navy'
import { cancelRefit } from './navy-day'
import { isCargoType } from './navy-rules'
import { withoutPortTargets } from './ownership'

// Demolishing (Phase 18d): a player's finished building torn down, free and at once. Its workers take open jobs
// of their own kind in the province (see `demolition`); the AI never demolishes.

/** Tear down the building at `index` in `province`, which must still be `building`. */
export type DemolishCommand = {
  type: 'demolish'
  province: string
  index: number
  building: string
}

export function isDemolishCommand(command: { type: string }): command is DemolishCommand {
  return command.type === 'demolish'
}

const refuse = (reason: string): Refusal => ({ reason, params: {} })

/** Why `country` can't demolish now, or null: as building, its own province outside revolt and occupation. */
export function demolishRefusal(
  state: GameState,
  _rules: GameRules,
  country: string,
  command: DemolishCommand,
): Refusal | null {
  const here = state.provinces[command.province]
  if (!here || here.owner !== country) return refuse('ui.build.notYours')
  if (here.revolt) return refuse('ui.build.inRevolt')
  if (outsideEconomy(here)) return refuse('ui.build.occupied')
  // A stale order, after the list changed, names a building no longer at its place.
  if (here.buildings[command.index] !== command.building) return refuse('ui.demolish.gone')
  // An event waiting on this building (an earthquake's repair or ruin) is answered first.
  const waiting = state.countries[country]?.pending.some(
    (p) =>
      p.kind === 'event' &&
      p.targets.province === command.province &&
      p.targets.building === command.building,
  )
  if (waiting) return refuse('ui.demolish.eventWaiting')
  return null
}

/**
 * The game with the building gone and its workers moved; `demolishRefusal` has passed it. With its province's
 * last shipyard gone, its ship orders are cancelled with a full refund; with its last military port, its refits,
 * its warship orders (refunded) and its ship targets: as when the province changes owner.
 */
export function applyDemolish(
  state: GameState,
  rules: GameRules,
  _country: string,
  command: DemolishCommand,
): GameState {
  const key = command.province
  const { here } = demolition(state, rules, key, command.index)
  let s: GameState = { ...state, provinces: { ...state.provinces, [key]: here } }
  const still = (effect: 'shipyard' | 'militaryPort') =>
    here.buildings.some((id) => rules.buildings.find((b) => b.id === id)?.effects[effect] === true)
  if (!still('shipyard')) {
    for (const order of s.navy.orders.filter((o) => o.province === key))
      s = cancelOrder(s, rules, order, true)
  }
  if (!still('militaryPort')) {
    for (const refit of s.navy.refits.filter((r) => r.province === key)) s = cancelRefit(s, refit)
    // Every order that would dock a warship there (a replacement, or a warship ordered by hand); cargo ships stay.
    const warship = (o: ShipOrder) => o.replacement || !isCargoType(o.type)
    for (const order of s.navy.orders.filter((o) => o.province === key && warship(o)))
      s = cancelOrder(s, rules, order, true)
    s = { ...s, navy: withoutPortTargets(s.navy, key) }
  }
  return s
}
