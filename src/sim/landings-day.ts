import { mayEnter, nearestOwnProvince } from './army-paths'
import type { GameRules, GameState } from './game'
import type { Landing } from './landings'
import type { Army } from './military'
import { notify } from './succession'

// Landings at sea: each day the transports spend a day in their zone, move on after `daysPerZone`, and put
// the army ashore past the last zone; then they sail home and rejoin the merchant fleet.

const byNumber = (a: string, b: string) =>
  Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, ''))

/** `landing` over: its transports still afloat sail home, back on `day`. */
function endLanding(state: GameState, landing: Landing, day: number): GameState {
  const landings = { ...state.military.landings }
  delete landings[landing.id]
  const { caravel, carrack } = landing.transports
  const returning =
    caravel + carrack > 0
      ? [...state.navy.returning, { country: landing.country, caravel, carrack, day }]
      : state.navy.returning
  return {
    ...state,
    military: { ...state.military, landings },
    navy: { ...state.navy, returning },
  }
}

/**
 * `army` ashore in the landing's target, or in its country's nearest own province when it may no longer enter
 * it (as a peace sends armies home on land); the player hears where.
 */
function comeAshore(state: GameState, rules: GameRules, landing: Landing, army: Army): GameState {
  const enterable = mayEnter(state, rules, army.country, landing.to)
  const province = enterable
    ? landing.to
    : (nearestOwnProvince(state, rules, army.country, landing.to) ?? landing.from)
  const ashore: Army = {
    ...army,
    province,
    path: [],
    progress: 0,
    landed: { day: state.day, penalty: rules.navy.landings.penalty },
  }
  let s: GameState = {
    ...state,
    military: { ...state.military, armies: { ...state.military.armies, [army.id]: ashore } },
  }
  s = endLanding(s, landing, state.day + landing.zones.length * rules.navy.landings.daysPerZone)
  if (army.country === s.player) {
    s = notify(s, {
      notice: 'landed',
      country: army.country,
      army: army.id,
      number: army.number,
      province,
    })
  }
  return s
}

/**
 * The day's voyages, after marching: a landing whose army is gone sends its transports home, taking the days
 * it has sailed; otherwise its transports spend a day in their zone, move to the next after `daysPerZone`, and
 * put the army ashore past the last.
 */
export function voyageDay(state: GameState, rules: GameRules): GameState {
  const { daysPerZone } = rules.navy.landings
  let s = state
  for (const id of Object.keys(state.military.landings).sort(byNumber)) {
    const landing = s.military.landings[id]!
    const army = s.military.armies[landing.army]
    if (!army) {
      s = endLanding(s, landing, s.day + landing.at * daysPerZone + landing.days)
      continue
    }
    let { at, days } = landing
    days += 1
    if (days >= daysPerZone) {
      at += 1
      days = 0
    }
    if (at >= landing.zones.length) {
      s = comeAshore(s, rules, landing, army)
      continue
    }
    const sailing: Army = { ...army, province: landing.zones[at]! }
    s = {
      ...s,
      military: {
        ...s.military,
        armies: { ...s.military.armies, [army.id]: sailing },
        landings: { ...s.military.landings, [id]: { ...landing, at, days } },
      },
    }
  }
  return s
}

/** Transports due home today rejoin their country's merchant fleet. */
export function transportsHomeDay(state: GameState): GameState {
  const due = state.navy.returning.filter((r) => r.day <= state.day)
  if (due.length === 0) return state
  const merchant = { ...state.navy.merchant }
  for (const r of due) {
    const fleet = merchant[r.country] ?? { caravel: 0, carrack: 0 }
    merchant[r.country] = { caravel: fleet.caravel + r.caravel, carrack: fleet.carrack + r.carrack }
  }
  return {
    ...state,
    navy: {
      ...state.navy,
      merchant,
      returning: state.navy.returning.filter((r) => r.day > state.day),
    },
  }
}
