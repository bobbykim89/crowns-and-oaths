import { mayEnter, nearestOwnProvince } from './army-paths'
import { recordLostOutside } from './records'
import { withoutCommander } from './commanders'
import type { Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { landingPenalty, type Landing } from './landings'
import { armySoldiers, type Army } from './military'
import { inNavalBattle } from './navy'
import { shipOf } from './navy-rules'
import { navalHostile } from './pirates'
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
    landed: { day: state.day, penalty: landingPenalty(state, rules, army.country, province) },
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
 * Interception in the landing's zone: none while a naval battle is fought there or a fleet of the landing's
 * country stands there with the hostile ones (the transports wait: `wait`); otherwise each hostile ship there,
 * at sea and not retreating or fighting, sinks `sinkPerShip` transports (`sink`).
 */
function threat(state: GameState, rules: GameRules, landing: Landing): 'wait' | number {
  const zone = landing.zones[landing.at]!
  if (Object.values(state.navy.battles).some((b) => b.zone === zone)) return 'wait'
  const here = Object.values(state.navy.fleets).filter(
    (f) => f.place === zone && !f.docked && !f.retreating,
  )
  const hostile = here.filter((f) => navalHostile(state, f.country, landing.country))
  if (hostile.length === 0) return 0
  if (here.some((f) => f.country === landing.country)) return 'wait'
  const ships = hostile
    .filter((f) => !inNavalBattle(state, f.id))
    .reduce((n, f) => n + f.ships.length, 0)
  return ships * rules.navy.landings.sinkPerShip
}

/** `army`'s regiments less `lost` of its `total` soldiers in all, by headcount, the remainder from the first. */
function spreadLoss(army: Army, lost: Fixed, total: Fixed): Army['regiments'] {
  if (total === 0) return army.regiments
  const shares = army.regiments.map((r) =>
    Number((BigInt(r.soldiers) * BigInt(lost)) / BigInt(total)),
  )
  let left = lost - shares.reduce((a, b) => a + b, 0)
  return army.regiments.map((r, i) => {
    let loss = shares[i]!
    if (left > 0 && loss < r.soldiers) {
      loss++
      left--
    }
    return { ...r, soldiers: r.soldiers - loss }
  })
}

/**
 * `count` of the landing's transports sunk, caravels first, each taking `soldiersPerCargo` soldiers per cargo
 * it carried, spread over the regiments by headcount. With no transport or no soldier left the army is lost,
 * its commander killed; transports still afloat sail home.
 */
function sinkTransports(
  state: GameState,
  rules: GameRules,
  landing: Landing,
  army: Army,
  count: number,
): GameState {
  const zone = landing.zones[landing.at]!
  let { caravel, carrack } = landing.transports
  let cargo = 0
  let sunk = 0
  for (; sunk < count && caravel + carrack > 0; sunk++) {
    if (caravel > 0) {
      caravel--
      cargo += shipOf(rules, 'caravel').cargo
    } else {
      carrack--
      cargo += shipOf(rules, 'carrack').cargo
    }
  }
  const total = armySoldiers(army)
  const lost = Math.min(total, cargo * rules.navy.landings.soldiersPerCargo)
  const regiments = spreadLoss(army, lost, total)
  const player = army.country === state.player
  let s = recordLostOutside(state, army.country, lost)
  if (player) {
    s = notify(s, {
      notice: 'transportsSunk',
      country: army.country,
      zone,
      ships: sunk,
      soldiers: lost,
    })
  }
  const afloat: Landing = { ...landing, transports: { caravel, carrack } }
  if (caravel + carrack > 0 && lost < total) {
    return {
      ...s,
      military: {
        ...s.military,
        armies: { ...s.military.armies, [army.id]: { ...army, regiments } },
        landings: { ...s.military.landings, [landing.id]: afloat },
      },
    }
  }
  const commander =
    army.commander === null
      ? undefined
      : (s.military.commanders[army.country] ?? []).find((c) => c.id === army.commander)
  if (army.commander !== null) s = withoutCommander(s, army.country, army.commander)
  const armies = { ...s.military.armies }
  delete armies[army.id]
  s = { ...s, military: { ...s.military, armies } }
  if (player) {
    if (commander) {
      s = notify(s, { notice: 'commanderGone', country: army.country, commander, how: 'killed' })
    }
    s = notify(s, { notice: 'lostAtSea', country: army.country, number: army.number, zone })
  }
  const { daysPerZone } = rules.navy.landings
  return endLanding(s, afloat, s.day + landing.at * daysPerZone + landing.days)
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
    const danger = threat(s, rules, landing)
    if (danger === 'wait') continue
    if (danger > 0) {
      s = sinkTransports(s, rules, landing, army, danger)
      if (!s.military.landings[id]) continue
    }
    const afloat = s.military.landings[id]!
    const aboard = s.military.armies[landing.army]!
    let { at, days } = afloat
    days += 1
    if (days >= daysPerZone) {
      at += 1
      days = 0
    }
    if (at >= afloat.zones.length) {
      s = comeAshore(s, rules, afloat, aboard)
      continue
    }
    const sailing: Army = { ...aboard, province: afloat.zones[at]! }
    s = {
      ...s,
      military: {
        ...s.military,
        armies: { ...s.military.armies, [aboard.id]: sailing },
        landings: { ...s.military.landings, [id]: { ...afloat, at, days } },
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
