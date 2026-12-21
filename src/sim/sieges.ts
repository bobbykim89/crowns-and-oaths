import type { ProvinceState } from './economy-state'
import { mul, ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { REBELS, type Army } from './military'
import { controllerOf } from './ownership'
import { fortressIn, researchBonus } from './research'
import { siegeCutStat } from './research-rules'
import { headline } from './succession'
import { atWar, onSameSide, sideIn, warBetween } from './war'

// Occupation and sieges: an army standing in a province controlled by a country it is at war with, with no
// other army there, counts days; when they're done its side takes the province. Without a fortress that is
// a short occupation, with one a siege the artillery shortens. Rebels never occupy and are never besieged.

/** An army ID's number, for ordering armies by ID. */
const idNumber = (army: Army) => Number(army.id.replace(/\D/g, '')) || 0

/** Whether a fortress stands in `province`, its terrain's included. */
export function hasFortress(state: GameState, rules: GameRules, province: string): boolean {
  return fortressIn(state, rules, province) !== null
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
  let cut = 0
  for (const army of Object.values(state.military.armies)) {
    if (army.province !== province) continue
    if (army.country === REBELS || !onSameSide(state, army.country, country)) continue
    for (const r of army.regiments) {
      cut +=
        (siege.cut[r.unit] ?? 0) + researchBonus(state, rules, army.country, siegeCutStat(r.unit))
    }
  }
  if (cut >= ONE) return siege.minDays
  // The days a full fortress adds over none, × its staffing.
  const full = mul(siege.fortressDays * ONE, ONE + fortress.efficiency)
  const days = siege.occupyDays * ONE + mul(full - siege.occupyDays * ONE, fortress.staffing)
  return Math.max(siege.minDays, Math.ceil(mul(days, ONE - cut) / ONE))
}

/**
 * The day's sieges: each province held by one side, with an army of the other side and none of its own,
 * counts a day for the other side (resetting when the besieger changes); one taken changes controller (its
 * owner's side retaking clears the occupier). A siege with no besieger left, or a hostile army present, ends.
 */
export function siegeDay(state: GameState, rules: GameRules): GameState {
  if (state.war.wars.length === 0) return state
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
  const taken: { province: string; country: string; owner: string | null; occupied: boolean }[] = []
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (!here) continue
    const controller = controllerOf(state, p.key)
    const armies = byProvince.get(p.key) ?? []
    const attackers =
      controller === null
        ? []
        : armies.filter((a) => a.country !== REBELS && atWar(state, a.country, controller))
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
    const days =
      here.siege !== null && onSameSide(state, here.siege.country, country)
        ? here.siege.days + 1
        : 1
    if (days < siegeDays(state, rules, p.key, country)) {
      set(p.key, { ...here, siege: { country, days } })
      continue
    }
    // Taken back for its owner when the besieger is the owner, fights on its side against the controller, or
    // isn't at war with the owner at all (it only drove out the controller).
    const war = warBetween(state, country, controller!)
    const retaken =
      here.owner !== null &&
      (here.owner === country ||
        (war !== null && sideIn(war, here.owner) === sideIn(war, country)) ||
        !atWar(state, country, here.owner))
    const occupier = retaken ? null : country
    set(p.key, { ...here, occupier, siege: null })
    taken.push({ province: p.key, country, owner: here.owner, occupied: occupier !== null })
  }
  if (provinces) s = { ...s, provinces }
  const player = s.player
  for (const t of taken) {
    if (player === null) continue
    if (onSameSide(s, player, t.country)) {
      s = headline(s, {
        kind: t.occupied ? 'took' : 'retook',
        province: t.province,
        by: t.country,
      })
    } else if (t.occupied && t.owner === player) {
      s = headline(s, { kind: 'lost', province: t.province, by: t.country })
    }
  }
  return s
}
