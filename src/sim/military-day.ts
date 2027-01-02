import { isFriendlyLand, mayEnter, nearestOwnProvince, stepDays } from './army-paths'
import { recordLostOutside } from './records'
import { battleDay, meetFormed } from './battle-day'
import { siegeDay } from './sieges'
import { hostile } from './battles'
import { commandersAge, payCommanders } from './commanders'
import type { CountryState } from './economy-state'
import { mul, ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { armiesAtSea } from './landings'
import { isStranded } from './stranded'
import { voyageDay } from './landings-day'
import { withArmies } from './military-commands'
import { greatRevoltDay } from './great-revolts'
import { demobilizeDay } from './mobilization'
import { breakawayDay, rebelsDay } from './rebels'
import { addSlaves } from './slaves'
import { notify } from './succession'
import {
  armySoldiers,
  armyUpkeep,
  foodShort,
  inBattle,
  maxMorale,
  moraleShare,
  placeRegiment,
  REBELS,
  supplyLimit,
  unitOf,
  type Army,
  type Regiment,
  type Training,
} from './military'

// The military's day, after construction: armies left where they may no longer stand go home, armies on
// the move march a day, and mercenary contracts run out; rebels rise or disband, and battles join, start
// and fight a day; base regiments of a country with no war or great revolt left go home; then attrition,
// refill, morale and upkeep; then regiments in training count down, and each one done joins an idle army in
// its province or forms a new one.

/** Days in a month of attrition, refill and upkeep: each takes a 30th a day. */
const DAYS_PER_MONTH = 30

/**
 * A day's loss at `rate` a month, never more than every soldier. A huge stack far over its supply can
 * reach a rate whose product passes 2^53, so that case divides in BigInt instead of throwing.
 */
function attritionLoss(soldiers: Fixed, rate: Fixed): Fixed {
  if (rate >= DAYS_PER_MONTH * ONE) return soldiers
  if (Number.isSafeInteger(2 * soldiers * rate + ONE))
    return roundDiv(mul(soldiers, rate), DAYS_PER_MONTH)
  const divisor = BigInt(DAYS_PER_MONTH * ONE)
  return Math.min(
    soldiers,
    Number((BigInt(soldiers) * BigInt(rate) * 2n + divisor) / (2n * divisor)),
  )
}

/**
 * Each army a day further: an army on land it may no longer enter goes at once to its nearest own
 * province; an army on the move spends a day toward the next province and enters it when its days are
 * done, or stops if that province has closed. An army below the morale to attack stops rather than enter a
 * province with a hostile army; a retreating army that arrives is safe. Rebels never move.
 */
function marchDay(state: GameState, rules: GameRules): GameState {
  const { attackMorale } = rules.military.battle
  let changed = false
  const armies: Record<string, Army> = {}
  /** The player's stranded armies sent home today. */
  const rescued: Army[] = []
  const enemyAhead = (army: Army, province: string) =>
    Object.values(state.military.armies).some(
      (a) => a.province === province && !a.retreating && hostile(state, a.country, army.country),
    )
  const atSea = armiesAtSea(state)
  for (const [id, army] of Object.entries(state.military.armies)) {
    let next = army
    if (army.country === REBELS || atSea.has(id)) {
      armies[id] = army
      continue
    }
    if (!mayEnter(state, rules, army.country, army.province)) {
      next = homeward(state, rules, army)
    } else if (isStranded(state, rules, army)) {
      next = homeward(state, rules, army)
      if (army.country === state.player) rescued.push(next)
    } else if (army.path.length > 0) {
      const to = army.path[0]!
      const progress = army.progress + 1
      if (!mayEnter(state, rules, army.country, to)) next = { ...army, path: [], progress: 0 }
      else if (progress >= stepDays(state, rules, army, to)) {
        const weak = !army.retreating && moraleShare(rules, army) < attackMorale
        if (weak && enemyAhead(army, to)) next = { ...army, path: [], progress: 0 }
        else next = { ...army, province: to, path: army.path.slice(1), progress: 0 }
      } else next = { ...army, progress }
    }
    if (next.retreating && next.path.length === 0) next = { ...next, retreating: false }
    if (next !== army) changed = true
    armies[id] = next
  }
  if (!changed) return state
  return rescued.reduce<GameState>(
    (s, army) =>
      notify(s, {
        notice: 'broughtHome',
        country: army.country,
        army: army.id,
        number: army.number,
        from: state.military.armies[army.id]!.province,
        province: army.province,
      }),
    { ...state, military: { ...state.military, armies } },
  )
}

/** `army` moved to its country's nearest own province, stopped; as it is when it has none. */
function homeward(state: GameState, rules: GameRules, army: Army): Army {
  const home = nearestOwnProvince(state, rules, army.country, army.province)
  return home === null ? army : { ...army, province: home, path: [], progress: 0 }
}

/**
 * Every army standing where its country may no longer enter goes home at once, as marchDay sends it: to
 * its nearest own province, stopped. A peace uses it. Rebels never move.
 */
export function sendHome(state: GameState, rules: GameRules): GameState {
  let armies: Record<string, Army> | null = null
  const atSea = armiesAtSea(state)
  for (const [id, army] of Object.entries(state.military.armies)) {
    if (army.country === REBELS || atSea.has(id)) continue
    if (mayEnter(state, rules, army.country, army.province)) continue
    const next = homeward(state, rules, army)
    if (next === army) continue
    armies ??= { ...state.military.armies }
    armies[id] = { ...next, retreating: false }
  }
  return armies ? { ...state, military: { ...state.military, armies } } : state
}

/** One day of training: each regiment done (its last day counted) takes the field at full strength. */
function trainingDay(state: GameState, rules: GameRules): GameState {
  if (state.military.training.length === 0) return state
  const done: Training[] = []
  const training: Training[] = []
  for (const t of state.military.training) {
    const left = t.daysLeft - 1
    if (left <= 0) done.push(t)
    else training.push({ ...t, daysLeft: left })
  }
  let next: GameState = { ...state, military: { ...state.military, training } }
  for (const t of done) {
    const id = `regiment-${next.military.nextId}`
    next = { ...next, military: { ...next.military, nextId: next.military.nextId + 1 } }
    next = placeRegiment(next, rules, t.country, t.province, {
      id,
      unit: t.unit,
      soldiers: rules.military.regimentSize,
      mercenary: null,
    })
  }
  return next
}

/**
 * Each army's attrition: 1% of its soldiers a month for each 10% (rounded up) its country's regiments in
 * the province are over the supply limit, 1% in desert, and 1% for each whole 10% of food its country
 * lacked last month; a 30th a day, from each regiment by its soldiers. Rebels live off the land; armies at sea
 * live off their transports.
 */
function attritionDay(state: GameState, rules: GameRules): GameState {
  const { attrition } = rules.military
  const regiments = new Map<string, number>()
  for (const army of Object.values(state.military.armies)) {
    const key = `${army.country}@${army.province}`
    regiments.set(key, (regiments.get(key) ?? 0) + army.regiments.length)
  }
  let changed = false
  const armies: Record<string, Army> = {}
  const lost = new Map<string, number>()
  const atSea = armiesAtSea(state)
  for (const [id, army] of Object.entries(state.military.armies)) {
    if (army.country === REBELS || atSea.has(id)) {
      armies[id] = army
      continue
    }
    const count = regiments.get(`${army.country}@${army.province}`)!
    const limit = Math.max(1, supplyLimit(state, rules, army.country, army.province))
    const overSteps = count > limit ? Math.ceil(((count - limit) * 10) / limit) : 0
    const desert = rules.provinces.find((p) => p.key === army.province)?.terrain === 'desert'
    const shortSteps = Math.round(foodShort(state, army.country) / (ONE / 10))
    const rate =
      overSteps * attrition.perTenPercentOver +
      (desert ? attrition.desert : 0) +
      shortSteps * attrition.perTenPercentShort
    if (rate === 0) {
      armies[id] = army
      continue
    }
    changed = true
    const worn = {
      ...army,
      regiments: army.regiments.map((r) => ({
        ...r,
        soldiers: Math.max(0, r.soldiers - attritionLoss(r.soldiers, rate)),
      })),
    }
    armies[id] = worn
    lost.set(army.country, (lost.get(army.country) ?? 0) + armySoldiers(army) - armySoldiers(worn))
  }
  if (!changed) return state
  let s: GameState = { ...state, military: { ...state.military, armies } }
  for (const [country, soldiers] of lost) s = recordLostOutside(s, country, soldiers)
  return s
}

/**
 * Regiments worn below one whole soldier (by attrition, outside a battle) are lost, and an army left with
 * none is gone; its commander stays with his country, idle. Armies in a battle are left for the battle to
 * decide; armies at sea and rebels are left as they are.
 */
function fallenDay(state: GameState): GameState {
  const atSea = armiesAtSea(state)
  let armies: Record<string, Army | null> | null = null
  for (const [id, army] of Object.entries(state.military.armies)) {
    if (army.country === REBELS || atSea.has(id) || inBattle(state, id)) continue
    if (army.regiments.every((r) => r.soldiers >= ONE)) continue
    const regiments = army.regiments.filter((r) => r.soldiers >= ONE)
    armies ??= {}
    armies[id] = regiments.length === 0 ? null : { ...army, regiments }
  }
  return armies ? withArmies(state, armies) : state
}

/**
 * Regiments below full strength in their country's own land regain 10% of full strength a month (a 30th
 * a day), paid from the manpower pool and the matching share of their equipment cost, as far as those
 * go. Mercenaries never refill, nor do armies in battle.
 */
function refillDay(state: GameState, rules: GameRules): GameState {
  const { regimentSize, refillPerMonth } = rules.military
  const step = roundDiv(mul(regimentSize, refillPerMonth), DAYS_PER_MONTH)
  const countries: Record<string, CountryState> = { ...state.countries }
  const armies: Record<string, Army> = { ...state.military.armies }
  let changed = false
  // The provinces, as Slave Infantry's refills take their slaves.
  let slavesState = state
  for (const army of Object.values(state.military.armies).sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )) {
    const home = state.provinces[army.province]?.owner === army.country
    if (!home || !army.regiments.some((r) => r.soldiers < regimentSize && !r.mercenary)) continue
    if (inBattle(state, army.id)) continue
    let here = countries[army.country]!
    const regiments: Regiment[] = army.regiments.map((r) => {
      if (r.mercenary || r.soldiers >= regimentSize) return r
      const type = unitOf(rules, r.unit)
      const equipmentCost = type.equipment
      // Slave Infantry refills from the slaves of the province it stands in: one for each whole soldier.
      const slaves = type.fromSlaves ? slavesState.provinces[army.province]!.slaves : 0
      let gained = Math.min(
        step,
        regimentSize - r.soldiers,
        type.fromSlaves ? Math.max(0, slaves * ONE - (r.soldiers % ONE)) : here.manpowerPool,
      )
      if (
        equipmentCost > 0 &&
        roundDiv(equipmentCost * gained, regimentSize) > here.stock.equipment
      ) {
        gained = Math.floor((here.stock.equipment * regimentSize) / equipmentCost)
      }
      if (gained <= 0) return r
      const equipment = equipmentCost > 0 ? roundDiv(equipmentCost * gained, regimentSize) : 0
      const manpower = type.fromSlaves ? 0 : gained
      if (type.fromSlaves) {
        const taken = Math.floor((r.soldiers + gained) / ONE) - Math.floor(r.soldiers / ONE)
        slavesState = addSlaves(slavesState, army.province, -taken)
      }
      here = {
        ...here,
        manpowerPool: here.manpowerPool - manpower,
        stock: { ...here.stock, equipment: here.stock.equipment - equipment },
        month: {
          ...here.month,
          manpower: {
            ...here.month.manpower,
            refilling: here.month.manpower.refilling - manpower,
          },
          equipment: {
            ...here.month.equipment,
            refilling: here.month.equipment.refilling - equipment,
          },
        },
      }
      changed = true
      return { ...r, soldiers: r.soldiers + gained }
    })
    countries[army.country] = here
    armies[army.id] = { ...army, regiments }
  }
  return changed
    ? {
        ...state,
        provinces: slavesState.provinces,
        countries,
        military: { ...state.military, armies },
      }
    : state
}

/**
 * Morale regains 10% of its maximum a day in own or allied land, 5% elsewhere, up to the maximum; not in
 * battle, where the battle alone moves it, nor on the day an army was beaten (`beaten`), so a retreat
 * starts at 0 and recovers from the next day.
 */
function moraleDay(state: GameState, rules: GameRules, beaten: ReadonlySet<string>): GameState {
  const { moraleRecovery } = rules.military
  let changed = false
  const armies: Record<string, Army> = {}
  for (const [id, army] of Object.entries(state.military.armies)) {
    if (beaten.has(id) || inBattle(state, army.id)) {
      armies[id] = army
      continue
    }
    const max = maxMorale(rules, army)
    if (army.morale >= max) {
      armies[id] = army.morale === max ? army : { ...army, morale: max }
      changed ||= army.morale !== max
      continue
    }
    const share = isFriendlyLand(state, rules, army.country, army.province)
      ? moraleRecovery.friendly
      : moraleRecovery.elsewhere
    armies[id] = { ...army, morale: Math.min(max, army.morale + mul(max, share)) }
    changed = true
  }
  return changed ? { ...state, military: { ...state.military, armies } } : state
}

/** Each country pays its regiments' upkeep, a 30th of a month's a day (mercenaries ×1.5), as the line Armies. */
function upkeepDay(state: GameState, rules: GameRules): GameState {
  const monthly = new Map<string, Fixed>()
  for (const army of Object.values(state.military.armies)) {
    if (army.country === REBELS) continue
    monthly.set(army.country, (monthly.get(army.country) ?? 0) + armyUpkeep(rules, army))
  }
  if (monthly.size === 0) return state
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const [country, total] of monthly) {
    const here = countries[country]
    if (!here) continue
    const paid = roundDiv(total, DAYS_PER_MONTH)
    countries[country] = {
      ...here,
      stock: { ...here.stock, gold: here.stock.gold - paid },
      month: { ...here.month, gold: { ...here.month.gold, armies: here.month.gold.armies - paid } },
    }
  }
  return { ...state, countries }
}

/**
 * Mercenary contracts: the player hears a notice `noticeDays` before a contract's end, and on the day it
 * ends its regiment leaves (an army left empty is gone, its commander unassigned).
 */
function contractsDay(state: GameState, rules: GameRules): GameState {
  const tomorrow = state.day + 1
  const warn = tomorrow + rules.military.mercenaries.noticeDays
  let s = state
  let armies: Record<string, Army> | null = null
  for (const army of Object.values(state.military.armies)) {
    if (!army.regiments.some((r) => r.mercenary)) continue
    for (const r of army.regiments) {
      if (r.mercenary?.ends === warn && army.country === state.player) {
        s = notify(s, {
          notice: 'contractEnding',
          country: army.country,
          unit: r.unit,
          army: army.id,
          ends: r.mercenary.ends,
        })
      }
    }
    const staying = army.regiments.filter((r) => !r.mercenary || r.mercenary.ends > tomorrow)
    if (staying.length === army.regiments.length) continue
    armies ??= { ...state.military.armies }
    if (staying.length === 0) delete armies[army.id]
    else armies[army.id] = { ...army, regiments: staying }
  }
  return armies ? { ...s, military: { ...s.military, armies } } : s
}

/** The armies that entered their province today, or exist now and didn't before. */
function arrivals(before: GameState, after: GameState): Set<string> {
  const arrived = new Set<string>()
  for (const army of Object.values(after.military.armies)) {
    if (before.military.armies[army.id]?.province !== army.province) arrived.add(army.id)
  }
  return arrived
}

/** The military's day. */
export function militaryDay(state: GameState, rules: GameRules): GameState {
  const marched = rebelsDay(contractsDay(voyageDay(marchDay(state, rules), rules), rules), rules)
  // Base regiments go home once their country has no war or great revolt left: before attrition and upkeep.
  const fought = demobilizeDay(
    breakawayDay(
      greatRevoltDay(siegeDay(battleDay(marched, rules, arrivals(state, marched)), rules), rules),
      rules,
    ),
    rules,
  )
  // Armies beaten today: retreating now, not before the battle step.
  const beaten = new Set(
    Object.values(fought.military.armies)
      .filter((a) => a.retreating && !marched.military.armies[a.id]?.retreating)
      .map((a) => a.id),
  )
  const kept = upkeepDay(
    moraleDay(refillDay(fallenDay(attritionDay(fought, rules)), rules), rules, beaten),
    rules,
  )
  const trained = trainingDay(commandersAge(payCommanders(kept, rules), rules), rules)
  const formed = new Set(
    Object.keys(trained.military.armies).filter((id) => !kept.military.armies[id]),
  )
  return withDue(state, marched, meetFormed(trained, formed))
}

/**
 * `after` with the armies the AI reconsiders today out of turn: those that reached the end of their path or
 * formed today, and those in a battle this morning that are out of it now.
 */
function withDue(before: GameState, marched: GameState, after: GameState): GameState {
  const due: string[] = []
  const arrived = arrivals(before, marched)
  for (const army of Object.values(after.military.armies)) {
    const reached = arrived.has(army.id) && army.path.length === 0
    const formed = !before.military.armies[army.id]
    const fought = inBattle(before, army.id) && !inBattle(after, army.id)
    if (reached || formed || fought) due.push(army.id)
  }
  if (due.length === 0 && after.military.due.length === 0) return after
  return { ...after, military: { ...after.military, due } }
}
