import type { ProvinceState } from './economy-state'
import { mul, ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { REBELS, type Army } from './military'
import { controllerOf } from './ownership'
import { fortressIn, researchBonus } from './research'
import { siegeCutStat } from './research-rules'
import { notify } from './succession'
import { sideOf } from './war'

// Occupation and sieges: an army of a war side standing in a province the other side controls, with no
// army of that side there, counts days; when they're done its side takes the province. Without a fortress that is
// a short occupation, with one a siege the artillery shortens. Rebels never occupy and are never besieged.

/** An army ID's number, for ordering armies by ID. */
const idNumber = (army: Army) => Number(army.id.replace(/\D/g, '')) || 0

/** Whether a working fortress stands in `province`. */
export function hasFortress(state: GameState, rules: GameRules, province: string): boolean {
  return (state.provinces[province]?.buildings ?? []).some(
    (id) => rules.buildings.find((b) => b.id === id)?.effects.fortress != null,
  )
}

/**
 * Days `country`'s side needs to take `province` now: occupyDays without a fortress; with one fortressDays ×
 * (1 + its controller's Fortification) × (1 − the artillery's cuts and each army's Siege Rig), rounded up, at
 * least minDays.
 */
export function siegeDays(
  state: GameState,
  rules: GameRules,
  province: string,
  country: string,
): number {
  const { siege } = rules.military.war
  const fortress = fortressIn(state, rules, province)
  if (fortress === null) return siege.occupyDays
  const side = sideOf(state, country)
  let cut = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.province !== province) continue
    if (army.country !== country && (side === null || sideOf(state, army.country) !== side))
      continue
    for (const r of army.regiments) {
      cut +=
        (siege.cut[r.unit] ?? 0) + researchBonus(state, rules, army.country, siegeCutStat(r.unit))
    }
  }
  if (cut >= ONE) return siege.minDays
  const days = mul(siege.fortressDays * ONE, ONE + fortress.efficiency)
  return Math.max(siege.minDays, Math.ceil(mul(days, ONE - cut) / ONE))
}

/**
 * The day's sieges: each province held by one side, with an army of the other side and none of its own,
 * counts a day for the other side (resetting when the besieger changes); one taken changes controller (its
 * owner's side retaking clears the occupier). A siege with no besieger left, or a hostile army present, ends.
 */
export function siegeDay(state: GameState, rules: GameRules): GameState {
  if (state.war.current === null) return state
  const byProvince = new Map<string, Army[]>()
  for (const army of Object.values(state.military.armies)) {
    if (army.retreating) continue
    byProvince.set(army.province, [...(byProvince.get(army.province) ?? []), army])
  }
  let s = state
  let provinces: Record<string, ProvinceState> | null = null
  const set = (key: string, here: ProvinceState) => {
    provinces ??= { ...state.provinces }
    provinces[key] = here
  }
  const taken: { province: string; country: string; occupied: boolean }[] = []
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (!here) continue
    const controller = controllerOf(state, p.key)
    const held = controller === null ? null : sideOf(state, controller)
    const armies = byProvince.get(p.key) ?? []
    const attackers =
      held === null
        ? []
        : armies.filter((a) => {
            const side = a.country === REBELS ? null : sideOf(state, a.country)
            return side !== null && side !== held
          })
    // Only an army standing still besieges; one marching through neither besieges nor blocks its side.
    const besiegers = attackers
      .filter((a) => a.path.length === 0)
      .sort((a, b) => idNumber(a) - idNumber(b))
    const blocked = armies.some((a) => !attackers.includes(a))
    if (besiegers.length === 0 || blocked) {
      if (here.siege !== null) set(p.key, { ...here, siege: null })
      continue
    }
    const country = besiegers[0]!.country
    const side = sideOf(state, country)
    const days =
      here.siege !== null && sideOf(state, here.siege.country) === side ? here.siege.days + 1 : 1
    if (days < siegeDays(state, rules, p.key, country)) {
      set(p.key, { ...here, siege: { country, days } })
      continue
    }
    const retaken = here.owner !== null && sideOf(state, here.owner) === side
    const occupier = retaken ? null : country
    set(p.key, { ...here, occupier, siege: null })
    taken.push({ province: p.key, country, occupied: occupier !== null })
  }
  if (provinces) s = { ...s, provinces }
  const player = s.player
  const playerSide = player === null ? null : sideOf(s, player)
  for (const t of taken) {
    if (player === null || playerSide === null || sideOf(s, t.country) !== playerSide) continue
    s = notify(s, {
      notice: 'siegeWon',
      country: player,
      province: t.province,
      occupied: t.occupied,
    })
  }
  return s
}
