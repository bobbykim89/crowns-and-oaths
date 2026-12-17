import { isColony } from './faction-rules'
import { resisting } from './colonization'
import { recordColonyLost } from './records'
import type { CountryState, Modifier } from './economy-state'
import type { GameRules, GameState } from './game'
import { freeArmyNumber, inBattle, maxMorale, REBELS, type Army } from './military'
import { addModifier, monthsToDays } from './modifiers'
import { inGreatRevolt } from './great-revolts'
import { cedeProvince, ownedBy } from './ownership'
import { localStability } from './stability'
import { notify } from './succession'

// Rebels: an army that rises in each of the player's provinces in revolt, never moves, ends the revolt
// when beaten, and takes the province when left unbeaten for 6 months. Other countries' revolts raise none
// until the AI can fight them. Natives resisting a colony are rebels too, on unowned land, raised by
// colonization.

/**
 * Rebels where no revolt is left disband; then rebels rise in each owned province in revolt that has none:
 * max(1, ⌊people ÷ peoplePerRegiment⌋) full regiments of the rebels roster's unit, at full morale, with a
 * notice to the player when the province is its own.
 */
export function rebelsDay(state: GameState, rules: GameRules): GameState {
  let armies: Record<string, Army> | null = null
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== REBELS || state.provinces[army.province]?.revolt) continue
    // Natives resisting a colony stay until beaten.
    if (resisting(state, army.province)) continue
    armies ??= { ...state.military.armies }
    delete armies[army.id]
  }
  let s: GameState = armies ? { ...state, military: { ...state.military, armies } } : state
  for (const p of rules.provinces) {
    const here = s.provinces[p.key]
    if (!here?.owner || !here.revolt) continue
    const owner = here.owner
    const [risen, count] = raiseRebels(s, rules, p.key)
    s = risen
    if (count > 0 && owner === s.player) {
      s = notify(s, { notice: 'rebelsRose', country: owner, province: p.key, regiments: count })
    }
  }
  return s
}

/**
 * Rebels risen in `province` unless some stand there already: max(1, ⌊people ÷ peoplePerRegiment⌋) full
 * regiments of the rebels roster's unit, at full morale. Also the regiments raised (0 for none).
 * `peoplePerRegiment` defaults to the rebels'; natives resisting a colony give their own.
 */
export function raiseRebels(
  state: GameState,
  rules: GameRules,
  province: string,
  peoplePerRegiment: number = rules.military.rebels.peoplePerRegiment,
): [GameState, number] {
  const { rebels, regimentSize } = rules.military
  const unit = rules.military.rosters[rebels.roster]?.[0]
  const here = state.provinces[province]
  if (unit === undefined || !here) return [state, 0]
  const risen = Object.values(state.military.armies).some(
    (a) => a.country === REBELS && a.province === province,
  )
  if (risen) return [state, 0]
  const count = Math.max(1, Math.floor(here.population / peoplePerRegiment))
  let nextId = state.military.nextId
  const regiments = Array.from({ length: count }, () => ({
    id: `regiment-${nextId++}`,
    unit,
    soldiers: regimentSize,
    mercenary: null,
  }))
  const base: Army = {
    id: `army-${nextId++}`,
    country: REBELS,
    number: freeArmyNumber(state, REBELS),
    province,
    regiments,
    commander: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
    rose: state.day,
  }
  const army = { ...base, morale: maxMorale(rules, base) }
  return [
    {
      ...state,
      military: {
        ...state.military,
        armies: { ...state.military.armies, [army.id]: army },
        nextId,
      },
    },
    count,
  ]
}

/**
 * Beaten rebels end their province's revolt: the revolt is off, the event modifiers that held it no
 * longer hold it (their stability stays until they end), the province gains its timed bonus to local
 * stability, and its local stability is worked out again.
 */
export function endRevolt(state: GameState, rules: GameRules, province: string): GameState {
  const owner = state.provinces[province]?.owner ?? null
  const here = state.provinces[province]
  if (!here) return state
  let s: GameState = {
    ...state,
    provinces: { ...state.provinces, [province]: { ...here, revolt: false } },
  }
  const country = owner === null ? undefined : s.countries[owner]
  if (owner !== null && country) {
    const { beaten } = rules.military.rebels
    const modifiers = country.modifiers.map((m): Modifier => {
      if (!m.holdsRevolt || m.province !== province) return m
      const kept: Modifier = { ...m }
      delete kept.holdsRevolt
      return kept
    })
    const updated: CountryState = addModifier(
      { ...country, modifiers },
      {
        from: 'military',
        source: 'rebelsBeaten',
        kind: 'localStability',
        amount: beaten.localStability,
        province,
        until: s.day + monthsToDays(rules, beaten.months),
      },
    )
    s = { ...s, countries: { ...s.countries, [owner]: updated } }
  }
  const stability = localStability(s, rules, province)
  return {
    ...s,
    provinces: { ...s.provinces, [province]: { ...s.provinces[province]!, stability } },
  }
}

/**
 * Rebels not in battle who rose at least `breakawayMonths` ago take their province: a conquered one goes
 * back to the country it was taken from, as its core; any other becomes unowned land. The rebels disband
 * and the player hears it. A country's last province never breaks away: its rebels stay. A great revolt's
 * provinces wait for the great revolt instead.
 */
export function breakawayDay(state: GameState, rules: GameRules): GameState {
  const wait = monthsToDays(rules, rules.military.war.breakawayMonths)
  let s = state
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== REBELS || army.rose === undefined || army.rose + wait > s.day) continue
    if (inBattle(s, army.id) || inGreatRevolt(s, army.province)) continue
    const here = s.provinces[army.province]
    if (!here || here.owner === null || ownedBy(s, rules, here.owner).length <= 1) continue
    const owner = here.owner
    const to = here.conquest ? here.conquest.from : null
    // The cede clears the colony flag: whether it was a colony is read first.
    if (isColony(s, rules, army.province)) s = recordColonyLost(s, owner)
    s = cedeProvince(s, rules, army.province, to)
    const armies = { ...s.military.armies }
    delete armies[army.id]
    s = { ...s, military: { ...s.military, armies } }
    if (owner === s.player) {
      s = notify(s, { notice: 'brokeAway', country: owner, province: army.province, to })
    }
  }
  return s
}
